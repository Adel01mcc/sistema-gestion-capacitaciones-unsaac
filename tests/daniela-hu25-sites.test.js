import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixture, login, trainingInput, userInput } from './helpers.js';
import { insertSite } from '../server/repositories/site-repository.js';
import { parseSiteQuery, parseTrainingsBySiteQuery, siteNameKey } from '../server/validation/site-validation.js';
import { parseTrainingInput } from '../server/validation/training-validation.js';
import { verifyDatabase } from '../server/verify-database.js';

function editable(row, overrides = {}) {
  const {
    code, title, description, start_date, end_date, start_time, end_time,
    modality, location, capacity, status, instructor_id, certification_enabled,
  } = row;
  return {
    code, title, description, start_date, end_date, start_time, end_time,
    modality, location, capacity, status, instructor_id, certification_enabled,
    ...overrides,
  };
}

test('HU-25 unitaria: validación de site_ids, filtros de sedes y normalización', () => {
  assert.equal(siteNameKey('  Sede   Cusco  Norte '), 'sede cusco norte');
  assert.equal(parseSiteQuery({ active: 'true', page: '2', pageSize: '50' }).active, true);
  assert.equal(parseTrainingsBySiteQuery({ site_id: '3', status: 'programada', from: '2027-01-01', to: '2027-01-31' }).site_id, 3);

  assert.throws(() => parseTrainingsBySiteQuery({}));
  assert.throws(() => parseTrainingsBySiteQuery({ site_id: '0' }));
  assert.throws(() => parseTrainingsBySiteQuery({ site_id: '1', from: '2027-02-01', to: '2027-01-01' }));
  assert.throws(() => parseTrainingsBySiteQuery({ site_id: '1', extra: 'no' }));

  const base = trainingInput({ site_ids: [1, 2] });
  assert.deepEqual(parseTrainingInput(base).site_ids, [1, 2]);
  assert.throws(() => parseTrainingInput(trainingInput({ site_ids: [2, 2] })));
  assert.throws(() => parseTrainingInput(trainingInput({ site_ids: [-1] })));
});

test('HU-25 integración PostgreSQL: 1 sede, multisede, virtual, inexistente, inactiva y duplicados', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const sites = (await admin.agent.get('/api/sites?pageSize=100').expect(200)).body.data;
    assert.ok(sites.length >= 2);
    const [siteA, siteB] = sites;
    const inactiveSite = await insertSite(
      context.db,
      'Sede Inactiva Prueba',
      siteNameKey('Sede Inactiva Prueba'),
      false,
      new Date().toISOString(),
    );

    // 1. Capacitación con una sede
    const single = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-ONE', title: 'Curso una sede', site_ids: [siteA.id] }))
      .expect(201)).body.data;
    assert.deepEqual(single.sites.map(s => s.id), [siteA.id]);

    // 2. Capacitación multisede (N:M sin duplicar capacitación)
    const multi = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-MULTI', title: 'Curso multisede', modality: 'hibrida', site_ids: [siteA.id, siteB.id] }))
      .expect(201)).body.data;
    assert.equal(multi.sites.length, 2);

    // 3. Capacitación virtual sin sede
    const virtualEmpty = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-V0', title: 'Virtual sin sede', modality: 'virtual', site_ids: [] }))
      .expect(201)).body.data;
    assert.deepEqual(virtualEmpty.sites, []);

    // 4. Capacitación virtual asociada a sedes
    const virtualWithSites = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-V2', title: 'Virtual multisede', modality: 'virtual', site_ids: [siteA.id, siteB.id] }))
      .expect(201)).body.data;
    assert.equal(virtualWithSites.sites.length, 2);

    // 5. Sede inexistente en mutación (422) y en consulta (404)
    await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-BAD', title: 'Sede inexistente', site_ids: [999999] }))
      .expect(422);
    await admin.agent.get('/api/reports/trainings-by-site?site_id=999999').expect(404);

    // 6. Sede inactiva rechazada en alta (422)
    await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-INACT', title: 'Sede inactiva', site_ids: [inactiveSite.id] }))
      .expect(422);

    // 7. Identificadores duplicados rechazados (422)
    await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'SITE-DUP', title: 'Sedes repetidas', site_ids: [siteA.id, siteA.id] }))
      .expect(422);

    // Conservar sede previamente asociada tras desactivarla, y rechazar añadir otra inactiva
    const secondInactive = await insertSite(
      context.db,
      'Sede Inactiva Dos',
      siteNameKey('Sede Inactiva Dos'),
      false,
      new Date().toISOString(),
    );
    await context.db.prepare('UPDATE sites SET active=0 WHERE id=?').run(siteB.id);

    const keptInactive = (await admin.agent
      .put(`/api/trainings/${multi.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send(editable(multi, { title: 'Curso multisede actualizado', site_ids: [siteA.id, siteB.id] }))
      .expect(200)).body.data;
    assert.equal(keptInactive.sites.length, 2);

    await admin.agent
      .put(`/api/trainings/${multi.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send(editable(keptInactive, { site_ids: [siteA.id, secondInactive.id] }))
      .expect(422);

    // Reporte por sede A vs sede B: virtual sin sede no aparece en ninguna
    const repA = (await admin.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}&pageSize=50`).expect(200)).body;
    const repB = (await admin.agent.get(`/api/reports/trainings-by-site?site_id=${siteB.id}&pageSize=50`).expect(200)).body;
    assert.deepEqual(repA.data.map(r => r.code).sort(), ['SITE-MULTI', 'SITE-ONE', 'SITE-V2']);
    assert.deepEqual(repB.data.map(r => r.code).sort(), ['SITE-MULTI', 'SITE-V2']);

    // Sede sin capacitaciones devuelve vacío
    const repEmpty = (await admin.agent.get(`/api/reports/trainings-by-site?site_id=${inactiveSite.id}`).expect(200)).body;
    assert.deepEqual(repEmpty.data, []);
    assert.equal(repEmpty.meta.total, 0);
  } finally {
    await context.close();
  }
});

test('HU-25 integración PostgreSQL: permisos, alcance, paginación SQL y traslado de trabajadores', async () => {
  const context = await fixture();
  try {
    await request(context.app).get('/api/sites').expect(401);
    await request(context.app).get('/api/reports/trainings-by-site?site_id=1').expect(401);

    const admin = await login(context.app);
    const [siteA, siteB] = (await admin.agent.get('/api/sites?pageSize=100').expect(200)).body.data;
    const participant = (await admin.agent.get('/api/users?role=participante').expect(200)).body.data[0];
    const instructor = (await admin.agent.get('/api/users?role=instructor').expect(200)).body.data[0];
    const rrhh = (await admin.agent
      .post('/api/users')
      .set('X-CSRF-Token', admin.csrf)
      .send(userInput({ email: 'rrhh-hu25@demo.test', document: 'RRHH-25', roles: ['rrhh'] }))
      .expect(201)).body.data;

    // 8. Permisos insuficientes
    const partSession = await login(context.app, participant.email);
    await partSession.agent.get('/api/sites').expect(403);
    await partSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}`).expect(403);

    const instSession = await login(context.app, instructor.email);
    await instSession.agent.get('/api/sites').expect(403);
    await instSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}`).expect(403);

    // 9. Alcance autorizado (RRHH con trainings.view_all + reports.view)
    const rrhhSession = await login(context.app, rrhh.email);
    await rrhhSession.agent.get('/api/sites').expect(200);

    // Crear 3 capacitaciones en siteA con fechas distintas para paginación SQL
    const c1 = (await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'PG-01', title: 'Curso pag 1', start_date: '2027-03-01', end_date: '2027-03-01', status: 'programada', site_ids: [siteA.id] })).expect(201)).body.data;
    await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'PG-02', title: 'Curso pag 2', start_date: '2027-03-10', end_date: '2027-03-10', status: 'planificada', site_ids: [siteA.id] })).expect(201);
    await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'PG-03', title: 'Curso pag 3', start_date: '2027-03-20', end_date: '2027-03-20', status: 'programada', site_ids: [siteA.id] })).expect(201);

    // 10. Paginación SQL real y filtros
    const page1 = (await rrhhSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}&page=1&pageSize=2`).expect(200)).body;
    const page2 = (await rrhhSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}&page=2&pageSize=2`).expect(200)).body;
    assert.deepEqual(page1.meta, { page: 1, pageSize: 2, total: 3, totalPages: 2 });
    assert.equal(page1.data.length, 2);
    assert.equal(page2.data.length, 1);
    assert.equal(page1.data[0].code, 'PG-03');
    assert.equal(page2.data[0].code, 'PG-01');

    const filtered = (await rrhhSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}&status=planificada&from=2027-03-05&to=2027-03-15`).expect(200)).body;
    assert.equal(filtered.meta.total, 1);
    assert.equal(filtered.data[0].code, 'PG-02');

    // 11. Traslado de trabajador no altera la sede asignada a la capacitación
    await admin.agent.post(`/api/trainings/${c1.id}/enrollments`).set('X-CSRF-Token', admin.csrf)
      .send({ participant_id: participant.id }).expect(201);
    await context.db.prepare('UPDATE users SET department=? WHERE id=?').run(siteB.name, participant.id);

    const afterTransferA = (await rrhhSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteA.id}`).expect(200)).body;
    const afterTransferB = (await rrhhSession.agent.get(`/api/reports/trainings-by-site?site_id=${siteB.id}`).expect(200)).body;
    assert.ok(afterTransferA.data.some(r => r.id === c1.id));
    assert.equal(afterTransferB.data.some(r => r.id === c1.id), false);
  } finally {
    await context.close();
  }
});

test('HU-25 integración PostgreSQL: históricos, PUT sin site_ids, HU-27, rollback y RLS', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const [siteA, siteB] = (await admin.agent.get('/api/sites?pageSize=100').expect(200)).body.data;

    // 12. Capacitaciones históricas sin sedes se conservan intactas
    const listBefore = (await admin.agent.get('/api/trainings').expect(200)).body.data;
    assert.ok(listBefore.some(t => t.code === 'DEMO-001' && Array.isArray(t.sites) && t.sites.length === 0));

    // 13. PUT sin site_ids conserva asociaciones existentes
    const created = (await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({
        code: 'KEEP-SITES',
        title: 'Conservar sedes',
        start_date: '2027-04-10',
        end_date: '2027-04-12',
        status: 'programada',
        site_ids: [siteA.id, siteB.id],
      })).expect(201)).body.data;

    const updatedWithoutSites = (await admin.agent.put(`/api/trainings/${created.id}`).set('X-CSRF-Token', admin.csrf)
      .send(editable(created, { title: 'Título actualizado sin tocar sedes' })).expect(200)).body.data;
    assert.deepEqual(updatedWithoutSites.sites.map(s => s.id).sort((a, b) => a - b), [siteA.id, siteB.id].sort((a, b) => a - b));

    // 14. Compatibilidad con HU-27: reprogramar conserva todas las sedes
    const rescheduled = (await admin.agent.post(`/api/trainings/${created.id}/reschedule`).set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-04-09',
        end_date: '2027-04-14',
        expected_start_date: '2027-04-10',
        expected_end_date: '2027-04-12',
        reason: 'Reprogramación manteniendo multisede',
      }).expect(200)).body.data;
    assert.deepEqual(rescheduled.sites.map(s => s.id).sort((a, b) => a - b), [siteA.id, siteB.id].sort((a, b) => a - b));

    // 15. Rollback ante error en training_sites: no deja capacitación huérfana
    const countBeforeRollback = (await context.db.prepare('SELECT COUNT(*) AS n FROM trainings').get()).n;
    await context.db.exec(`
      CREATE FUNCTION fail_training_sites() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'forced_site_link_failure'; END; $$;
      CREATE TRIGGER tr_fail_training_sites BEFORE INSERT ON training_sites
      FOR EACH ROW EXECUTE FUNCTION fail_training_sites();
    `);

    await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({ code: 'RB-SITE', title: 'Rollback sedes', site_ids: [siteA.id] }))
      .expect(500);

    await context.db.exec('DROP TRIGGER tr_fail_training_sites ON training_sites; DROP FUNCTION fail_training_sites();');
    const countAfterRollback = (await context.db.prepare('SELECT COUNT(*) AS n FROM trainings').get()).n;
    assert.equal(countAfterRollback, countBeforeRollback);

    // 16. RLS en sites y training_sites
    const report = await verifyDatabase(context.db);
    assert.deepEqual(report.tables_without_rls, []);
    const policies = await context.db
      .prepare("SELECT tablename FROM pg_policies WHERE schemaname=? AND tablename IN ('sites','training_sites')")
      .all(context.db.config.schema);
    assert.deepEqual(policies, []);
  } finally {
    await context.close();
  }
});
