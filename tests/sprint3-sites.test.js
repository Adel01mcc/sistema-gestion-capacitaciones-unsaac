import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput, userInput } from './helpers.js';

const send = (actor, method, path, body = {}) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);

test('HU-25 / soporte organizativo: sedes, áreas dependientes y traslado de trabajadores conservan historial', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-org@demo.test', document: 'RRHH-ORG', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-org@demo.test');

  const s1 = (await send(rrhh, 'post', '/api/sites', { name: '  Sede   Cusco  ' }).expect(201)).body.data;
  const s2 = (await send(rrhh, 'post', '/api/sites', { name: 'Sede Arequipa' }).expect(201)).body.data;
  await send(rrhh, 'post', '/api/sites', { name: 'sede cusco' }).expect(409);

  const a1 = (await send(rrhh, 'post', '/api/areas', { site_id: s1.id, name: 'Ventas' }).expect(201)).body.data;
  const a2 = (await send(rrhh, 'post', '/api/areas', { site_id: s2.id, name: 'Logística' }).expect(201)).body.data;
  await send(rrhh, 'post', '/api/areas', { site_id: s1.id, name: 'ventas' }).expect(409);

  // Coordinador no puede gestionar sedes/trabajadores ni leer fichas personales.
  await send(coordinator, 'post', '/api/sites', { name: 'No permitido' }).expect(403);
  await coordinator.agent.get('/api/workers').expect(403);

  // Área de otra sede se rechaza en alta de trabajador; alta y traslado conservan historial append-only.
  await send(rrhh, 'post', '/api/workers', { user_id: 4, site_id: s1.id, area_id: a2.id }).expect(422);
  const worker = (await send(rrhh, 'post', '/api/workers', { user_id: 4, site_id: s1.id, area_id: a1.id }).expect(201)).body.data;
  await send(rrhh, 'post', '/api/workers', { user_id: 4, site_id: s1.id, area_id: a1.id }).expect(409);

  const transferred = (await send(rrhh, 'put', `/api/workers/${worker.id}`, { site_id: s2.id, area_id: a2.id }).expect(200)).body.data;
  assert.equal(transferred.id, worker.id);
  assert.equal(transferred.site_id, s2.id);
  assert.equal(transferred.area_id, a2.id);

  const history = (await rrhh.agent.get(`/api/workers/${worker.id}/assignments`).expect(200)).body;
  assert.equal(history.meta.total, 2);
  assert.equal(history.data[0].site_id, s2.id);
  assert.equal(history.data[1].site_id, s1.id);
});

test('HU-25 CP-25-V y CP-25-I: filtro por sede explícita respeta alcance de instructor y participante', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const instructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-h25@demo.test', document: 'RRHH-25', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-h25@demo.test');

  const s1 = (await send(rrhh, 'post', '/api/sites', { name: 'Sede Principal' }).expect(201)).body.data;
  const s2 = (await send(rrhh, 'post', '/api/sites', { name: 'Sede Secundaria' }).expect(201)).body.data;

  const ownAtS1 = (await send(coordinator, 'post', '/api/trainings', trainingInput({ code: 'S25-OWN', instructor_id: instructor.user.id })).expect(201)).body.data;
  const otherAtS1 = (await send(coordinator, 'post', '/api/trainings', trainingInput({ code: 'S25-OTHER', instructor_id: null })).expect(201)).body.data;
  const atS2 = (await send(coordinator, 'post', '/api/trainings', trainingInput({ code: 'S25-S2', instructor_id: instructor.user.id })).expect(201)).body.data;

  await send(coordinator, 'put', `/api/trainings/${ownAtS1.id}/sites`, { site_ids: [s1.id] }).expect(200);
  await send(coordinator, 'put', `/api/trainings/${otherAtS1.id}/sites`, { site_ids: [s1.id] }).expect(200);
  await send(coordinator, 'put', `/api/trainings/${atS2.id}/sites`, { site_ids: [s2.id] }).expect(200);
  await send(coordinator, 'post', `/api/trainings/${ownAtS1.id}/enrollments`, { participant_id: learner.user.id }).expect(201);

  const rrhhList = (await rrhh.agent.get('/api/trainings').query({ site_id: s1.id }).expect(200)).body;
  assert.deepEqual(rrhhList.data.map(row => row.id).sort(), [ownAtS1.id, otherAtS1.id].sort());
  assert.equal(rrhhList.meta.total, 2);

  // Instructor y participante solo ven sus cursos dentro de la sede filtrada.
  const instList = (await instructor.agent.get('/api/trainings').query({ site_id: s1.id }).expect(200)).body;
  assert.deepEqual(instList.data.map(row => row.id), [ownAtS1.id]);
  const learnerList = (await learner.agent.get('/api/trainings').query({ site_id: s1.id }).expect(200)).body;
  assert.deepEqual(learnerList.data.map(row => row.id), [ownAtS1.id]);

  // Sede inexistente o inválida se rechaza sin devolver todas las capacitaciones.
  await rrhh.agent.get('/api/trainings?site_id=999999').expect(404);
  await rrhh.agent.get('/api/trainings?site_id=abc').expect(422);
  await rrhh.agent.put(`/api/trainings/${ownAtS1.id}/sites`).set('X-CSRF-Token', rrhh.csrf).send({ site_ids: [s1.id] }).expect(403);
});

test('HU-25 CP-25-L: virtual sin sede, multisede sin duplicar y traslado posterior de trabajador', async t => {
  const context = await fixture(); t.after(() => context.close());
  const admin = await login(context.app);
  await send(admin, 'post', '/api/users', userInput({ email: 'rrhh-l25@demo.test', document: 'RRHH-L25', roles: ['rrhh'] })).expect(201);
  const rrhh = await login(context.app, 'rrhh-l25@demo.test');

  const s1 = (await send(admin, 'post', '/api/sites', { name: 'Sede Alfa' }).expect(201)).body.data;
  const s2 = (await send(admin, 'post', '/api/sites', { name: 'Sede Beta' }).expect(201)).body.data;
  const a1 = (await send(admin, 'post', '/api/areas', { site_id: s1.id, name: 'Área Alfa' }).expect(201)).body.data;
  const a2 = (await send(admin, 'post', '/api/areas', { site_id: s2.id, name: 'Área Beta' }).expect(201)).body.data;
  const worker = (await send(rrhh, 'post', '/api/workers', { user_id: 4, site_id: s1.id, area_id: a1.id }).expect(201)).body.data;

  const virtualCourse = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'S25-VIRT', modality: 'virtual', location: 'Enlace' })).expect(201)).body.data;
  const localS1 = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'S25-ALFA' })).expect(201)).body.data;
  const multiSite = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'S25-MULTI' })).expect(201)).body.data;

  await send(admin, 'put', `/api/trainings/${localS1.id}/sites`, { site_ids: [s1.id] }).expect(200);
  await send(admin, 'put', `/api/trainings/${multiSite.id}/sites`, { site_ids: [s1.id, s2.id] }).expect(200);
  await send(admin, 'post', `/api/trainings/${localS1.id}/enrollments`, { participant_id: 4 }).expect(201);

  // Trasladar al participante inscrito de Sede Alfa a Sede Beta NO mueve localS1 a Sede Beta.
  await send(rrhh, 'put', `/api/workers/${worker.id}`, { site_id: s2.id, area_id: a2.id }).expect(200);

  const listS1 = (await rrhh.agent.get('/api/trainings').query({ site_id: s1.id }).expect(200)).body;
  const listS2 = (await rrhh.agent.get('/api/trainings').query({ site_id: s2.id }).expect(200)).body;
  assert.deepEqual(listS1.data.map(row => row.id).sort(), [localS1.id, multiSite.id].sort());
  assert.deepEqual(listS2.data.map(row => row.id), [multiSite.id]);
  assert.equal(listS1.data.some(row => row.id === virtualCourse.id), false);
  assert.equal(listS1.data.find(row => row.id === multiSite.id).sites.length, 2);

  // Desactivar sede conserva la relación histórica en cursos ya asociados.
  await send(rrhh, 'put', `/api/sites/${s1.id}`, { name: 'Sede Alfa', active: false }).expect(200);
  assert.equal((await rrhh.agent.get('/api/trainings').query({ site_id: s1.id }).expect(200)).body.meta.total, 2);
});
