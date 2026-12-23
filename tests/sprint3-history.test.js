import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput, userInput } from './helpers.js';

const send = (actor, method, path, body) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);
async function course(actor, code, overrides = {}) {
  const input = trainingInput({ code, ...overrides });
  return { ...(await send(actor, 'post', '/api/trainings', input).expect(201)).body.data, input };
}
async function enroll(actor, trainingId, participantId = 4) {
  return (await send(actor, 'post', `/api/trainings/${trainingId}/enrollments`, { participant_id: participantId }).expect(201)).body.data;
}

test('HU13: filtro de período incluye una capacitación que termina exactamente en el límite', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app), learner = await login(context.app, 'participante@demo.test');
  const included = await course(admin, 'HIST-LIMITE', { start_date: '2027-01-01', end_date: '2027-01-05' });
  const excluded = await course(admin, 'HIST-FUERA', { start_date: '2027-01-06', end_date: '2027-01-07' });
  const own = await enroll(admin, included.id); await enroll(admin, excluded.id);
  const result = await learner.agent.get('/api/history').query({ from: '2027-01-05', to: '2027-01-05' }).expect(200);
  assert.deepEqual(result.body.data.map(row => row.id), [own.id]);
  assert.equal(result.body.meta.total, 1);
});

test('HU13 CP-13-V: RR. HH. consulta el historial consolidado de un trabajador con dos capacitaciones', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const instructor = await login(context.app, 'instructor@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh@demo.test', document: 'RRHH-001', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh@demo.test');
  const worker = (await send(admin, 'post', '/api/users', userInput({ email: 'trabajador-h13@demo.test', document: 'TRAB-013' })).expect(201)).body.data;

  const first = await course(admin, 'HIST-01', { status: 'programada', instructor_id: instructor.user.id, start_date: '2027-01-10', end_date: '2027-01-11' });
  const second = await course(admin, 'HIST-02', { status: 'planificada', instructor_id: instructor.user.id, start_date: '2027-02-01', end_date: '2027-02-02' });
  const e1 = await enroll(admin, first.id, worker.id);
  const e2 = await enroll(admin, second.id, worker.id);

  const s1 = (await send(admin, 'post', `/api/trainings/${first.id}/sessions`, { date: '2027-01-10', title: 'Sesión 1' }).expect(201)).body.data;
  await send(admin, 'post', `/api/trainings/${first.id}/sessions`, { date: '2027-01-11', title: 'Sesión 2' }).expect(201);
  await send(instructor, 'put', `/api/sessions/${s1.id}/attendance`, { records: [{ enrollment_id: e1.id, status: 'presente' }] }).expect(200);
  await send(instructor, 'put', `/api/enrollments/${e1.id}/evaluation`, { grade: 16, observation: 'Buen desempeño' }).expect(200);

  const response = await rrhh.agent.get('/api/history').query({ participant_id: worker.id }).expect(200);
  assert.equal(response.body.meta.total, 2);
  const byTraining = new Map(response.body.data.map(row => [row.training_id, row]));
  const h1 = byTraining.get(first.id);
  const h2 = byTraining.get(second.id);
  assert.equal(h1.session_count, 2);
  assert.equal(h1.attendance_recorded, 1);
  assert.deepEqual(h1.attendance_summary, { recorded: 1, missing: 1, present: 1, late: 0, absent: 0 });
  assert.equal(h1.attendance_percentage, 50);
  assert.equal(h1.evaluation.grade, 16);
  assert.equal(h1.attendance[1].status, null);
  assert.equal(h2.id, e2.id);
  assert.equal(h2.attendance_percentage, null);
  assert.equal(h2.evaluation, null);
  assert.equal(h2.certificate, null);
});

test('HU13 CP-13-I: participante y roles sin permiso no acceden a historiales ajenos', async t => {
  const context = await fixture(); t.after(() => context.close());
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const instructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');

  await context.app && await learner.agent.get('/api/history?participant_id=1').expect(403);
  await learner.agent.get('/api/history?participant_id=999999').expect(403);
  await coordinator.agent.get('/api/history').expect(403);
  await instructor.agent.get('/api/history').expect(403);
  await learner.agent.get('/api/history?from=2027-02-02&to=2027-02-01').expect(422);
  await learner.agent.get('/api/history?status=desconocido').expect(422);
});

test('HU13 CP-13-L: persona sin actividades, fecha de inicio exacta e identidad histórica inactiva', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-l@demo.test', document: 'RRHH-002', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-l@demo.test');
  const emptyWorker = (await send(admin, 'post', '/api/users', userInput({ email: 'sin-cursos@demo.test', document: 'TRAB-000' })).expect(201)).body.data;
  const historicalWorker = (await send(admin, 'post', '/api/users', userInput({ email: 'historico@demo.test', document: 'TRAB-HIS' })).expect(201)).body.data;

  const emptyHistory = await rrhh.agent.get('/api/history').query({ participant_id: emptyWorker.id }).expect(200);
  assert.deepEqual(emptyHistory.body.data, []);
  assert.equal(emptyHistory.body.meta.total, 0);
  await rrhh.agent.get('/api/history').query({ participant_id: 999999 }).expect(404);

  const course1 = await course(admin, 'HIST-INI', { start_date: '2027-03-10', end_date: '2027-03-15', instructor_id: 3 });
  const e1 = await enroll(admin, course1.id, historicalWorker.id);
  const instructor = await login(context.app, 'instructor@demo.test');
  await send(instructor, 'put', `/api/enrollments/${e1.id}/evaluation`, { grade: 0, observation: 'Cero registrado' }).expect(200);

  // Desactivar cuenta y retirar rol participante: RR. HH. aún conserva el historial.
  await send(admin, 'put', `/api/users/${historicalWorker.id}`, userInput({
    email: 'historico@demo.test', document: 'TRAB-HIS', active: false, roles: ['instructor'],
  })).expect(200);

  const byStart = await rrhh.agent.get('/api/history').query({ participant_id: historicalWorker.id, from: '2027-03-15', to: '2027-03-15', status: 'planificada' }).expect(200);
  assert.equal(byStart.body.meta.total, 1);
  assert.equal(byStart.body.data[0].evaluation.grade, 0);
  const byEnd = await rrhh.agent.get('/api/history').query({ participant_id: historicalWorker.id, from: '2027-03-10', to: '2027-03-10' }).expect(200);
  assert.equal(byEnd.body.meta.total, 1);
});
