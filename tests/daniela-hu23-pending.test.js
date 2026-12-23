import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { demoPassword, fixture, login, trainingInput, userInput } from './helpers.js';
import { parsePendingWorkersQuery } from '../server/validation/report-validation.js';
import { siteNameKey } from '../server/validation/site-validation.js';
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

test('HU-23 unitaria: validación de parámetros en parsePendingWorkersQuery', () => {
  const parsed = parsePendingWorkersQuery({
    training_id: '5',
    from: '2027-01-01',
    to: '2027-01-31',
    page: '2',
    pageSize: '10',
  });
  assert.equal(parsed.training_id, 5);
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 10);

  assert.throws(() => parsePendingWorkersQuery({ training_id: '0', from: '2027-01-01', to: '2027-01-31' }));
  assert.throws(() => parsePendingWorkersQuery({ training_id: '1', from: '2027-02-01', to: '2027-01-01' }));
  assert.throws(() => parsePendingWorkersQuery({ training_id: '1', from: '2027-01-01', to: '2027-01-31', extra: '1' }));
});

test('HU-23 integración PostgreSQL: población activa, obligatoriedad sede/área, aprobación sin certificado, paginación y RLS', async () => {
  const context = await fixture();
  try {
    await request(context.app)
      .get('/api/reports/pending-workers?training_id=1&from=2027-01-01&to=2027-12-31')
      .expect(401);

    const admin = await login(context.app);
    const rrhh = (await admin.agent
      .post('/api/users')
      .set('X-CSRF-Token', admin.csrf)
      .send(userInput({ email: 'rrhh-hu23@demo.test', document: 'RRHH-23', roles: ['rrhh'] }))
      .expect(201)).body.data;
    const coordSession = await login(context.app, 'coordinacion@demo.test');
    const rrhhSession = await login(context.app, rrhh.email);
    const participantSession = await login(context.app, 'participante@demo.test');

    // Permisos: coordinador y participante no tienen history.view
    await coordSession.agent
      .get('/api/reports/pending-workers?training_id=1&from=2027-01-01&to=2027-12-31')
      .expect(403);
    await participantSession.agent
      .get('/api/reports/pending-workers?training_id=1&from=2027-01-01&to=2027-12-31')
      .expect(403);
    await rrhhSession.agent
      .get('/api/reports/pending-workers?training_id=999999&from=2027-01-01&to=2027-12-31')
      .expect(404);

    const [siteCusco] = (await admin.agent.get('/api/sites?pageSize=100').expect(200)).body.data;
    const areaOps = await context.db
      .prepare('SELECT id FROM areas WHERE site_id=? AND normalized_name=?')
      .get(siteCusco.id, siteNameKey('Operaciones · demostración'));
    const areaOther = await context.db
      .prepare('INSERT INTO areas (site_id,name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?,?) RETURNING id')
      .get(siteCusco.id, 'Logística · prueba', siteNameKey('Logística · prueba'), 1, '2027-01-01T00:00:00Z', '2027-01-01T00:00:00Z');

    const instructor = (await admin.agent.get('/api/users?role=instructor').expect(200)).body.data[0];
    const partApproved = (await admin.agent.get('/api/users?role=participante').expect(200)).body.data[0];
    const partLowGrade = (await admin.agent.post('/api/users').set('X-CSRF-Token', admin.csrf)
      .send(userInput({ first_name: 'Ana', last_name: 'BajaNota', email: 'ana-baja@demo.test', document: 'HU23-1', roles: ['participante'] })).expect(201)).body.data;
    const partUnenrolled = (await admin.agent.post('/api/users').set('X-CSRF-Token', admin.csrf)
      .send(userInput({ first_name: 'Luis', last_name: 'SinInscripcion', email: 'luis-sin@demo.test', document: 'HU23-2', roles: ['participante'] })).expect(201)).body.data;
    const partInactiveWorker = (await admin.agent.post('/api/users').set('X-CSRF-Token', admin.csrf)
      .send(userInput({ first_name: 'Rosa', last_name: 'Inactiva', email: 'rosa-inact@demo.test', document: 'HU23-3', roles: ['participante'] })).expect(201)).body.data;
    const partOtherArea = (await admin.agent.post('/api/users').set('X-CSRF-Token', admin.csrf)
      .send(userInput({ first_name: 'Mario', last_name: 'OtraArea', email: 'mario-area@demo.test', document: 'HU23-4', roles: ['participante'] })).expect(201)).body.data;

    // Asignar trabajadores a áreas (partApproved ya está en areaOps por seedDemo)
    for (const [uid, areaId, active] of [
      [partLowGrade.id, areaOps.id, 1],
      [partUnenrolled.id, areaOps.id, 1],
      [partInactiveWorker.id, areaOps.id, 0],
      [partOtherArea.id, areaOther.id, 1],
    ]) {
      await context.db.prepare(
        'INSERT INTO workers (user_id,site_id,area_id,active,created_at,updated_at) VALUES (?,?,?,?,?,?)',
      ).run(uid, siteCusco.id, areaId, active, '2027-01-01T00:00:00Z', '2027-01-01T00:00:00Z');
    }

    const course = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({
        code: 'OBL-HU23',
        title: 'Seguridad obligatoria',
        start_date: '2027-11-01',
        end_date: '2027-11-15',
        status: 'programada',
        instructor_id: instructor.id,
        site_ids: [siteCusco.id],
      })).expect(201)).body.data;

    // Marcar obligatoria únicamente para siteCusco + areaOps
    await context.db.prepare(
      'INSERT INTO training_mandatory_targets (training_id,site_id,area_id,created_at) VALUES (?,?,?,?)',
    ).run(course.id, siteCusco.id, areaOps.id, '2027-01-01T00:00:00Z');

    const session = (await admin.agent
      .post(`/api/trainings/${course.id}/sessions`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ title: 'Sesión 1', date: '2027-11-05' })
      .expect(201)).body.data;

    const enrApproved = (await admin.agent.post(`/api/trainings/${course.id}/enrollments`).set('X-CSRF-Token', admin.csrf)
      .send({ participant_id: partApproved.id }).expect(201)).body.data;
    const enrLowGrade = (await admin.agent.post(`/api/trainings/${course.id}/enrollments`).set('X-CSRF-Token', admin.csrf)
      .send({ participant_id: partLowGrade.id }).expect(201)).body.data;

    const instSession = await login(context.app, instructor.email, demoPassword);
    await instSession.agent
      .put(`/api/sessions/${session.id}/attendance`)
      .set('X-CSRF-Token', instSession.csrf)
      .send({
        records: [
          { enrollment_id: enrApproved.id, status: 'presente' },
          { enrollment_id: enrLowGrade.id, status: 'presente' },
        ],
      })
      .expect(200);

    // partApproved aprueba con 14 (sin certificado emitido) -> NO debe aparecer como pendiente
    await instSession.agent
      .put(`/api/enrollments/${enrApproved.id}/evaluation`)
      .set('X-CSRF-Token', instSession.csrf)
      .send({ grade: '14', observation: 'Aprobado sin certificado' })
      .expect(200);

    // partLowGrade obtiene 13 -> debe seguir pendiente
    await instSession.agent
      .put(`/api/enrollments/${enrLowGrade.id}/evaluation`)
      .set('X-CSRF-Token', instSession.csrf)
      .send({ grade: '13', observation: 'Desaprobado' })
      .expect(200);

    // Consulta en rango que incluye t.end_date (2027-11-15)
    const pendingRes = (await rrhhSession.agent
      .get(`/api/reports/pending-workers?training_id=${course.id}&from=2027-11-10&to=2027-11-20&page=1&pageSize=10`)
      .expect(200)).body;

    assert.equal(pendingRes.meta.total, 2);
    assert.deepEqual(
      pendingRes.data.map(r => ({ first_name: r.first_name, reason: r.reason })),
      [
        { first_name: 'Ana', reason: 'Nota aprobatoria pendiente (< 14)' },
        { first_name: 'Luis', reason: 'Sin inscripción activa' },
      ],
    );
    for (const row of pendingRes.data) {
      assert.equal(row.training_id, course.id);
      assert.equal('email' in row, false);
      assert.equal('document' in row, false);
      assert.equal('password_hash' in row, false);
    }

    // Paginación SQL real (pageSize=1)
    const p1 = (await rrhhSession.agent
      .get(`/api/reports/pending-workers?training_id=${course.id}&from=2027-11-10&to=2027-11-20&page=1&pageSize=1`)
      .expect(200)).body;
    const p2 = (await rrhhSession.agent
      .get(`/api/reports/pending-workers?training_id=${course.id}&from=2027-11-10&to=2027-11-20&page=2&pageSize=1`)
      .expect(200)).body;
    assert.deepEqual(p1.meta, { page: 1, pageSize: 1, total: 2, totalPages: 2 });
    assert.equal(p1.data[0].first_name, 'Ana');
    assert.equal(p2.data[0].first_name, 'Luis');

    // Filtro por end_date: si el período no incluye 2027-11-15 (aunque incluya start_date 2027-11-01), devuelve vacío
    const outOfRange = (await rrhhSession.agent
      .get(`/api/reports/pending-workers?training_id=${course.id}&from=2027-11-01&to=2027-11-14`)
      .expect(200)).body;
    assert.equal(outOfRange.meta.total, 0);
    assert.deepEqual(outOfRange.data, []);

    // Capacitación cancelada no reporta pendientes
    await admin.agent.put(`/api/trainings/${course.id}`).set('X-CSRF-Token', admin.csrf)
      .send(editable(course, { status: 'cancelada' })).expect(200);
    const cancelledRes = (await rrhhSession.agent
      .get(`/api/reports/pending-workers?training_id=${course.id}&from=2027-11-10&to=2027-11-20`)
      .expect(200)).body;
    assert.equal(cancelledRes.meta.total, 0);

    // RLS en areas, workers y training_mandatory_targets
    const report = await verifyDatabase(context.db);
    assert.deepEqual(report.tables_without_rls, []);
  } finally {
    await context.close();
  }
});
