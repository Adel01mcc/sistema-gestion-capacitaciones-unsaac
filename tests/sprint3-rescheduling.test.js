import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput, userInput } from './helpers.js';
import { rescheduleTraining } from '../server/services/rescheduling-service.js';

const send = (actor, method, path, body = {}) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);
const interval = (overrides = {}) => ({ start_date: '2027-02-10', end_date: '2027-02-11', start_time: '10:00', end_time: '12:00', reason: ' Ajuste de agenda ficticia ', ...overrides });

test('HU27 CP-27-V: coordinador reprograma una capacitación pendiente y consulta el motivo persistido', async t => {
  const context = await fixture(); t.after(context.close);
  const actor = await login(context.app, 'coordinacion@demo.test');
  const input = trainingInput({ code: 'HU27-VALIDA', instructor_id: 3, capacity: 7 });
  const previous = (await send(actor, 'post', '/api/trainings', input).expect(201)).body.data;
  const changed = (await send(actor, 'patch', `/api/trainings/${previous.id}/reschedule`, interval()).expect(200)).body.data;
  assert.equal(changed.training.id, previous.id);
  assert.equal(changed.training.start_date, '2027-02-10');
  assert.equal(changed.training.instructor_id, previous.instructor_id);
  assert.equal(changed.training.capacity, previous.capacity);
  assert.equal(changed.rescheduling.origin, 'reschedule');
  assert.equal(changed.rescheduling.reason, 'Ajuste de agenda ficticia');
  const history = await actor.agent.get(`/api/trainings/${previous.id}/reschedulings`).expect(200);
  assert.equal(history.body.meta.total, 1);
  assert.deepEqual(history.body.data[0], changed.rescheduling);
});

test('HU27 CP-27-V (integridad y avisos): conserva inscripciones, avisa sin exponer motivo y descarta recordatorio obsoleto', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  const created = (await send(coordinator, 'post', '/api/trainings', trainingInput({
    code: 'HU27-AVISOS', status: 'programada', instructor_id: 3, start_date: '2027-03-01', end_date: '2027-03-02',
  })).expect(201)).body.data;
  const enrollment = (await send(coordinator, 'post', `/api/trainings/${created.id}/enrollments`, { participant_id: learner.user.id }).expect(201)).body.data;

  // Simular un recordatorio pendiente de la fecha anterior antes de reprogramar.
  await context.db.prepare("INSERT INTO training_events (id,type,training_id,payload,occurred_at,dedupe_key) VALUES ('ev-old','training.reminder',?,?,?,?)")
    .run(created.id, JSON.stringify({ title: created.title, code: created.code, start_date: '2027-03-01', end_date: '2027-03-02', start_time: '09:00', end_time: '11:00', status: 'programada' }),
      '2027-02-28T14:00:00.000Z', `reminder:${created.id}:2027-03-01:09:00`);

  const rescheduled = (await send(coordinator, 'patch', `/api/trainings/${created.id}/reschedule`, {
    start_date: '2027-03-10', end_date: '2027-03-11', start_time: '14:00', end_time: '16:00', reason: 'Motivo interno confidencial',
  }).expect(200)).body.data;
  assert.equal(rescheduled.training.status, 'programada');
  assert.equal(rescheduled.training.enrollments.length, 1);
  assert.equal(rescheduled.training.enrollments[0].id, enrollment.id);

  // Al reintentar eventos pendientes, el recordatorio de la fecha vieja se descarta; el aviso de reprogramación no expone el motivo.
  await send(admin, 'post', '/api/notifications/retry', {}).expect(200);
  const inbox = (await learner.agent.get('/api/notifications').expect(200)).body.data;
  assert.ok(inbox.some(n => n.training_id === created.id && n.message.includes('2027-03-10')));
  assert.ok(inbox.every(n => !n.message.includes('Motivo interno confidencial')));
  assert.ok(inbox.every(n => n.title !== 'Recordatorio de capacitación'));
});

test('HU27 CP-27-I: rechaza estados no reprogramables, entradas inválidas, permisos y falla transaccional', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const instructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');

  const input = trainingInput({ code: 'HU27-ESTADOS', status: 'programada', instructor_id: instructor.user.id });
  const course = (await send(coordinator, 'post', '/api/trainings', input).expect(201)).body.data;

  // Reglas de validación (mismo intervalo, motivo vacío, fecha en el pasado, fin < inicio)
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({
    start_date: input.start_date, end_date: input.end_date, start_time: input.start_time, end_time: input.end_time,
  })).expect(422);
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({ reason: '   ' })).expect(422);
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({ start_date: '2020-01-01', end_date: '2020-01-02' })).expect(422);
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({ start_date: '2027-03-05', end_date: '2027-03-04' })).expect(422);
  await instructor.agent.patch(`/api/trainings/${course.id}/reschedule`).set('X-CSRF-Token', instructor.csrf).send(interval()).expect(403);
  await learner.agent.patch(`/api/trainings/${course.id}/reschedule`).set('X-CSRF-Token', learner.csrf).send(interval()).expect(403);
  await coordinator.agent.patch(`/api/trainings/${course.id}/reschedule`).send(interval()).expect(403);

  // Fallo de auditoría revierte fechas e historial
  const failingDb = Object.create(context.db);
  failingDb.prepare = sql => sql.includes('INSERT INTO audit_log')
    ? { run: async () => { throw new Error('fallo de auditoría ficticio'); } }
    : context.db.prepare(sql);
  await assert.rejects(rescheduleTraining(failingDb, course.id, interval(), coordinator.user), /fallo de auditoría/);
  assert.equal((await coordinator.agent.get(`/api/trainings/${course.id}`).expect(200)).body.data.start_date, input.start_date);
  assert.equal((await coordinator.agent.get(`/api/trainings/${course.id}/reschedulings`).expect(200)).body.meta.total, 0);

  // En curso, finalizada y cancelada rechazan PATCH /reschedule
  await send(coordinator, 'put', `/api/trainings/${course.id}`, { ...input, status: 'en_curso' }).expect(200);
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval()).expect(409);
  await send(coordinator, 'put', `/api/trainings/${course.id}`, { ...input, status: 'finalizada' }).expect(200);
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval()).expect(409);
  const cancelled = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'HU27-CANC' })).expect(201)).body.data;
  await send(admin, 'put', `/api/trainings/${cancelled.id}`, trainingInput({ code: 'HU27-CANC', status: 'cancelada' })).expect(200);
  await send(admin, 'patch', `/api/trainings/${cancelled.id}/reschedule`, interval()).expect(409);
  assert.equal((await coordinator.agent.get(`/api/trainings/${course.id}`).expect(200)).body.data.start_date, input.start_date);
});

test('HU27 CP-27-L: sesiones fuera de rango, acceso a motivos y compatibilidad con PUT', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const assignedInstructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'otro-inst-27@demo.test', document: 'INST-27', roles: ['instructor'] })).expect(201);
  const otherInstructor = await login(context.app, 'otro-inst-27@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-27@demo.test', document: 'RRHH-27', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-27@demo.test');

  const base = trainingInput({ code: 'HU27-LIMITE', instructor_id: assignedInstructor.user.id, start_date: '2027-04-01', end_date: '2027-04-05' });
  const course = (await send(coordinator, 'post', '/api/trainings', base).expect(201)).body.data;
  const e1 = (await send(coordinator, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: learner.user.id }).expect(201)).body.data;
  const session = (await send(coordinator, 'post', `/api/trainings/${course.id}/sessions`, { date: '2027-04-05', title: 'Sesión límite' }).expect(201)).body.data;
  await send(assignedInstructor, 'put', `/api/sessions/${session.id}/attendance`, { records: [{ enrollment_id: e1.id, status: 'presente' }] }).expect(200);

  // Acortar el rango dejando la sesión fuera falla con 409 y conserva asistencia y fechas.
  const outside = await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({ start_date: '2027-04-01', end_date: '2027-04-04' })).expect(409);
  assert.ok(outside.body.error.fields.sessions);
  assert.equal((await assignedInstructor.agent.get(`/api/sessions/${session.id}/attendance`).expect(200)).body.data[0].status, 'presente');

  // Ampliar incluyendo la sesión funciona y conserva sesiones/asistencia.
  await send(coordinator, 'patch', `/api/trainings/${course.id}/reschedule`, interval({ start_date: '2027-04-01', end_date: '2027-04-06', start_time: '09:00', end_time: '12:00' })).expect(200);
  // PUT sin cambio de intervalo NO crea historial; PUT con cambio de fechas crea origin='general_edit' y reason=null.
  await send(coordinator, 'put', `/api/trainings/${course.id}`, { ...base, start_date: '2027-04-01', end_date: '2027-04-06', start_time: '09:00', end_time: '12:00', title: 'Mismo horario' }).expect(200);
  await send(coordinator, 'put', `/api/trainings/${course.id}`, { ...base, start_date: '2027-04-01', end_date: '2027-04-07', start_time: '09:00', end_time: '12:00' }).expect(200);

  const assignedHistory = await assignedInstructor.agent.get(`/api/trainings/${course.id}/reschedulings`).expect(200);
  assert.equal(assignedHistory.body.meta.total, 2);
  assert.equal(assignedHistory.body.data[0].origin, 'general_edit');
  assert.equal(assignedHistory.body.data[0].reason, null);
  assert.equal(assignedHistory.body.data[1].origin, 'reschedule');

  // Instructor ajeno, RR. HH. y participante no consultan motivos de reprogramación.
  await otherInstructor.agent.get(`/api/trainings/${course.id}/reschedulings`).expect(404);
  await rrhh.agent.get(`/api/trainings/${course.id}/reschedulings`).expect(404);
  await learner.agent.get(`/api/trainings/${course.id}/reschedulings`).expect(404);
});
