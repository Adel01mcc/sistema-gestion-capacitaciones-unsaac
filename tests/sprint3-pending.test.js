import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput, userInput } from './helpers.js';

const send = (actor, method, path, body = {}) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);

test('HU-23 CP-23-V: identifica cumplidor, pendiente y exento en la población del requisito', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const instructor = await login(context.app, 'instructor@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-23@demo.test', document: 'RRHH-23', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-23@demo.test');

  const site = (await send(rrhh, 'post', '/api/sites', { name: 'Sede Central' }).expect(201)).body.data;
  const area = (await send(rrhh, 'post', '/api/areas', { site_id: site.id, name: 'Operaciones' }).expect(201)).body.data;
  const otherArea = (await send(rrhh, 'post', '/api/areas', { site_id: site.id, name: 'Archivo' }).expect(201)).body.data;

  const uComply = (await send(admin, 'post', '/api/users', userInput({ first_name: 'Ana', last_name: 'Cumple', email: 'ana23@demo.test', document: 'D23-1' })).expect(201)).body.data;
  const uPending = (await send(admin, 'post', '/api/users', userInput({ first_name: 'Beto', last_name: 'Pendiente', email: 'beto23@demo.test', document: 'D23-2' })).expect(201)).body.data;
  const uExempt = (await send(admin, 'post', '/api/users', userInput({ first_name: 'Carla', last_name: 'Exenta', email: 'carla23@demo.test', document: 'D23-3' })).expect(201)).body.data;
  const uOutside = (await send(admin, 'post', '/api/users', userInput({ first_name: 'Diego', last_name: 'OtraArea', email: 'diego23@demo.test', document: 'D23-4' })).expect(201)).body.data;

  await send(rrhh, 'post', '/api/workers', { user_id: uComply.id, site_id: site.id, area_id: area.id }).expect(201);
  const wPending = (await send(rrhh, 'post', '/api/workers', { user_id: uPending.id, site_id: site.id, area_id: area.id }).expect(201)).body.data;
  const wExempt = (await send(rrhh, 'post', '/api/workers', { user_id: uExempt.id, site_id: site.id, area_id: area.id }).expect(201)).body.data;
  const wOutside = (await send(rrhh, 'post', '/api/workers', { user_id: uOutside.id, site_id: site.id, area_id: otherArea.id }).expect(201)).body.data;

  const cInput = trainingInput({ code: 'REQ-SEG', instructor_id: instructor.user.id, status: 'programada', start_date: '2027-05-01', end_date: '2027-05-02' });
  const course = (await send(admin, 'post', '/api/trainings', cInput).expect(201)).body.data;
  const e1 = (await send(admin, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: uComply.id }).expect(201)).body.data;
  const s1 = (await send(admin, 'post', `/api/trainings/${course.id}/sessions`, { date: '2027-05-01', title: 'Sesión única' }).expect(201)).body.data;
  await send(instructor, 'put', `/api/sessions/${s1.id}/attendance`, { records: [{ enrollment_id: e1.id, status: 'presente' }] }).expect(200);
  await send(instructor, 'put', `/api/enrollments/${e1.id}/evaluation`, { grade: 15, observation: 'Aprobado' }).expect(200);
  await send(admin, 'put', `/api/trainings/${course.id}`, { ...cInput, status: 'en_curso' }).expect(200);
  await send(admin, 'put', `/api/trainings/${course.id}`, { ...cInput, status: 'finalizada' }).expect(200);

  const req = (await send(rrhh, 'post', '/api/requirements', {
    name: 'Seguridad operativa anual',
    site_id: site.id, area_id: area.id, compliance: 'aprobacion',
    period_start: '2027-01-01', period_end: '2027-12-31', training_ids: [course.id],
  }).expect(201)).body.data;
  await send(rrhh, 'put', `/api/requirements/${req.id}/exemptions/${wExempt.id}`, { reason: 'Licencia médica verificada' }).expect(200);
  // Trabajador fuera del área del requisito no puede ser exonerado en ese requisito.
  await send(rrhh, 'put', `/api/requirements/${req.id}/exemptions/${wOutside.id}`, { reason: 'Fuera de alcance' }).expect(422);

  // Por defecto devuelve solo los trabajadores pendientes; summary cubre los 3 elegibles (excluyendo OtraArea).
  const pendingOnly = (await rrhh.agent.get('/api/pending-workers').query({ requirement_id: req.id }).expect(200)).body;
  assert.deepEqual(pendingOnly.meta.summary, { eligible: 3, compliant: 1, exempt: 1, pending: 1 });
  assert.equal(pendingOnly.meta.total, 1);
  assert.equal(pendingOnly.data[0].id, wPending.id);
  assert.equal(pendingOnly.data[0].compliance_status, 'pendiente');

  const all = (await rrhh.agent.get(`/api/requirements/${req.id}/pending-workers`).query({ status: 'todos' }).expect(200)).body;
  assert.equal(all.meta.total, 3);
  const byName = new Map(all.data.map(row => [row.last_name, row]));
  assert.equal(byName.get('Cumple').compliance_status, 'cumple');
  assert.equal(byName.get('Cumple').fulfilled_by.grade, 15);
  assert.equal(byName.get('Exenta').compliance_status, 'exento');
  assert.equal(byName.get('Exenta').exemption.reason, 'Licencia médica verificada');
  assert.equal(byName.get('Pendiente').compliance_status, 'pendiente');

  // Al retirar la exención, vuelve a pendiente.
  await send(rrhh, 'delete', `/api/requirements/${req.id}/exemptions/${wExempt.id}`, {}).expect(200);
  const afterDelete = (await rrhh.agent.get('/api/pending-workers').query({ requirement_id: req.id }).expect(200)).body;
  assert.deepEqual(afterDelete.meta.summary, { eligible: 3, compliant: 1, exempt: 0, pending: 2 });
});

test('HU-23 CP-23-I: rechaza consultas sin permiso, sin definición previa o con parámetros inválidos', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const instructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'gerencia-23@demo.test', document: 'GER-23', roles: ['gerencia'] })).expect(201);
  const gerencia = await login(context.app, 'gerencia-23@demo.test');

  const course = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'REQ-INV' })).expect(201)).body.data;
  const req = (await send(admin, 'post', '/api/requirements', {
    name: 'Regla inactiva', compliance: 'inscripcion', period_start: '2027-01-01', period_end: '2027-12-31',
    training_ids: [course.id], active: false,
  }).expect(201)).body.data;

  // Sin permiso (incluye gerencia, coordinador, instructor, participante) no acceden a datos personales.
  for (const actor of [coordinator, instructor, learner, gerencia]) {
    await actor.agent.get(`/api/pending-workers?requirement_id=${req.id}`).expect(403);
    await actor.agent.get('/api/requirements').expect(403);
  }
  // Sin regla o regla inactiva / inválida
  await admin.agent.get('/api/pending-workers').expect(422);
  await admin.agent.get('/api/pending-workers?requirement_id=999999').expect(404);
  await admin.agent.get(`/api/pending-workers?requirement_id=${req.id}`).expect(409);
  await send(admin, 'post', '/api/requirements', {
    name: 'Fechas invertidas', compliance: 'inscripcion', period_start: '2027-05-02', period_end: '2027-05-01', training_ids: [course.id],
  }).expect(422);
  await send(admin, 'post', '/api/requirements', {
    name: 'Regla inválida', compliance: 'inventada', period_start: '2027-05-01', period_end: '2027-05-02', training_ids: [course.id],
  }).expect(422);
  await send(admin, 'post', '/api/requirements', {
    name: 'Sin capacitaciones', compliance: 'inscripcion', period_start: '2027-05-01', period_end: '2027-05-02', training_ids: [],
  }).expect(422);
});

test('HU-23 CP-23-L: fecha exacta de vencimiento, equivalencias y umbrales de asistencia/nota', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const instructor = await login(context.app, 'instructor@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-l23@demo.test', document: 'RRHH-L23', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-l23@demo.test');

  const site = (await send(rrhh, 'post', '/api/sites', { name: 'Sede Límite' }).expect(201)).body.data;
  const area = (await send(rrhh, 'post', '/api/areas', { site_id: site.id, name: 'General' }).expect(201)).body.data;

  const mkWorker = async (code) => {
    const user = (await send(admin, 'post', '/api/users', userInput({ first_name: 'Pers', last_name: code, email: `${code}@demo.test`, document: code })).expect(201)).body.data;
    return { user, worker: (await send(rrhh, 'post', '/api/workers', { user_id: user.id, site_id: site.id, area_id: area.id }).expect(201)).body.data };
  };
  const pExactEnd = await mkWorker('LIM-FIN');
  const pEquiv = await mkWorker('LIM-EQUIV');
  const pExpired = await mkWorker('LIM-VENC');
  const pLowGrade = await mkWorker('LIM-NOTA');

  // Curso A termina exactamente en period_end ('2027-06-30')
  const cExact = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'EQ-A', instructor_id: instructor.user.id, status: 'programada', start_date: '2027-06-30', end_date: '2027-06-30' })).expect(201)).body.data;
  // Curso B equivalente dentro del período
  const cEquiv = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'EQ-B', instructor_id: instructor.user.id, status: 'programada', start_date: '2027-03-01', end_date: '2027-03-01' })).expect(201)).body.data;
  // Curso C inicia un día después del vencimiento ('2027-07-01')
  const cAfter = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'EQ-C', instructor_id: instructor.user.id, status: 'programada', start_date: '2027-07-01', end_date: '2027-07-01' })).expect(201)).body.data;

  const sessionsByCourse = new Map();
  for (const course of [cExact, cEquiv, cAfter]) {
    const ses = (await send(admin, 'post', `/api/trainings/${course.id}/sessions`, { date: course.start_date, title: 'Sesión' }).expect(201)).body.data;
    sessionsByCourse.set(course.id, ses);
  }
  const complete = async (course, userId, grade) => {
    const enr = (await send(admin, 'post', `/api/trainings/${course.id}/enrollments`, { participant_id: userId }).expect(201)).body.data;
    const ses = sessionsByCourse.get(course.id);
    await send(instructor, 'put', `/api/sessions/${ses.id}/attendance`, { records: [{ enrollment_id: enr.id, status: 'presente' }] }).expect(200);
    await send(instructor, 'put', `/api/enrollments/${enr.id}/evaluation`, { grade, observation: 'Nota límite' }).expect(200);
  };
  await complete(cExact, pExactEnd.user.id, 14);
  await complete(cEquiv, pEquiv.user.id, 14);
  await complete(cExact, pLowGrade.user.id, 13.99);
  await complete(cAfter, pExpired.user.id, 18);

  for (const c of [cExact, cEquiv, cAfter]) {
    await send(admin, 'put', `/api/trainings/${c.id}`, trainingInput({ code: c.code, instructor_id: instructor.user.id, status: 'en_curso', start_date: c.start_date, end_date: c.end_date })).expect(200);
    await send(admin, 'put', `/api/trainings/${c.id}`, trainingInput({ code: c.code, instructor_id: instructor.user.id, status: 'finalizada', start_date: c.start_date, end_date: c.end_date })).expect(200);
  }

  const req = (await send(rrhh, 'post', '/api/requirements', {
    name: 'Equivalencia con vencimiento exacto', compliance: 'aprobacion',
    period_start: '2027-01-01', period_end: '2027-06-30', training_ids: [cExact.id, cEquiv.id, cAfter.id],
  }).expect(201)).body.data;

  const result = (await rrhh.agent.get('/api/pending-workers').query({ requirement_id: req.id }).expect(200)).body;
  assert.deepEqual(result.meta.summary, { eligible: 4, compliant: 2, exempt: 0, pending: 2 });
  assert.deepEqual(result.data.map(row => row.last_name).sort(), ['LIM-NOTA', 'LIM-VENC']);
});
