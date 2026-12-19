import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { createDatabase, transaction } from '../server/db.js';
import { calculateAvailableSeats, readCapacity, assertAvailableSeat } from '../server/services/capacity-service.js';
import { fixture, login, trainingInput } from './helpers.js';

function addParticipant(db, suffix) {
  const id = Number(db.prepare("INSERT INTO users(first_name,last_name,email,password_hash,created_at,updated_at) VALUES ('Persona','Ficticia',?,'fixture-no-login','2026-12-13','2026-12-13')").run(`cupo-${suffix}@demo.test`).lastInsertRowid);
  db.prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE code='participante'").run(id);
  return id;
}
function insertEnrollment(db, training, participant, status = 'inscrito') {
  return Number(db.prepare('INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (?,?,?,?,?)').run(training, participant, status, '2026-12-13T12:00:00Z', '2026-12-13T12:00:00Z').lastInsertRowid);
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

test('AD-53/CP-04: puerto y SQLite rechazan inscripción con cupo completo sin escritura parcial', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app);
    const training = (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(trainingInput({ code: 'CP-04', capacity: 1 })).expect(201)).body.data;
    const first = addParticipant(context.db, 'primero');
    const second = addParticipant(context.db, 'segundo');
    transaction(context.db, () => {
      assertAvailableSeat(context.db, training.id);
      insertEnrollment(context.db, training.id, first);
    });
    assert.deepEqual(readCapacity(context.db, training.id), { id: training.id, capacity: 1, status: 'planificada', enrolled_count: 1, available_seats: 0 });
    assert.throws(() => transaction(context.db, () => {
      assertAvailableSeat(context.db, training.id);
      insertEnrollment(context.db, training.id, second);
    }), { status: 409 });
    assert.throws(() => insertEnrollment(context.db, training.id, second), /training_full/);
    assert.equal(context.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(training.id).n, 1);
    assert.equal((await actor.agent.get(`/api/trainings/${training.id}`).expect(200)).body.data.available_seats, 0);
    const list = await actor.agent.get('/api/trainings').query({ search: 'CP-04' }).expect(200);
    assert.equal(list.body.data[0].enrolled_count, 1);
    assert.equal(list.body.data[0].available_seats, 0);
  } finally { context.close(); }
});

test('AD-53/HU-19: reducir por debajo de inscritos se rechaza en API y SQL; cancelación libera cupo', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app, 'coordinacion@demo.test');
    const input = trainingInput({ code: 'REDUCIR-CUPO', capacity: 3 });
    const training = (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(input).expect(201)).body.data;
    const first = insertEnrollment(context.db, training.id, addParticipant(context.db, 'reducir1'));
    insertEnrollment(context.db, training.id, addParticipant(context.db, 'reducir2'));
    const before = context.db.prepare('SELECT * FROM trainings WHERE id=?').get(training.id);
    const auditBefore = context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
    const rejected = await actor.agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', actor.csrf).send({ ...input, capacity: 1 }).expect(409);
    assert.ok(rejected.body.error.fields.capacity);
    assert.deepEqual(context.db.prepare('SELECT * FROM trainings WHERE id=?').get(training.id), before);
    assert.equal(context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, auditBefore);
    assert.throws(() => context.db.prepare('UPDATE trainings SET capacity=1 WHERE id=?').run(training.id), /capacity_below_enrolled/);
    await actor.agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', actor.csrf).send({ ...input, capacity: 2 }).expect(200);
    assert.equal(readCapacity(context.db, training.id).available_seats, 0);
    context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(first);
    assert.equal(readCapacity(context.db, training.id).available_seats, 1);
    assertAvailableSeat(context.db, training.id);
  } finally { context.close(); }
});

test('AD-53/HU-19: reactivación, movimiento y capacitación cerrada respetan cupos y FK', async () => {
  const context = await fixture();
  try {
    const actor = await login(context.app);
    const create = async code => (await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(trainingInput({ code, capacity: 1 })).expect(201)).body.data.id;
    const firstTraining = await create('MOVIMIENTO-A');
    const secondTraining = await create('MOVIMIENTO-B');
    const p1 = addParticipant(context.db, 'mover1');
    const p2 = addParticipant(context.db, 'mover2');
    const p3 = addParticipant(context.db, 'mover3');
    const active = insertEnrollment(context.db, firstTraining, p1);
    const cancelled = insertEnrollment(context.db, firstTraining, p2, 'cancelado');
    const other = insertEnrollment(context.db, secondTraining, p3);
    assert.throws(() => context.db.prepare("UPDATE enrollments SET status='inscrito' WHERE id=?").run(cancelled), /training_full/);
    assert.throws(() => context.db.prepare('UPDATE enrollments SET training_id=? WHERE id=?').run(secondTraining, active), /training_full/);
    context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(other);
    context.db.prepare('UPDATE enrollments SET training_id=? WHERE id=?').run(secondTraining, active);
    assert.equal(readCapacity(context.db, firstTraining).available_seats, 1);
    assert.equal(readCapacity(context.db, secondTraining).available_seats, 0);
    context.db.prepare("UPDATE trainings SET status='cancelada' WHERE id=?").run(firstTraining);
    assert.throws(() => assertAvailableSeat(context.db, firstTraining), { status: 409 });
    assert.throws(() => insertEnrollment(context.db, firstTraining, p1), /training_closed/);
    assert.throws(() => context.db.prepare("UPDATE enrollments SET status='inscrito' WHERE id=?").run(cancelled), /training_closed/);
    assert.throws(() => insertEnrollment(context.db, 999999, p2), /FOREIGN KEY/);
    assert.throws(() => readCapacity(context.db, 999999), { status: 404 });
    assert.deepEqual(context.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { context.close(); }
});

test('AD-53/HU-19: transacción de integración revierte inscripción ante fallo posterior', async () => {
  const context = await fixture();
  try {
    const before = readCapacity(context.db, 1);
    const participant = addParticipant(context.db, 'rollback');
    assert.throws(() => transaction(context.db, () => {
      assertAvailableSeat(context.db, 1);
      insertEnrollment(context.db, 1, participant);
      throw new Error('Fallo ficticio posterior a la inscripción');
    }), /Fallo ficticio/);
    assert.deepEqual(readCapacity(context.db, 1), before);
    assert.equal(context.db.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n, 0);
  } finally { context.close(); }
});

test('AD-53/HU-19: migración 004 conserva capacitación histórica, permisos y auditoría', t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint2-migration-capacity-'));
  const migrationsDirectory = join(directory, 'migrations'); mkdirSync(migrationsDirectory);
  for (const version of ['001_initial.sql', '002_training_dates.sql', '003_notifications.sql']) {
    writeFileSync(join(migrationsDirectory, version), readFileSync(new URL(`../server/migrations/${version}`, import.meta.url)));
  }
  const path = join(directory, 'isolated.sqlite');
  let db = createDatabase(path, { migrationsDirectory });
  t.after(() => {
    db?.close();
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  db.exec("INSERT INTO users(id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES (1,'Persona','Ficticia','legacy@demo.test','fixture-no-login','2026-01-01','2026-01-01')");
  db.exec("INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES (1,'LEGACY','Histórico ficticio','2027-01-20','2027-01-20','09:00','11:00','presencial','Sala ficticia',2,'planificada',1,'2026-01-01','2026-01-01')");
  db.exec("INSERT INTO audit_log(user_id,action,entity,entity_id,created_at) VALUES (1,'create','training',1,'2026-01-01')");
  const trainings = db.prepare('SELECT * FROM trainings').all();
  const permissions = db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  const audit = db.prepare('SELECT * FROM audit_log').all();
  writeFileSync(join(migrationsDirectory, '004_capacity.sql'), readFileSync(new URL('../server/migrations/004_capacity.sql', import.meta.url)));
  db.close(); db = createDatabase(path, { migrationsDirectory });
  db.close(); db = createDatabase(path, { migrationsDirectory });
  assert.deepEqual(db.prepare('SELECT * FROM trainings').all(), trainings);
  assert.deepEqual(db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissions);
  assert.deepEqual(db.prepare('SELECT * FROM audit_log').all(), audit);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM schema_migrations WHERE version='004_capacity.sql'").get().n, 1);
  assert.deepEqual(readCapacity(db, 1), { id: 1, capacity: 2, status: 'planificada', enrolled_count: 0, available_seats: 2 });
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('AD-53/CP-04 concurrencia: dos conexiones independientes compiten por último cupo', async t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint2-capacity-concurrent-'));
  const path = join(directory, 'isolated.sqlite');
  let db = createDatabase(path);
  const workers = [];
  t.after(async () => {
    await Promise.all(workers.map(worker => worker.terminate()));
    db?.close();
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  db.exec("INSERT INTO users(id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES (1,'Persona','Ficticia','concurrente@demo.test','fixture-no-login','2026-01-01','2026-01-01')");
  const p1 = addParticipant(db, 'concurrente1');
  const p2 = addParticipant(db, 'concurrente2');
  db.exec("INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES (1,'CONCURRENT','Último cupo ficticio','2027-01-20','2027-01-20','09:00','11:00','presencial','Sala ficticia',1,'programada',1,'2026-01-01','2026-01-01')");
  const source = `import { parentPort, workerData } from 'node:worker_threads';
    import { createDatabase, transaction } from ${JSON.stringify(new URL('../server/db.js', import.meta.url).href)};
    import { assertAvailableSeat } from ${JSON.stringify(new URL('../server/services/capacity-service.js', import.meta.url).href)};
    const db = createDatabase(workerData.path);
    parentPort.once('message', () => {
      try {
        transaction(db, () => {
          assertAvailableSeat(db, 1);
          db.prepare("INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (1,?,'inscrito','2026-12-13','2026-12-13')").run(workerData.participant);
        });
        parentPort.postMessage({ status: 201 });
      } catch (error) { parentPort.postMessage({ status: error.status || 500, message: error.message }); }
      finally { db.close(); parentPort.close(); }
    });
    parentPort.postMessage({ ready: true });`;
  const results = [];
  const readiness = [p1, p2].map(participant => new Promise((ready, reject) => {
    const worker = new Worker(new URL(`data:text/javascript,${encodeURIComponent(source)}`), { workerData: { path, participant } });
    workers.push(worker);
    const result = new Promise((resolveResult, rejectResult) => {
      worker.on('error', error => { reject(error); rejectResult(error); });
      worker.on('message', message => message.ready ? ready() : resolveResult(message));
    });
    results.push(result);
  }));
  await Promise.all(readiness);
  workers.forEach(worker => worker.postMessage('go'));
  const outcomes = await Promise.all(results);
  assert.deepEqual(outcomes.map(outcome => outcome.status).sort(), [201, 409]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n, 1);
  assert.equal(readCapacity(db, 1).available_seats, 0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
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
    const active = insertEnrollment(context.db, assigned, addParticipant(context.db, 'dashboard1'));
    insertEnrollment(context.db, other, addParticipant(context.db, 'dashboard2'));
    insertEnrollment(context.db, assigned, addParticipant(context.db, 'dashboard3'), 'cancelado');
    for (const actor of [admin, coordinator]) {
      assert.equal((await actor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 2);
    }
    assert.equal((await instructor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
    assert.equal((await participant.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 0);
    context.db.prepare("UPDATE enrollments SET status='cancelado' WHERE id=?").run(active);
    assert.equal((await admin.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
    assert.equal((await instructor.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 0);
  } finally { context.close(); }
});
