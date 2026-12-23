import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { confirmed } from '../src/results.ts';
import { mkdirSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fixture, login, trainingInput, userInput } from './helpers.js';
import { createTestDatabase } from './database.js';
import { createNotificationModule } from '../server/notifications/composition.js';

const mutate = (actor, method, path, body = {}) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);
async function scenario(t, options = {}) {
  const context = await fixture(options);
  t.after(context.close);
  const admin = await login(context.app), instructor = await login(context.app, 'instructor@demo.test'), participant = await login(context.app, 'participante@demo.test');
  const input = trainingInput({ code: 'SPRINT3', instructor_id: instructor.user.id, status: 'programada', start_date: '2027-01-20', end_date: '2027-01-24' });
  const training = (await mutate(admin, 'post', '/api/trainings', input).expect(201)).body.data;
  const enrollment = (await mutate(admin, 'post', `/api/trainings/${training.id}/enrollments`, { participant_id: participant.user.id }).expect(201)).body.data;
  const sessions = [];
  for (let day = 20; day <= 24; day++) sessions.push((await mutate(admin, 'post', `/api/trainings/${training.id}/sessions`, { date: `2027-01-${day}`, title: `Sesión ${day}` }).expect(201)).body.data);
  async function mark(statuses = ['presente','tardanza','presente','presente','ausente']) {
    for (const [index, status] of statuses.entries()) await mutate(instructor, 'put', `/api/sessions/${sessions[index].id}/attendance`, { records: [{ enrollment_id: enrollment.id, status }] }).expect(200);
  }
  async function finish() {
    await mutate(admin, 'put', `/api/trainings/${training.id}`, { ...input, status: 'en_curso' }).expect(200);
    await mutate(admin, 'put', `/api/trainings/${training.id}`, { ...input, status: 'finalizada' }).expect(200);
  }
  return { ...context, admin, instructor, participant, input, training, enrollment, sessions, mark, finish };
}

test('Sprint3 HU-09/12: pendiente, cero y extremos; validación no sustituye resultados', async t => {
  const s = await scenario(t), path = `/api/enrollments/${s.enrollment.id}`;
  const result = () => s.participant.agent.get(`${path}/results`).expect(200);
  let row = (await result()).body.data;
  assert.equal(row.evaluation, null); assert.equal(row.attendance, null);
  for (const grade of [0,20,'14,5','14']) {
    const saved = await mutate(s.instructor, 'put', `${path}/evaluation`, { grade, observation: 'Observación con ñ y tildes.' }).expect(200);
    const data = confirmed(s.enrollment.id, saved.body.data);
    assert.equal(data.evaluation.grade, String(grade).replace(',', '.'));
    assert.deepEqual((await result()).body.data, data);
  }
  for (const grade of [-0.01,20.01,'21','', ' ', '0x10', '1e1', 'foo', null, false]) await mutate(s.instructor, 'put', `${path}/evaluation`, { grade }).expect(422);
  await mutate(s.instructor, 'put', `${path}/evaluation`, { grade: 15, observation: 'x'.repeat(2001) }).expect(422);
  assert.equal((await result()).body.data.evaluation.grade, '14');
  await s.instructor.agent.put(`${path}/evaluation`).send({ grade: 15 }).expect(403);
  await mutate(s.participant, 'put', `${path}/evaluation`, { grade: 20 }).expect(404);
  await s.participant.agent.get('/api/enrollments?pageSize=101').expect(422);
  const listed = (await s.participant.agent.get('/api/enrollments').expect(200)).body;
  assert.equal(listed.meta.total, 1);
  assert.equal(listed.data[0].id, s.enrollment.id);
  assert.equal((await s.participant.agent.get(`/api/trainings/${s.training.id}`).expect(200)).body.data.enrollments.length, 1);
});

test('Sprint3 HU-06/08: cupo, duplicados, reactivación, lote atómico y asistencia cero', async t => {
  const s = await scenario(t);
  await mutate(s.admin, 'post', `/api/trainings/${s.training.id}/enrollments`, { participant_id: s.participant.user.id }).expect(409);
  await mutate(s.admin, 'post', `/api/trainings/${s.training.id}/enrollments`, { participant_id: s.instructor.user.id }).expect(422);
  await mutate(s.admin, 'put', `/api/trainings/${s.training.id}`, { ...s.input, capacity: 1 }).expect(200);
  const extra = (await mutate(s.admin, 'post', '/api/users', userInput({ email: 'sin-cupo@demo.test' })).expect(201)).body.data;
  await mutate(s.admin, 'post', `/api/trainings/${s.training.id}/enrollments`, { participant_id: extra.id }).expect(409);
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE training_id=?').get(s.training.id)).n, 1);
  const path = `/api/sessions/${s.sessions[0].id}/attendance`;
  await mutate(s.instructor, 'put', path, { records: [{ enrollment_id: s.enrollment.id, status: 'ausente' }] }).expect(200);
  assert.equal((await s.participant.agent.get(`/api/enrollments/${s.enrollment.id}/results`).expect(200)).body.data.attendance, 0);
  for (const records of [
    [{ enrollment_id: s.enrollment.id, status: 'presente' }, { enrollment_id: 999999, status: 'presente' }],
    [{ enrollment_id: s.enrollment.id, status: 'presente' }, { enrollment_id: s.enrollment.id, status: 'ausente' }],
  ]) await mutate(s.instructor, 'put', path, { records }).expect(422);
  assert.equal((await s.instructor.agent.get(path).expect(200)).body.data[0].status, 'ausente');
  await mutate(s.admin, 'patch', `/api/enrollments/${s.enrollment.id}`, { status: 'cancelado' }).expect(200);
  await mutate(s.instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 14 }).expect(409);
  await s.participant.agent.get(`/api/trainings/${s.training.id}`).expect(404);
  await mutate(s.admin, 'patch', `/api/enrollments/${s.enrollment.id}`, { status: 'inscrito' }).expect(200);
  await mutate(s.instructor, 'put', path, { records: [{ enrollment_id: s.enrollment.id, status: 'tardanza' }] }).expect(200);
  assert.equal((await s.instructor.agent.get(path).expect(200)).body.data.length, 1);
});

test('Sprint3 HU-10/18: umbral 14/80, emisión concurrente única, PDF persistente y privacidad', async t => {
  const s = await scenario(t);
  await s.db.prepare('UPDATE users SET first_name=?,last_name=? WHERE id=?').run('María Ángeles '.repeat(7).slice(0,80).trim(), 'Muñoz Ñúñez '.repeat(8).slice(0,80).trim(), s.participant.user.id);
  s.input.title = 'Capacitación en prevención, gestión y evaluación '.repeat(4).slice(0,160).trim();
  await s.mark();
  await mutate(s.instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 14 }).expect(200);
  const issue = () => mutate(s.admin, 'post', `/api/enrollments/${s.enrollment.id}/certificate`);
  await issue().expect(409);
  await s.finish();
  const concurrent = await Promise.all([issue(), issue()]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), [200,201]);
  assert.deepEqual(concurrent[0].body.data, concurrent[1].body.data);
  const cert = confirmed(s.enrollment.id, concurrent[0].body.data).certificate;
  assert.equal(cert.type, 'certificado');
  assert.equal(cert.downloadable, true);
  const download = actor => actor.agent.get(`/api/certificates/${cert.id}/download`);
  const pdf = await download(s.participant).expect(200).expect('Content-Type', /application\/pdf/);
  assert.ok(Buffer.isBuffer(pdf.body)); assert.match(pdf.body.subarray(0, 8).toString(), /^%PDF-/);
  assert.match(pdf.headers['content-disposition'], /attachment/);
  assert.deepEqual((await download(s.participant).expect(200)).body, pdf.body);
  await s.db.prepare("UPDATE users SET first_name='Nombre posterior' WHERE id=?").run(s.participant.user.id);
  assert.deepEqual((await download(s.admin).expect(200)).body, pdf.body, 'snapshot y PDF históricos no cambian');
  const other = await mutate(s.admin, 'post', '/api/users', userInput()).expect(201);
  const stranger = await login(s.app, other.body.data.email);
  await download(stranger).expect(404);
  await stranger.agent.get(`/api/enrollments/${s.enrollment.id}/results`).expect(404);
  await stranger.agent.get(`/api/history?participant_id=${s.participant.user.id}`).expect(403);
  await download(s.instructor).expect(404);
  await request(s.app).get(`/api/certificates/${cert.id}/download`).expect(401);
  await s.participant.agent.get('/api/certificates/999999/download').expect(404);
  await s.db.prepare("UPDATE certificates SET status='anulado' WHERE id=?").run(cert.id);
  await download(s.participant).expect(404);
  await issue().expect(409);
  assert.equal((await s.participant.agent.get(`/api/enrollments/${s.enrollment.id}/results`).expect(200)).body.data.certificate.downloadable, false);
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM certificates').get()).n, 1);
  await mutate(s.instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 20 }).expect(409);
  await mutate(s.instructor, 'put', `/api/sessions/${s.sessions[0].id}/attendance`, { records: [{ enrollment_id: s.enrollment.id, status: 'presente' }] }).expect(409);
  mkdirSync('.verification/sprint3', { recursive: true });
  writeFileSync('.verification/sprint3/certificado-ficticio.pdf', pdf.body);
});

test('Sprint3 HU-10: rechaza nota, asistencia insuficiente o incompleta y certificación deshabilitada', async t => {
  const s = await scenario(t);
  const cases = [
    { grade: 13.99, present: 5 }, { grade: 14, present: 3 }, { grade: 14, present: 4, missing: true },
    { grade: 14, present: 5, enabled: false },
  ];
  // Solo se escribe asistencia antes de finalizar. Cada caso usa su propia capacitación.
  for (const [index, item] of cases.entries()) {
    const input = { ...s.input, code: 'ELEGIBLE-' + index, certification_enabled: item.enabled ?? true };
    const course = (await mutate(s.admin, 'post', '/api/trainings', input).expect(201)).body.data;
    const member = (await mutate(s.admin, 'post', '/api/trainings/' + course.id + '/enrollments', { participant_id: s.participant.user.id }).expect(201)).body.data;
    for (let i = 0; i < 5; i++) {
      const session = (await mutate(s.admin, 'post', '/api/trainings/' + course.id + '/sessions',
        { date: '2027-01-' + (20 + i), title: 'Sesión ' + i }).expect(201)).body.data;
      if (item.missing && i === 4) continue;
      await mutate(s.instructor, 'put', '/api/sessions/' + session.id + '/attendance', {
        records: [{ enrollment_id: member.id, status: i < item.present ? 'presente' : 'ausente' }],
      }).expect(200);
    }
    const path = '/api/enrollments/' + member.id;
    await mutate(s.instructor, 'put', path + '/evaluation', { grade: item.grade }).expect(200);
    for (const status of ['en_curso','finalizada']) await mutate(s.admin, 'put', '/api/trainings/' + course.id, { ...input, status }).expect(200);
    for (const type of ['certificado', 'constancia']) await mutate(s.admin, 'post', path + '/certificate', { type }).expect(409);
  }
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM certificates').get()).n, 0);
});

test('Sprint3: constancia de aprobación conserva tipo, titular y emisión única', async t => {
  const s = await scenario(t);
  const path = '/api/enrollments/' + s.enrollment.id;
  await mutate(s.admin, 'post', path + '/certificate', { type: 'otro' }).expect(422);
  await mutate(s.admin, 'put', path + '/evaluation', { grade: 18 }).expect(404);
  await mutate(s.instructor, 'put', path + '/evaluation', { grade: '18.5' }).expect(200);
  await s.mark(); await s.finish();
  const response = await mutate(s.admin, 'post', path + '/certificate', { type: 'constancia' }).expect(201);
  const doc = confirmed(s.enrollment.id, response.body.data).certificate;
  assert.equal(doc.type, 'constancia');
  await mutate(s.admin, 'post', path + '/certificate', { type: 'certificado' }).expect(409);
  const read = async actor => (await actor.agent.get(path + '/results').expect(200)).body.data;
  assert.equal((await read(s.instructor)).certificate.downloadable, false);
  assert.equal((await read(s.participant)).certificate.downloadable, true);
  await s.participant.agent.get('/api/certificates/' + doc.id + '/download').expect(200).expect('Content-Type', /pdf/);
});

test('Sprint3: instructor ajeno y participante no acceden a listas, marcas o resultados de terceros', async t => {
  const s = await scenario(t);
  const another = (await mutate(s.admin, 'post', '/api/users', userInput({ email: 'instructor-otro@demo.test', roles: ['instructor'] })).expect(201)).body.data;
  const instructor = await login(s.app, another.email);
  for (const actor of [instructor,s.participant]) {
    await actor.agent.get(`/api/trainings/${s.training.id}/enrollments`).expect(404);
    const own = await actor.agent.get(`/api/sessions/${s.sessions[0].id}/attendance`).expect(actor === s.participant ? 200 : 404);
    if (actor === s.participant) assert.deepEqual(own.body.data, []);
  }
  await instructor.agent.get(`/api/enrollments/${s.enrollment.id}/results`).expect(404);
  await mutate(instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 20 }).expect(404);
  await mutate(s.participant, 'post', `/api/enrollments/${s.enrollment.id}/certificate`).expect(403);
  await mutate(s.participant, 'post', `/api/trainings/${s.training.id}/enrollments`, { participant_id: s.participant.user.id }).expect(403);
  assert.equal((await s.participant.agent.get('/api/dashboard').expect(200)).body.data.enrollments, 1);
});

test('Sprint3: sesión e inscripción de capacitaciones distintas no se mezclan en API ni SQL', async t => {
  const s = await scenario(t);
  const otherTraining = (await mutate(s.admin, 'post', '/api/trainings', { ...s.input, code: 'SPRINT3-OTRA' }).expect(201)).body.data;
  const otherEnrollment = (await mutate(s.admin, 'post', `/api/trainings/${otherTraining.id}/enrollments`, { participant_id: s.participant.user.id }).expect(201)).body.data;
  await mutate(s.instructor, 'put', `/api/sessions/${s.sessions[0].id}/attendance`, { records: [{ enrollment_id: otherEnrollment.id, status: 'presente' }] }).expect(422);
  await assert.rejects(s.db.prepare("INSERT INTO attendance(session_id,enrollment_id,status,recorded_by,updated_at) VALUES (?,?,'presente',?,?)")
    .run(s.sessions[0].id, otherEnrollment.id, s.instructor.user.id, new Date().toISOString()), { code: '23514' });
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM attendance').get()).n, 0);
});

test('Sprint3: fallo de auditoría revierte evaluación y certificado con sus datos', async t => {
  const s = await scenario(t);
  await s.db.exec(`CREATE FUNCTION reject_learning_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.entity IN ('evaluation','certificate') THEN RAISE EXCEPTION 'Fallo ficticio de auditoría'; END IF; RETURN NEW; END;
    $$; CREATE TRIGGER reject_learning_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION reject_learning_audit();`);
  const original = console.error; console.error = () => {};
  try { await mutate(s.instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 14 }).expect(500); }
  finally { console.error = original; }
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM evaluations').get()).n, 0);
  await s.db.exec('DROP TRIGGER reject_learning_audit ON audit_log');
  await mutate(s.instructor, 'put', `/api/enrollments/${s.enrollment.id}/evaluation`, { grade: 14 }).expect(200);
  await s.mark(); await s.finish();
  await s.db.exec('CREATE TRIGGER reject_learning_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION reject_learning_audit()');
  console.error = () => {};
  try { await mutate(s.admin, 'post', `/api/enrollments/${s.enrollment.id}/certificate`).expect(500); }
  finally { console.error = original; }
  assert.equal((await s.db.prepare('SELECT COUNT(*) AS n FROM certificates').get()).n, 0);
});

test('Sprint3 HU-26: inscrito recibe aviso y recordatorio a 24h; sin duplicados ni avisos obsoletos', async t => {
  let clock = '2027-01-19T13:59:59.000Z';
  const s = await scenario(t, { notificationOptions: { clock: () => clock } });
  const module = s.app.locals.notifications;
  const notices = async () => (await s.participant.agent.get('/api/notifications').expect(200)).body.data;
  assert.equal((await notices()).length, 1, 'inscripción posterior a programar produce aviso propio');
  await module.reminders.run();
  assert.equal((await notices()).filter(row => row.title.includes('Recordatorio')).length, 0);
  clock = '2027-01-19T14:00:00.000Z';
  await Promise.all([module.reminders.run(), module.reminders.run()]);
  assert.equal((await notices()).filter(row => row.title.includes('Recordatorio')).length, 1);
  const changed = { ...s.input, start_time: '08:00', end_time: '12:00' };
  await mutate(s.admin, 'put', `/api/trainings/${s.training.id}`, changed).expect(200);
  assert.equal((await notices()).filter(row => row.title.includes('Recordatorio')).length, 0, 'reprogramación invalida recordatorio anterior');
  await module.reminders.run();
  assert.equal((await notices()).filter(row => row.title.includes('Recordatorio')).length, 1);
  await mutate(s.admin, 'put', `/api/trainings/${s.training.id}`, { ...changed, status: 'cancelada' }).expect(200);
  await module.reminders.run();
  assert.equal((await notices()).filter(row => row.title.includes('Recordatorio')).length, 0);
});

test('Sprint3 HU-26: reactivar avisa una vez y cancelar retira el acceso a los avisos', async t => {
  const s = await scenario(t);
  const url = '/api/enrollments/' + s.enrollment.id;
  const count = async () => (await s.participant.agent.get('/api/notifications').expect(200)).body.meta.total;
  assert.equal(await count(), 1);
  await mutate(s.admin, 'patch', url, { status: 'cancelado' }).expect(200);
  assert.equal(await count(), 0);
  await mutate(s.admin, 'patch', url, { status: 'inscrito' }).expect(200);
  const restored = await count();
  assert.equal(restored, 2);
  await mutate(s.admin, 'patch', url, { status: 'inscrito' }).expect(200);
  assert.equal(await count(), restored);
});

test('Sprint3 HU-26: entrega fallida permanece pendiente, cancelación evita el recordatorio al reintentar', async t => {
  let fail = false;
  const clock = () => '2027-01-19T14:00:00.000Z';
  const s = await scenario(t, { notificationOptions: { clock, observers: [() => { if (fail) throw new Error('Fallo ficticio'); }], reportFailure: () => {} } });
  fail = true;
  await s.app.locals.notifications.reminders.run();
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM training_events WHERE type='training.reminder' AND processed_at IS NULL").get()).n, 1);
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM notifications n JOIN training_events e ON e.id=n.event_id WHERE e.type='training.reminder'").get()).n, 0);
  fail = false;
  await mutate(s.admin, 'put', `/api/trainings/${s.training.id}`, { ...s.input, status: 'cancelada' }).expect(200);
  const restarted = createNotificationModule(s.db, { clock });
  await restarted.events.retryPending();
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM notifications n JOIN training_events e ON e.id=n.event_id WHERE e.type='training.reminder'").get()).n, 0);
});

test('Sprint3: migración 002 a 003 y 004 conserva datos y permisos, reapertura idempotente y tablas privadas', async t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint3-upgrade-'));
  for (const name of ['001_schema.sql','002_integrity.sql']) copyFileSync(new URL(`../server/migrations/postgresql/${name}`, import.meta.url), join(directory, name));
  let db = await createTestDatabase({ migrationsDirectory: directory });
  t.after(async () => {
    await db.cleanup();
    if (dirname(resolve(directory)) !== base) throw new Error('Limpieza fuera de .verification.');
    rmSync(directory, { recursive: true });
  });
  await db.prepare("UPDATE roles SET name='Coordinación personalizada' WHERE code='coordinador'").run();
  const roles = await db.prepare('SELECT * FROM roles ORDER BY id').all();
  for (const file of ['003_attendance.sql', '004_sprint3.sql']) {
    copyFileSync(new URL(`../server/migrations/postgresql/${file}`, import.meta.url), join(directory, file));
    db = await db.reopen({ migrationsDirectory: directory });
  }
  db = await db.reopen({ migrationsDirectory: directory });
  assert.deepEqual(await db.prepare('SELECT * FROM roles ORDER BY id').all(), roles);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get()).n, 4);
  const tables = await db.prepare("SELECT relname,relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND relname IN ('attendance','evaluations','certificates') ORDER BY relname").all(db.config.schema);
  assert.equal(tables.length, 3); assert.ok(tables.every(row => row.relrowsecurity));
});
