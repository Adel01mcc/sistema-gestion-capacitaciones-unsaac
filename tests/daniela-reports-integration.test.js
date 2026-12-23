import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { demoPassword, fixture, login, trainingInput, userInput } from './helpers.js';

async function createUserWithRole(app, admin, roleCode, email) {
  const response = await admin.agent
    .post('/api/users')
    .set('X-CSRF-Token', admin.csrf)
    .send(userInput({ email, document: `DOC-${roleCode.toUpperCase()}`, roles: [roleCode] }))
    .expect(201);
  return response.body.data;
}

function editableTraining(row, overrides = {}) {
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

async function seedReportDataset(context, admin) {
  const instructor = await admin.agent
    .get('/api/users?role=instructor')
    .expect(200)
    .then(r => r.body.data[0]);
  const participant = await admin.agent
    .get('/api/users?role=participante')
    .expect(200)
    .then(r => r.body.data[0]);
  const extraParticipant = await createUserWithRole(context.app, admin, 'participante', 'extra-rep@demo.test');

  const planned = (await admin.agent
    .post('/api/trainings')
    .set('X-CSRF-Token', admin.csrf)
    .send(trainingInput({
      code: 'REP-PLAN',
      title: 'Planificada reporte',
      start_date: '2027-06-01',
      end_date: '2027-06-02',
      status: 'planificada',
      instructor_id: instructor.id,
    }))
    .expect(201)).body.data;

  const scheduled = (await admin.agent
    .post('/api/trainings')
    .set('X-CSRF-Token', admin.csrf)
    .send(trainingInput({
      code: 'REP-PROG',
      title: 'Programada reporte',
      start_date: '2027-06-10',
      end_date: '2027-06-12',
      status: 'programada',
      instructor_id: instructor.id,
    }))
    .expect(201)).body.data;

  const finalTraining = (await admin.agent
    .post('/api/trainings')
    .set('X-CSRF-Token', admin.csrf)
    .send(trainingInput({
      code: 'REP-FIN',
      title: 'Finalizada reporte',
      start_date: '2027-06-20',
      end_date: '2027-06-20',
      status: 'programada',
      instructor_id: instructor.id,
      certification_enabled: true,
    }))
    .expect(201)).body.data;

  const session = (await admin.agent
    .post(`/api/trainings/${finalTraining.id}/sessions`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ title: 'Sesión única', date: '2027-06-20' })
    .expect(201)).body.data;

  const activeEnrollment = (await admin.agent
    .post(`/api/trainings/${finalTraining.id}/enrollments`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ participant_id: participant.id })
    .expect(201)).body.data;

  const cancelledEnrollment = (await admin.agent
    .post(`/api/trainings/${finalTraining.id}/enrollments`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ participant_id: extraParticipant.id })
    .expect(201)).body.data;

  await admin.agent
    .patch(`/api/enrollments/${cancelledEnrollment.id}`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ status: 'cancelado' })
    .expect(200);

  await admin.agent
    .post(`/api/trainings/${scheduled.id}/enrollments`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ participant_id: participant.id })
    .expect(201);

  const instructorSession = await login(context.app, instructor.email, demoPassword);
  await instructorSession.agent
    .put(`/api/sessions/${session.id}/attendance`)
    .set('X-CSRF-Token', instructorSession.csrf)
    .send({ records: [{ enrollment_id: activeEnrollment.id, status: 'presente' }] })
    .expect(200);

  await instructorSession.agent
    .put(`/api/enrollments/${activeEnrollment.id}/evaluation`)
    .set('X-CSRF-Token', instructorSession.csrf)
    .send({ grade: '17', observation: 'Aprobado en prueba' })
    .expect(200);

  await admin.agent
    .put(`/api/trainings/${finalTraining.id}`)
    .set('X-CSRF-Token', admin.csrf)
    .send(editableTraining(finalTraining, { status: 'en_curso' }))
    .expect(200);

  await admin.agent
    .put(`/api/trainings/${finalTraining.id}`)
    .set('X-CSRF-Token', admin.csrf)
    .send(editableTraining(finalTraining, { status: 'finalizada' }))
    .expect(200);

  await admin.agent
    .post(`/api/enrollments/${activeEnrollment.id}/certificate`)
    .set('X-CSRF-Token', admin.csrf)
    .send({ type: 'certificado' })
    .expect(201);

  return { planned, scheduled, finalTraining, participant, extraParticipant };
}

test('HU-14 integración PostgreSQL: conteos reales, filtros inclusivos, exclusión de cancelados y paginación SQL', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    await seedReportDataset(context, admin);

    const allRes = await admin.agent
      .get('/api/reports?from=2027-06-01&to=2027-06-30')
      .expect(200);
    assert.deepEqual(allRes.body.meta, { page: 1, pageSize: 20, total: 3, totalPages: 1 });
    assert.deepEqual(allRes.body.data, [
      { status: 'finalizada', trainings: 1, enrollments: 1, evaluated: 1, certificates: 1 },
      { status: 'planificada', trainings: 1, enrollments: 0, evaluated: 0, certificates: 0 },
      { status: 'programada', trainings: 1, enrollments: 1, evaluated: 0, certificates: 0 },
    ]);

    // Filtro inclusivo exacto de un solo día
    const exactRes = await admin.agent
      .get('/api/reports?from=2027-06-10&to=2027-06-10')
      .expect(200);
    assert.equal(exactRes.body.meta.total, 1);
    assert.deepEqual(exactRes.body.data, [
      { status: 'programada', trainings: 1, enrollments: 1, evaluated: 0, certificates: 0 },
    ]);

    // Paginación real desde PostgreSQL (LIMIT/OFFSET + COUNT(DISTINCT t.status))
    const p1 = await admin.agent.get('/api/reports?from=2027-06-01&to=2027-06-30&page=1&pageSize=1').expect(200);
    const p2 = await admin.agent.get('/api/reports?from=2027-06-01&to=2027-06-30&page=2&pageSize=1').expect(200);
    const p3 = await admin.agent.get('/api/reports?from=2027-06-01&to=2027-06-30&page=3&pageSize=1').expect(200);
    const pOut = await admin.agent.get('/api/reports?from=2027-06-01&to=2027-06-30&page=99&pageSize=1').expect(200);

    assert.deepEqual(p1.body.meta, { page: 1, pageSize: 1, total: 3, totalPages: 3 });
    assert.deepEqual(p2.body.meta, { page: 2, pageSize: 1, total: 3, totalPages: 3 });
    assert.deepEqual(p3.body.meta, { page: 3, pageSize: 1, total: 3, totalPages: 3 });
    assert.deepEqual(pOut.body.meta, { page: 99, pageSize: 1, total: 3, totalPages: 3 });
    assert.equal(p1.body.data[0].status, 'finalizada');
    assert.equal(p2.body.data[0].status, 'planificada');
    assert.equal(p3.body.data[0].status, 'programada');
    assert.deepEqual(pOut.body.data, []);

    // Período sin registros
    const emptyRes = await admin.agent.get('/api/reports?from=2029-01-01&to=2029-01-31').expect(200);
    assert.deepEqual(emptyRes.body.data, []);
    assert.deepEqual(emptyRes.body.meta, { page: 1, pageSize: 20, total: 0, totalPages: 0 });

    // Validación de rango invertido y parámetro desconocido
    await admin.agent.get('/api/reports?from=2027-06-30&to=2027-06-01').expect(422);
    await admin.agent.get('/api/reports?unknown=1').expect(422);
  } finally {
    await context.close();
  }
});

test('HU-14 integración PostgreSQL: autorización por permiso reports.view', async () => {
  const context = await fixture();
  try {
    await request(context.app).get('/api/reports').expect(401);

    const admin = await login(context.app);
    const rrhh = await createUserWithRole(context.app, admin, 'rrhh', 'rrhh-rep@demo.test');
    const gerencia = await createUserWithRole(context.app, admin, 'gerencia', 'gerencia-rep@demo.test');

    const coordSession = await login(context.app, 'coordinacion@demo.test');
    await coordSession.agent.get('/api/reports').expect(403);

    const partSession = await login(context.app, 'participante@demo.test');
    await partSession.agent.get('/api/reports').expect(403);

    const rrhhSession = await login(context.app, rrhh.email);
    await rrhhSession.agent.get('/api/reports').expect(200);

    const gerenciaSession = await login(context.app, gerencia.email);
    await gerenciaSession.agent.get('/api/reports').expect(200);
  } finally {
    await context.close();
  }
});

test('HU-27 integración PostgreSQL: transacción única, conflicto optimista, sesiones, eventos y permisos', async () => {
  const context = await fixture();
  try {
    await request(context.app).post('/api/trainings/1/reschedule').send({}).expect(401);

    const admin = await login(context.app);
    const participant = (await admin.agent.get('/api/users?role=participante').expect(200)).body.data[0];

    const partSession = await login(context.app, 'participante@demo.test');
    await partSession.agent
      .post('/api/trainings/1/reschedule')
      .set('X-CSRF-Token', partSession.csrf)
      .send({
        start_date: '2027-07-10',
        end_date: '2027-07-12',
        expected_start_date: '2027-07-01',
        expected_end_date: '2027-07-03',
        reason: 'Intento sin permiso',
      })
      .expect(403);

    const course = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({
        code: 'RES-INT-01',
        title: 'Taller reprogramable',
        start_date: '2027-07-10',
        end_date: '2027-07-12',
        status: 'programada',
      }))
      .expect(201)).body.data;

    const session = (await admin.agent
      .post(`/api/trainings/${course.id}/sessions`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ title: 'Sesión central', date: '2027-07-11' })
      .expect(201)).body.data;

    const enrollment = (await admin.agent
      .post(`/api/trainings/${course.id}/enrollments`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ participant_id: participant.id })
      .expect(201)).body.data;

    // Rango invertido rechazado antes de persistir
    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-15',
        end_date: '2027-07-10',
        expected_start_date: '2027-07-10',
        expected_end_date: '2027-07-12',
        reason: 'Ajuste con fechas invertidas',
      })
      .expect(422);

    // Sesión fuera del nuevo intervalo rechazada (409)
    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-12',
        end_date: '2027-07-15',
        expected_start_date: '2027-07-10',
        expected_end_date: '2027-07-12',
        reason: 'Ajuste incompatible con sesión',
      })
      .expect(409);

    // Conflicto optimista si expected_* no coincide con las fechas actuales
    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-09',
        end_date: '2027-07-13',
        expected_start_date: '2027-07-01',
        expected_end_date: '2027-07-03',
        reason: 'Fechas esperadas obsoletas',
      })
      .expect(409);

    const eventsBefore = (await context.db
      .prepare('SELECT COUNT(*) AS n FROM training_events WHERE training_id=?')
      .get(course.id)).n;

    // Reprogramación sin cambio real de fechas no duplica eventos
    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-10',
        end_date: '2027-07-12',
        expected_start_date: '2027-07-10',
        expected_end_date: '2027-07-12',
        reason: 'Sin cambio efectivo',
      })
      .expect(200);

    const eventsSameDates = (await context.db
      .prepare('SELECT COUNT(*) AS n FROM training_events WHERE training_id=?')
      .get(course.id)).n;
    assert.equal(eventsSameDates, eventsBefore);

    // Reprogramación válida conserva ID, estado, inscripciones y sesiones, y emite evento
    const rescheduled = (await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-09',
        end_date: '2027-07-14',
        expected_start_date: '2027-07-10',
        expected_end_date: '2027-07-12',
        reason: 'Ampliación de rango por logística',
      })
      .expect(200)).body.data;

    assert.equal(rescheduled.id, course.id);
    assert.equal(rescheduled.status, 'programada');
    assert.equal(rescheduled.start_date, '2027-07-09');
    assert.equal(rescheduled.end_date, '2027-07-14');
    assert.deepEqual(rescheduled.enrollments.map(row => row.id), [enrollment.id]);
    assert.deepEqual(rescheduled.sessions.map(row => row.id), [session.id]);

    const eventsAfter = (await context.db
      .prepare("SELECT COUNT(*) AS n FROM training_events WHERE training_id=? AND type='training.updated'")
      .get(course.id)).n;
    assert.equal(eventsAfter, 1);

    // Estado en_curso no es reprogramable
    await admin.agent
      .put(`/api/trainings/${course.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send(editableTraining(rescheduled, { status: 'en_curso' }))
      .expect(200);

    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-07-08',
        end_date: '2027-07-15',
        expected_start_date: '2027-07-09',
        expected_end_date: '2027-07-14',
        reason: 'Estado en curso no permitido',
      })
      .expect(409);
  } finally {
    await context.close();
  }
});

test('HU-13 integración PostgreSQL: filtro inclusivo y aislamiento por participante', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const { participant, extraParticipant } = await seedReportDataset(context, admin);

    const memberSession = await login(context.app, participant.email);
    const own = await memberSession.agent
      .get('/api/history?from=2027-06-10&to=2027-06-10')
      .expect(200);
    assert.equal(own.body.meta.total, 1);
    assert.equal(own.body.data[0].training_code, 'REP-PROG');

    await memberSession.agent
      .get(`/api/history?participant_id=${extraParticipant.id}`)
      .expect(403);

    await memberSession.agent
      .get('/api/history?from=2027-06-30&to=2027-06-01')
      .expect(422);
  } finally {
    await context.close();
  }
});
