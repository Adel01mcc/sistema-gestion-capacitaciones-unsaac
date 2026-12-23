import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createDatabase, transaction } from '../server/db.js';
import { createTestDatabase } from './database.js';
import { calculateAvailableSeats, readCapacity, assertAvailableSeat } from '../server/services/capacity-service.js';
import { fixture, login, trainingInput } from './helpers.js';

async function addParticipant(db, suffix) {
  const result = await db.prepare("INSERT INTO users(first_name,last_name,email,password_hash,created_at,updated_at) VALUES ('Persona','Ficticia',?,'fixture-no-login','2026-12-13','2026-12-13')").run(`cupo-${suffix}@demo.test`);
  const id = Number(result.lastInsertRowid);
  await db.prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE code='participante'").run(id);
  return id;
}
async function insertEnrollment(db, training, participant, status = 'inscrito') {
  const result = await db.prepare('INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (?,?,?,?,?)').run(training, participant, status, '2026-12-13T12:00:00Z', '2026-12-13T12:00:00Z');
  return Number(result.lastInsertRowid);
}

test('AD-53/HU-19 unitaria: cupos disponibles, lleno y fronteras de reducción', () => {
  assert.equal(calculateAvailableSeats(12, 8), 4);
  assert.equal(calculateAvailableSeats(8, 8), 0);
  assert.equal(calculateAvailableSeats(1, 0), 1);
  assert.equal(calculateAvailableSeats(10000, 0), 10000);
  for (const capacity of [0, -1, 1.5, 10001, '8']) assert.throws(() => calculateAvailableSeats(capacity, 0), { status: 422 });
  assert.throws(() => calculateAvailableSeats(7, 8), { status: 409 });
  for (const count of [-1, 0.5, '1']) assert.throws(() => calculateAvailableSeats(10, count), TypeError);
});

test('AD-53/CP-04: puerto y PostgreSQL rechazan inscripción con cupo completo sin escritura parcial', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app);
    const training = (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(trainingInput({ code: 'CP-04', capacity: 1 })).expect(201)).body.data;
    assert.equal(training.instructor_name, null, 'sin asignación conserva el contrato nullable');
    const first = await addParticipant(context.db, 'primero');
    const second = await addParticipant(context.db, 'segundo');
    await transaction(context.db, async () => {
      await assertAvailableSeat(context.db, training.id);
      await insertEnrollment(context.db, training.id, first);
    });
    assert.deepEqual(await readCapacity(context.db, training.id), { id: training.id, capacity: 1, status: 'planificada', enrolled_count: 1, available_seats: 0 });
    await assert.rejects(() => transaction(context.db, async () => {
      await assertAvailableSeat(context.db, training.id);
      await insertEnrollment(context.db, training.id, second);
    }), { status: 409 });
    await assert.rejects(() => insertEnrollment(context.db, training.id, second), /training_full/);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(training.id)).n, 1);
    assert.equal((await actor.agent.get(`/api/trainings/${training.id}`).expect(200)).body.data.available_seats, 0);
    const list = await actor.agent.get('/api/trainings').query({ search: 'CP-04' }).expect(200);
    assert.equal(list.body.data[0].enrolled_count, 1);
    assert.equal(list.body.data[0].available_seats, 0);
  } finally { await context.close(); }
});

test('AD-53/HU-19: reducir por debajo de inscritos se rechaza en API y SQL; cancelación libera cupo', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app, 'coordinacion@demo.test');
    const input = trainingInput({ code: 'REDUCIR-CUPO', capacity: 3 });
    const training = (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(input).expect(201)).body.data;
    const first = await insertEnrollment(context.db, training.id, await addParticipant(context.db, 'reducir1'));
    await insertEnrollment(context.db, training.id, await addParticipant(context.db, 'reducir2'));
    const before = await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(training.id);
    const auditBefore = (await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get()).n;
    const rejected = await actor.agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', actor.csrf).send({ ...input, capacity: 1 }).expect(409);
    assert.ok(rejected.body.error.fields.capacity);
    assert.deepEqual(await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(training.id), before);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get()).n, auditBefore);
    await assert.rejects(() => context.db.prepare('UPDATE trainings SET capacity=1 WHERE id=?').run(training.id), /capacity_below_enrolled/);
    await actor.agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', actor.csrf).send({ ...input, capacity: 2 }).expect(200);
    assert.equal((await readCapacity(context.db, training.id)).available_seats, 0);
    await context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(first);
    assert.equal((await readCapacity(context.db, training.id)).available_seats, 1);
    await transaction(context.db, () => assertAvailableSeat(context.db, training.id));
  } finally { await context.close(); }
});

test('AD-53/HU-19: reactivación, movimiento y capacitación cerrada respetan cupos y FK', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app);
    const create = async code => (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(trainingInput({ code, capacity: 1 })).expect(201)).body.data.id;
    const firstTraining = await create('MOVIMIENTO-A');
    const secondTraining = await create('MOVIMIENTO-B');
    const p1 = await addParticipant(context.db, 'mover1');
    const p2 = await addParticipant(context.db, 'mover2');
    const p3 = await addParticipant(context.db, 'mover3');
    const active = await insertEnrollment(context.db, firstTraining, p1);
    const cancelled = await insertEnrollment(context.db, firstTraining, p2, 'cancelado');
    const other = await insertEnrollment(context.db, secondTraining, p3);
    await assert.rejects(() => context.db.prepare("UPDATE enrollments SET status='inscrito' WHERE id=?").run(cancelled), /training_full/);
    await assert.rejects(() => context.db.prepare('UPDATE enrollments SET training_id=? WHERE id=?').run(secondTraining, active), /training_full/);
    await context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(other);
    await context.db.prepare('UPDATE enrollments SET training_id=? WHERE id=?').run(secondTraining, active);
    assert.equal((await readCapacity(context.db, firstTraining)).available_seats, 1);
    assert.equal((await readCapacity(context.db, secondTraining)).available_seats, 0);
    await context.db.prepare("UPDATE trainings SET status='cancelada' WHERE id=?").run(firstTraining);
    await assert.rejects(() => transaction(context.db, () => assertAvailableSeat(context.db, firstTraining)), { status: 409 });
    await assert.rejects(() => insertEnrollment(context.db, firstTraining, p1), /training_closed/);
    await assert.rejects(() => context.db.prepare("UPDATE enrollments SET status='inscrito' WHERE id=?").run(cancelled), /training_closed/);
    await assert.rejects(() => insertEnrollment(context.db, 999999, p2), error => error.code === '23503');
    await assert.rejects(() => readCapacity(context.db, 999999), { status: 404 });
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments e LEFT JOIN trainings t ON t.id=e.training_id LEFT JOIN users u ON u.id=e.participant_id WHERE t.id IS NULL OR u.id IS NULL').get()).n, 0);
  } finally { await context.close(); }
});

test('AD-53/HU-19: transacción de integración revierte inscripción ante fallo posterior', async () => {
  const context = await fixture();
  try {
    const before = await readCapacity(context.db, 1);
    const participant = await addParticipant(context.db, 'rollback');
    await assert.rejects(() => transaction(context.db, async () => {
      await assertAvailableSeat(context.db, 1);
      await insertEnrollment(context.db, 1, participant);
      throw new Error('Fallo ficticio posterior a la inscripción');
    }), /Fallo ficticio/);
    assert.deepEqual(await readCapacity(context.db, 1), before);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments').get()).n, 0);
  } finally { await context.close(); }
});

test('AD-53/HU-19 PostgreSQL: migración de integridad conserva capacitación histórica, permisos y auditoría', async t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint2-migration-capacity-'));
  const migrationsDirectory = join(directory, 'migrations'); mkdirSync(migrationsDirectory);
  writeFileSync(join(migrationsDirectory, '001_schema.sql'), readFileSync(new URL('../server/migrations/postgresql/001_schema.sql', import.meta.url)));
  let db;
  t.after(async () => {
    await db?.cleanup();
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  db = await createTestDatabase({ migrationsDirectory });
  await db.exec("INSERT INTO users(id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES (1,'Persona','Ficticia','legacy@demo.test','fixture-no-login','2026-01-01','2026-01-01')");
  await db.exec("INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES (1,'LEGACY','Histórico ficticio','2027-01-20','2027-01-20','09:00','11:00','presencial','Sala ficticia',2,'planificada',1,'2026-01-01','2026-01-01')");
  await db.exec("INSERT INTO audit_log(user_id,action,entity,entity_id,created_at) VALUES (1,'create','training',1,'2026-01-01')");
  const trainings = await db.prepare('SELECT * FROM trainings').all();
  const permissions = await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  const audit = await db.prepare('SELECT * FROM audit_log').all();
  writeFileSync(join(migrationsDirectory, '002_integrity.sql'), readFileSync(new URL('../server/migrations/postgresql/002_integrity.sql', import.meta.url)));
  db = await db.reopen({ migrationsDirectory });
  db = await db.reopen({ migrationsDirectory });
  assert.deepEqual(await db.prepare('SELECT * FROM trainings').all(), trainings);
  assert.deepEqual(await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissions);
  assert.deepEqual(await db.prepare('SELECT * FROM audit_log').all(), audit);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM schema_migrations WHERE version='002_integrity.sql'").get()).n, 1);
  assert.deepEqual(await readCapacity(db, 1), { id: 1, capacity: 2, status: 'planificada', enrolled_count: 0, available_seats: 2 });
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM trainings t LEFT JOIN users u ON u.id=t.responsible_id WHERE u.id IS NULL').get()).n, 0);
});

test('AD-53/CP-04 concurrencia PostgreSQL: dos conexiones independientes compiten por último cupo', { timeout: 30000 }, async t => {
  const db = await createTestDatabase();
  let other, releaseFirst;
  t.after(async () => {
    releaseFirst?.();
    await other?.close();
    await db.cleanup();
  });
  other = await createDatabase(db.config, { migrate: false });
  await db.exec("INSERT INTO users(first_name,last_name,email,password_hash,created_at,updated_at) VALUES ('Persona','Ficticia','concurrente@demo.test','fixture-no-login','2026-01-01','2026-01-01')");
  const p1 = await addParticipant(db, 'concurrente1');
  const p2 = await addParticipant(db, 'concurrente2');
  await db.exec("INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES (1,'CONCURRENT','Último cupo ficticio','2027-01-20','2027-01-20','09:00','11:00','presencial','Sala ficticia',1,'programada',1,'2026-01-01','2026-01-01')");
  let announceLock, announceSecond;
  const locked = new Promise(resolveLock => { announceLock = resolveLock; });
  const gate = new Promise(resolveGate => { releaseFirst = resolveGate; });
  const started = new Promise(resolveStarted => { announceSecond = resolveStarted; });
  const connectionIds = [];
  const first = transaction(db, async () => {
    connectionIds.push((await db.prepare('SELECT pg_backend_pid() AS id').get()).id);
    await assertAvailableSeat(db, 1);
    announceLock();
    await gate;
    await insertEnrollment(db, 1, p1);
    return 201;
  });
  await Promise.race([locked, first.then(() => { throw new Error('La primera transacción terminó antes de tomar el bloqueo.'); })]);
  const second = transaction(other, async () => {
    connectionIds.push((await other.prepare('SELECT pg_backend_pid() AS id').get()).id);
    announceSecond();
    await assertAvailableSeat(other, 1);
    await insertEnrollment(other, 1, p2);
    return 201;
  }).catch(error => {
    assert.equal(error.status, 409);
    return error.status;
  });
  try {
    await Promise.race([started, second.then(() => { throw new Error('La segunda transacción terminó antes de competir.'); })]);
  } finally { releaseFirst(); }
  assert.deepEqual((await Promise.all([first, second])).sort(), [201, 409]);
  assert.equal(connectionIds.length, 2);
  assert.notEqual(connectionIds[0], connectionIds[1], 'sesiones PostgreSQL independientes');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM enrollments').get()).n, 1);
  assert.equal((await readCapacity(db, 1)).available_seats, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM enrollments e LEFT JOIN trainings t ON t.id=e.training_id WHERE t.id IS NULL').get()).n, 0);
});

test('AD-53/HU-19: dashboard cuenta inscritos activos dentro del alcance del usuario', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const coordinator = await login(context.app, 'coordinacion@demo.test');
    const instructor = await login(context.app, 'instructor@demo.test');
    const participant = await login(context.app, 'participante@demo.test');
    const create = async input => (await coordinator.agent.post('/api/trainings').set('X-CSRF-Token', coordinator.csrf).send(input).expect(201)).body.data.id;
    const assigned = await create(trainingInput({ code: 'DASHBOARD-ASIGNADA', instructor_id: instructor.user.id }));
    const other = await create(trainingInput({ code: 'DASHBOARD-OTRA' }));
    const active = await insertEnrollment(context.db, assigned, await addParticipant(context.db, 'dashboard1'));
    await insertEnrollment(context.db, other, await addParticipant(context.db, 'dashboard2'));
    await insertEnrollment(context.db, assigned, await addParticipant(context.db, 'dashboard3'), 'cancelado');
    for (const actor of [admin, coordinator]) {
      assert.equal((await actor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 2);
    }
    assert.equal((await instructor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
    assert.equal((await participant.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 0);
    await context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(active);
    assert.equal((await admin.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
    assert.equal((await instructor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 0);
  } finally { await context.close(); }
});
