import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fixture, login, trainingInput, userInput, demoPassword } from './helpers.js';
import { createTestDatabase } from './database.js';
import { createUser } from '../server/services/user-service.js';
import { parseAttendanceInput } from '../server/validation/participation-validation.js';

async function setup(t) {
  const context = await fixture();
  t.after(() => context.close());
  return { ...context, coordinator: await login(context.app, 'coordinacion@demo.test'), admin: await login(context.app) };
}
const send = (actor, method, path, input) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(input);
async function participant(context, suffix, overrides = {}) {
  const input = userInput({ email: `${suffix}@demo.test`, document: null, ...overrides }); delete input.roles;
  return (await send(context.coordinator, 'post', '/api/participants', input).expect(201)).body.data;
}
async function training(context, code, overrides = {}) {
  const input = trainingInput({ code, ...overrides });
  const row = (await send(context.coordinator, 'post', '/api/trainings', input).expect(201)).body.data;
  return { ...row, input };
}
async function enroll(context, course, person) {
  return (await send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: person.id }).expect(201)).body.data;
}
async function session(context, course, date = course.start_date) {
  return (await send(context.coordinator, 'post', `/api/trainings/${course.id}/sessions`, { date, title: `Sesión ficticia ${date}` }).expect(201)).body.data;
}
async function failAudit(db, entity) {
  await db.exec(`CREATE FUNCTION fail_participation_audit_fn() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.entity='${entity}' THEN RAISE EXCEPTION 'fallo ficticio de auditoría'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER fail_participation_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_participation_audit_fn();`);
}

test('HU-06 perfiles: coordinador crea, consulta y actualiza participante sin duplicar identidad ni historia', async t => {
  const context = await setup(t);
  const person = await participant(context, 'perfil-participante', { department: 'Área ficticia' });
  assert.deepEqual(person.roles, ['participante']);
  assert.deepEqual(person.permissions, ['learning.view']);
  assert.equal(person.password_hash, undefined);
  const list = (await context.coordinator.agent.get('/api/participants').query({ search: 'perfil-participante' }).expect(200)).body;
  assert.equal(list.meta.total, 1);
  assert.deepEqual(Object.keys(list.data[0]).sort(), ['active', 'department', 'first_name', 'id', 'last_name']);
  const byFullName = (await context.coordinator.agent.get('/api/participants').query({ search: `${person.first_name} ${person.last_name}` }).expect(200)).body.data;
  assert.ok(byFullName.some(row => row.id === person.id));
  const course = await training(context, 'PERFIL-HISTORIA');
  const enrollment = await enroll(context, course, person);
  const profile = (await context.coordinator.agent.get(`/api/participants/${person.id}`).expect(200)).body.data;
  const input = { first_name: profile.first_name, last_name: profile.last_name, email: profile.email, document: null, department: 'Área actualizada', active: false };
  const updated = (await send(context.coordinator, 'put', `/api/participants/${person.id}`, input).expect(200)).body.data;
  assert.equal(updated.id, person.id);
  assert.equal(updated.department, input.department);
  assert.equal(updated.active, false);
  assert.equal((await context.db.prepare('SELECT participant_id FROM enrollments WHERE id=?').get(enrollment.id)).participant_id, person.id);
  await send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: person.id }).expect(409);
});

test('HU-06 perfiles: permisos, CSRF, duplicados y roles administrativos se rechazan sin altas parciales', async t => {
  const context = await setup(t);
  const learner = await login(context.app, 'participante@demo.test');
  const input = userInput({ roles: ['participante'] });
  await request(context.app).post('/api/participants').send(input).expect(401);
  await learner.agent.get('/api/participants').expect(403);
  await send(learner, 'post', '/api/participants', input).expect(403);
  await context.coordinator.agent.post('/api/participants').send(input).expect(403);
  await send(context.coordinator, 'post', '/api/participants', { ...input, roles: ['administrador'] }).expect(403);
  await send(context.coordinator, 'post', '/api/participants', { ...input, first_name: '' }).expect(422);
  await send(context.coordinator, 'post', '/api/participants', { ...input, email: 'participante@demo.test' }).expect(409);
  await context.db.exec("INSERT INTO user_roles(user_id,role_id) SELECT 1,id FROM roles WHERE code='participante'");
  await context.coordinator.agent.get('/api/participants/1').expect(403);
  await send(context.coordinator, 'put', '/api/participants/1', input).expect(403);
  await context.coordinator.agent.get('/api/participants/3').expect(404);
  await context.coordinator.agent.get('/api/participants/0').expect(422);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 4);
});

test('CP-04 HTTP: dos peticiones al último cupo aceptan una inscripción y rechazan la otra', async t => {
  const context = await setup(t);
  const p1 = await participant(context, 'ultimo-uno'), p2 = await participant(context, 'ultimo-dos');
  const course = await training(context, 'CP04-HTTP', { capacity: 1 });
  const create = person => send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: person.id });
  const results = await Promise.all([create(p1), create(p2)]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  const row = (await context.coordinator.agent.get(`/api/trainings/${course.id}`).expect(200)).body.data;
  assert.equal(row.enrolled_count, 1);
  assert.equal(row.available_seats, 0);
  assert.equal(row.enrollments.length, 1);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(course.id)).n, 1);
});

test('HU-06: cancelar libera cupo y reinscribir reactiva la misma fila; cupo ocupado impide reactivación', async t => {
  const context = await setup(t);
  const p1 = await participant(context, 'reactivar-uno'), p2 = await participant(context, 'reactivar-dos');
  const course = await training(context, 'REACTIVAR', { capacity: 1 });
  const first = await enroll(context, course, p1);
  await send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: p1.id }).expect(409);
  await send(context.coordinator, 'patch', `/api/enrollments/${first.id}`, { status: 'cancelado' }).expect(200);
  const second = await enroll(context, course, p2);
  await send(context.coordinator, 'patch', `/api/enrollments/${first.id}`, { status: 'inscrito' }).expect(409);
  await send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: p1.id }).expect(409);
  await send(context.coordinator, 'patch', `/api/enrollments/${second.id}`, { status: 'cancelado' }).expect(200);
  const reactivated = await enroll(context, course, p1);
  assert.equal(reactivated.id, first.id);
  assert.equal(reactivated.created_at, first.created_at);
  assert.equal(reactivated.status, 'inscrito');
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(course.id)).n, 2);
});

test('HU-06: personas inválidas, referencias inexistentes, permisos y estados cerrados conservan datos', async t => {
  const context = await setup(t);
  const inactive = await participant(context, 'inscrito-inactivo', { active: false });
  const learner = await login(context.app, 'participante@demo.test');
  const course = await training(context, 'INVALIDOS-INSCRIPCION');
  const path = `/api/trainings/${course.id}/enrollments`;
  for (const participant_id of [1, inactive.id, 999999]) await send(context.coordinator, 'post', path, { participant_id }).expect(422);
  for (const input of [{}, { participant_id: '4' }, { participant_id: 4, extra: true }]) await send(context.coordinator, 'post', path, input).expect(422);
  await send(learner, 'post', path, { participant_id: 4 }).expect(403);
  await context.coordinator.agent.post(path).send({ participant_id: 4 }).expect(403);
  await send(context.coordinator, 'post', '/api/trainings/999999/enrollments', { participant_id: 4 }).expect(404);
  await send(context.coordinator, 'patch', '/api/enrollments/999999', { status: 'cancelado' }).expect(404);
  const enrollment = await enroll(context, course, { id: 4 });
  await send(context.coordinator, 'put', `/api/trainings/${course.id}`, { ...course.input, status: 'cancelada' }).expect(200);
  await send(context.coordinator, 'post', path, { participant_id: 4 }).expect(409);
  await send(context.coordinator, 'patch', `/api/enrollments/${enrollment.id}`, { status: 'cancelado' }).expect(409);
  assert.equal((await context.db.prepare('SELECT status FROM enrollments WHERE id=?').get(enrollment.id)).status, 'inscrito');
});

test('HU-11: participante consulta solo cursos e inscripción propios; instructor asignado ve lista mínima; view_all no revela lista', async t => {
  const context = await setup(t);
  const learner = await login(context.app, 'participante@demo.test');
  const teacher = await login(context.app, 'instructor@demo.test');
  const other = await participant(context, 'privacidad-otra-persona');
  const mine = await training(context, 'PRIVACIDAD-MIA', { instructor_id: teacher.user.id });
  const alien = await training(context, 'PRIVACIDAD-AJENA');
  const own = await enroll(context, mine, learner.user);
  await enroll(context, mine, other); await enroll(context, alien, other);
  const page = (await learner.agent.get('/api/trainings').query({ search: 'PRIVACIDAD' }).expect(200)).body;
  assert.deepEqual(page.data.map(row => row.id), [mine.id]);
  const detail = (await learner.agent.get(`/api/trainings/${mine.id}`).expect(200)).body.data;
  assert.deepEqual(detail.enrollments.map(row => row.id), [own.id]);
  await learner.agent.get(`/api/trainings/${alien.id}`).expect(404);
  const roster = (await teacher.agent.get(`/api/trainings/${mine.id}`).expect(200)).body.data.enrollments;
  assert.equal(roster.length, 2);
  assert.equal(JSON.stringify(roster).includes('email'), false);
  assert.equal(JSON.stringify(roster).includes('document'), false);
  await teacher.agent.get(`/api/trainings/${alien.id}`).expect(404);
  const rrhhInput = userInput({ email: 'rrhh-privacidad@demo.test', document: null, roles: ['rrhh'] });
  await send(context.admin, 'post', '/api/users', rrhhInput).expect(201);
  const rrhh = await login(context.app, rrhhInput.email);
  assert.deepEqual((await rrhh.agent.get(`/api/trainings/${mine.id}`).expect(200)).body.data.enrollments, []);
  assert.equal((await learner.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
  await send(context.coordinator, 'patch', `/api/enrollments/${own.id}`, { status: 'cancelado' }).expect(200);
  await learner.agent.get(`/api/trainings/${mine.id}`).expect(404);
});

test('HU-06: fallo de auditoría revierte la inscripción completa', async t => {
  const context = await setup(t);
  const course = await training(context, 'ROLLBACK-INSCRIPCION');
  await failAudit(context.db, 'enrollment');
  t.mock.method(console, 'error', () => {});
  const result = await send(context.coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: 4 }).expect(500);
  assert.deepEqual(result.body, { error: { message: 'Ocurrió un error inesperado. Inténtelo nuevamente.' } });
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(course.id)).n, 0);
});

test('HU-08 unitaria: lote rechaza estados desconocidos, IDs inválidos, duplicados y campos extra', () => {
  assert.deepEqual(parseAttendanceInput({ records: [{ enrollment_id: 1, status: 'presente' }] }), { records: [{ enrollment_id: 1, status: 'presente' }] });
  for (const input of [{ records: [] }, { records: [{ enrollment_id: 0, status: 'presente' }] }, { records: [{ enrollment_id: 1, status: 'justificado' }] }, { records: [{ enrollment_id: 1, status: 'ausente' }, { enrollment_id: 1, status: 'presente' }] }, { records: [{ enrollment_id: 1, status: 'presente', extra: true }] }]) {
    assert.throws(() => parseAttendanceInput(input), { status: 422 });
  }
  assert.throws(() => parseAttendanceInput({ records: Array.from({ length: 501 }, (_, index) => ({ enrollment_id: index + 1, status: 'presente' })) }), { status: 422 });
});

test('HU-08: instructor asignado registra/corrige, consulta por sesión y conserva una marca; participante solo consulta la propia', async t => {
  const context = await setup(t);
  const teacher = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  const other = await participant(context, 'asistencia-otra');
  const course = await training(context, 'ASISTENCIA-VALIDA', { instructor_id: teacher.user.id, end_date: '2027-01-21' });
  const first = await enroll(context, course, learner.user), second = await enroll(context, course, other);
  const day1 = await session(context, course), day2 = await session(context, course, '2027-01-21');
  const path = `/api/sessions/${day1.id}/attendance`;
  const firstBatch = [{ enrollment_id: first.id, status: 'presente' }, { enrollment_id: second.id, status: 'ausente' }];
  assert.deepEqual((await send(teacher, 'put', path, { records: firstBatch }).expect(200)).body.data, firstBatch);
  const before = await context.db.prepare('SELECT id FROM attendance WHERE enrollment_id=? AND session_id=?').get(second.id, day1.id);
  await send(teacher, 'put', path, { records: [{ enrollment_id: second.id, status: 'tardanza' }] }).expect(200);
  assert.equal((await context.db.prepare('SELECT id FROM attendance WHERE enrollment_id=? AND session_id=?').get(second.id, day1.id)).id, before.id);
  assert.deepEqual((await learner.agent.get(path).expect(200)).body.data, [{ enrollment_id: first.id, status: 'presente' }]);
  await send(learner, 'put', path, { records: firstBatch }).expect(403);
  await send(teacher, 'put', `/api/sessions/${day2.id}/attendance`, { records: [{ enrollment_id: first.id, status: 'ausente' }] }).expect(200);
  const detail = (await learner.agent.get(`/api/trainings/${course.id}`).expect(200)).body.data;
  assert.equal(detail.enrollments[0].attendance_percentage, 50);
  assert.equal(detail.enrollments[0].attendance.length, 2);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM attendance').get()).n, 3);
});

test('HU-08: lote con inscripción ajena o cancelada no altera marcas; instructor ajeno, CSRF y cierre bloquean cambios', async t => {
  const context = await setup(t);
  const teacher = await login(context.app, 'instructor@demo.test');
  const course = await training(context, 'ASISTENCIA-LOTE', { instructor_id: teacher.user.id });
  const alienCourse = await training(context, 'ASISTENCIA-AJENA');
  const mine = await enroll(context, course, { id: 4 }), alien = await enroll(context, alienCourse, { id: 4 });
  const day = await session(context, course), alienDay = await session(context, alienCourse);
  const path = `/api/sessions/${day.id}/attendance`;
  await send(teacher, 'put', path, { records: [{ enrollment_id: mine.id, status: 'presente' }] }).expect(200);
  const before = await context.db.prepare('SELECT * FROM attendance ORDER BY id').all();
  await send(teacher, 'put', path, { records: [{ enrollment_id: mine.id, status: 'ausente' }, { enrollment_id: alien.id, status: 'presente' }] }).expect(422);
  assert.deepEqual(await context.db.prepare('SELECT * FROM attendance ORDER BY id').all(), before);
  await send(teacher, 'put', `/api/sessions/${alienDay.id}/attendance`, { records: [{ enrollment_id: alien.id, status: 'presente' }] }).expect(404);
  await teacher.agent.get(`/api/sessions/${alienDay.id}/attendance`).expect(404);
  await teacher.agent.put(path).send({ records: [{ enrollment_id: mine.id, status: 'presente' }] }).expect(403);
  await send(context.coordinator, 'patch', `/api/enrollments/${mine.id}`, { status: 'cancelado' }).expect(200);
  await send(teacher, 'put', path, { records: [{ enrollment_id: mine.id, status: 'ausente' }] }).expect(422);
  await send(context.coordinator, 'put', `/api/trainings/${course.id}`, { ...course.input, status: 'cancelada' }).expect(200);
  await send(teacher, 'put', path, { records: [{ enrollment_id: mine.id, status: 'ausente' }] }).expect(409);
  assert.deepEqual(await context.db.prepare('SELECT * FROM attendance ORDER BY id').all(), before);
});

test('HU-08: fallo de auditoría revierte corrección y alta del lote completo', async t => {
  const context = await setup(t);
  const other = await participant(context, 'rollback-asistencia');
  const course = await training(context, 'ROLLBACK-ASISTENCIA');
  const first = await enroll(context, course, { id: 4 }), second = await enroll(context, course, other);
  const day = await session(context, course);
  const path = `/api/sessions/${day.id}/attendance`;
  await send(context.coordinator, 'put', path, { records: [{ enrollment_id: first.id, status: 'presente' }] }).expect(200);
  const before = await context.db.prepare('SELECT * FROM attendance ORDER BY id').all();
  await failAudit(context.db, 'session_attendance');
  t.mock.method(console, 'error', () => {});
  await send(context.coordinator, 'put', path, { records: [{ enrollment_id: first.id, status: 'ausente' }, { enrollment_id: second.id, status: 'presente' }] }).expect(500);
  assert.deepEqual(await context.db.prepare('SELECT * FROM attendance ORDER BY id').all(), before);
});

test('HU-08 PostgreSQL: referencias cruzadas, movimientos históricos y snapshots antiguos se rechazan', async t => {
  const context = await setup(t);
  const course = await training(context, 'GUARDIA-ASISTENCIA'), alienCourse = await training(context, 'GUARDIA-AJENA');
  const other = await participant(context, 'guardia-otra');
  const first = await enroll(context, course, { id: 4 }), alien = await enroll(context, alienCourse, other);
  const day = await session(context, course);
  const insert = id => context.db.prepare("INSERT INTO attendance(enrollment_id,session_id,status,recorded_by,updated_at) VALUES (?,?,'presente',?,?) RETURNING id").run(id, day.id, context.coordinator.user.id, new Date().toISOString());
  await assert.rejects(insert(alien.id), { code: '23514' });
  await insert(first.id);
  await assert.rejects(context.db.prepare('UPDATE enrollments SET training_id=? WHERE id=?').run(alienCourse.id, first.id), { code: '23514' });
  await assert.rejects(context.db.prepare('UPDATE training_sessions SET training_id=? WHERE id=?').run(alienCourse.id, day.id), { code: '23514' });
  const stale = await context.db.pool.connect();
  try {
    await stale.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    assert.equal((await stale.query('SELECT status FROM enrollments WHERE id=$1', [first.id])).rows[0].status, 'inscrito');
    await send(context.coordinator, 'patch', `/api/enrollments/${first.id}`, { status: 'cancelado' }).expect(200);
    assert.equal((await stale.query('SELECT status FROM enrollments WHERE id=$1', [first.id])).rows[0].status, 'inscrito', 'Se conserva deliberadamente el snapshot antiguo.');
    await assert.rejects(stale.query("UPDATE attendance SET status='ausente' WHERE enrollment_id=$1 AND session_id=$2", [first.id, day.id]), error => error.code === '40001' && /attendance_requires_read_committed/.test(error.message));
  } finally { await stale.query('ROLLBACK'); stale.release(); }
  await assert.rejects(context.db.prepare("UPDATE attendance SET status='ausente' WHERE enrollment_id=?").run(first.id), { code: '23514' });
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM attendance').get()).n, 1);
});

test('HU-08 migración003: preserva usuarios, inscripciones, sesiones y permisos; reapertura idempotente y RLS', async t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'participation-migration-'));
  const migrationsDirectory = join(directory, 'migrations'); mkdirSync(migrationsDirectory);
  for (const version of ['001_schema.sql', '002_integrity.sql']) copyFileSync(new URL(`../server/migrations/postgresql/${version}`, import.meta.url), join(migrationsDirectory, version));
  let db = await createTestDatabase({ migrationsDirectory });
  t.after(async () => { try { await db.cleanup(); } finally { if (dirname(resolve(directory)) !== base) throw new Error('Directorio fuera de .verification.'); rmSync(directory, { recursive: true, force: true }); } });
  // La base 002 todavía no conoce columnas ni consultas agregadas en Sprint 3.
  for (const role of ['administrador', 'coordinador', 'instructor', 'participante']) {
    await createUser(db, { first_name: 'Cuenta', last_name: 'Histórica', email: role + '@demo.test', password: demoPassword, roles: [role] }, null);
  }
  await db.prepare(`INSERT INTO trainings(code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at)
    VALUES ('MIG-003','Curso histórico','2027-01-01','2027-01-01','09:00','11:00','presencial','Sala ficticia',20,'programada',1,'2026-12-19','2026-12-19')`).run();
  await db.prepare("INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (1,4,'inscrito','2026-12-19','2026-12-19')").run();
  const course = await db.prepare('SELECT * FROM trainings WHERE id=1').get();
  await db.prepare("INSERT INTO training_sessions(training_id,date,title,start_time,end_time,created_at) VALUES (1,?,'Histórico ficticio',?,?,'2026-12-19')").run(course.start_date, course.start_time, course.end_time);
  const enrollments = await db.prepare('SELECT * FROM enrollments').all(), sessions = await db.prepare('SELECT * FROM training_sessions').all(), users = await db.prepare('SELECT * FROM users ORDER BY id').all(), permissions = await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  copyFileSync(new URL('../server/migrations/postgresql/003_attendance.sql', import.meta.url), join(migrationsDirectory, '003_attendance.sql'));
  db = await db.reopen(); db = await db.reopen();
  assert.deepEqual(await db.prepare('SELECT * FROM enrollments').all(), enrollments);
  assert.deepEqual(await db.prepare('SELECT * FROM training_sessions').all(), sessions);
  assert.deepEqual(await db.prepare('SELECT * FROM users ORDER BY id').all(), users);
  assert.deepEqual(await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissions);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM schema_migrations WHERE version='003_attendance.sql'").get()).n, 1);
  assert.equal((await db.prepare("SELECT c.relrowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND c.relname='attendance'").get(db.config.schema)).relrowsecurity, true);
  await db.prepare("INSERT INTO attendance(enrollment_id,session_id,status,recorded_by,updated_at) VALUES (1,1,'presente',3,'2027-01-01')").run();
  const before = await db.prepare('SELECT * FROM attendance').all();
  copyFileSync(new URL('../server/migrations/postgresql/004_sprint3.sql', import.meta.url), join(migrationsDirectory, '004_sprint3.sql'));
  db = await db.reopen(); db = await db.reopen();
  assert.deepEqual(await db.prepare('SELECT * FROM attendance').all(), before);
  assert.deepEqual(await db.prepare('SELECT * FROM enrollments').all(), enrollments);
  assert.equal((await db.prepare('SELECT certification_enabled FROM trainings WHERE id=1').get()).certification_enabled, true);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND t.tgname IN ('attendance_validate','enrollments_preserve_attendance','sessions_preserve_attendance')").get(db.config.schema)).n, 3);
});
