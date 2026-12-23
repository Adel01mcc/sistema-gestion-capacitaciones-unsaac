import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { demoPassword, fixture, login, trainingInput, userInput } from './helpers.js';
import { parseRescheduleInput, RESCHEDULE_REASON_MAX } from '../server/validation/training-validation.js';
import { verifyDatabase } from '../server/verify-database.js';

const baseDates = {
  start_date: '2027-08-10',
  end_date: '2027-08-12',
  expected_start_date: '2027-08-05',
  expected_end_date: '2027-08-07',
};

test('HU-27 unitaria: validación del motivo y fechas en parseRescheduleInput', () => {
  const valid = parseRescheduleInput({ ...baseDates, reason: '  Cambio de disponibilidad del instructor  ' });
  assert.equal(valid.reason, 'Cambio de disponibilidad del instructor');

  const exactMax = parseRescheduleInput({ ...baseDates, reason: ` ${'a'.repeat(RESCHEDULE_REASON_MAX)} ` });
  assert.equal(exactMax.reason.length, RESCHEDULE_REASON_MAX);

  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: '' }));
  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: '   \t\n  ' }));
  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: 'a'.repeat(RESCHEDULE_REASON_MAX + 1) }));
  assert.throws(() => parseRescheduleInput({ ...baseDates }));
  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: 'Motivo válido', start_date: '2027-02-29' }));
  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: 'Motivo válido', end_date: '2027-08-01' }));
  assert.throws(() => parseRescheduleInput({ ...baseDates, reason: 'Motivo válido', expected_end_date: '2027-08-01' }));
});

test('HU-27 integración PostgreSQL: persistencia de motivo, historial sin datos sensibles y conservación académica', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const coord = await login(context.app, 'coordinacion@demo.test');
    const instructor = (await admin.agent.get('/api/users?role=instructor').expect(200)).body.data[0];
    const participant = (await admin.agent.get('/api/users?role=participante').expect(200)).body.data[0];
    const outsider = (await admin.agent
      .post('/api/users')
      .set('X-CSRF-Token', admin.csrf)
      .send(userInput({ email: 'ajeno-hu27@demo.test', document: 'AJENO-27', roles: ['participante'] }))
      .expect(201)).body.data;

    const course = (await coord.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', coord.csrf)
      .send(trainingInput({
        code: 'HU27-PERSIST',
        title: 'Seguridad industrial avanzada',
        start_date: '2027-09-10',
        end_date: '2027-09-12',
        status: 'programada',
        instructor_id: instructor.id,
      }))
      .expect(201)).body.data;

    const session = (await coord.agent
      .post(`/api/trainings/${course.id}/sessions`)
      .set('X-CSRF-Token', coord.csrf)
      .send({ title: 'Sesión práctica', date: '2027-09-11' })
      .expect(201)).body.data;

    const enrollment = (await coord.agent
      .post(`/api/trainings/${course.id}/enrollments`)
      .set('X-CSRF-Token', coord.csrf)
      .send({ participant_id: participant.id })
      .expect(201)).body.data;

    const instructorSession = await login(context.app, instructor.email, demoPassword);
    await instructorSession.agent
      .put(`/api/sessions/${session.id}/attendance`)
      .set('X-CSRF-Token', instructorSession.csrf)
      .send({ records: [{ enrollment_id: enrollment.id, status: 'presente' }] })
      .expect(200);

    await instructorSession.agent
      .put(`/api/enrollments/${enrollment.id}/evaluation`)
      .set('X-CSRF-Token', instructorSession.csrf)
      .send({ grade: '16', observation: 'Buen desempeño' })
      .expect(200);

    // Validaciones HTTP de motivo vacío, espacios y > 500 caracteres
    for (const badReason of ['', '   \n\t  ', 'x'.repeat(501)]) {
      await coord.agent
        .post(`/api/trainings/${course.id}/reschedule`)
        .set('X-CSRF-Token', coord.csrf)
        .send({
          start_date: '2027-09-09',
          end_date: '2027-09-14',
          expected_start_date: '2027-09-10',
          expected_end_date: '2027-09-12',
          reason: badReason,
        })
        .expect(422);
    }

    // Reprogramación válida #1
    const r1 = (await coord.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', coord.csrf)
      .send({
        start_date: '2027-09-09',
        end_date: '2027-09-14',
        expected_start_date: '2027-09-10',
        expected_end_date: '2027-09-12',
        reason: '  Mantenimiento de sala principal  ',
      })
      .expect(200)).body.data;

    // Conservación de ID, inscripciones, sesiones y evaluación registrada
    assert.equal(r1.id, course.id);
    assert.deepEqual(r1.enrollments.map(e => e.id), [enrollment.id]);
    assert.deepEqual(r1.sessions.map(s => s.id), [session.id]);
    const evalRow = await context.db
      .prepare('SELECT grade, observation FROM evaluations WHERE enrollment_id=?')
      .get(enrollment.id);
    assert.equal(evalRow.grade, 16);
    assert.equal(evalRow.observation, 'Buen desempeño');

    // Reprogramación sin cambio efectivo no inserta historial ni evento duplicado
    await coord.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', coord.csrf)
      .send({
        start_date: '2027-09-09',
        end_date: '2027-09-14',
        expected_start_date: '2027-09-09',
        expected_end_date: '2027-09-14',
        reason: 'Reenvío idéntico',
      })
      .expect(200);

    // Reprogramación válida #2
    await coord.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', coord.csrf)
      .send({
        start_date: '2027-09-08',
        end_date: '2027-09-15',
        expected_start_date: '2027-09-09',
        expected_end_date: '2027-09-14',
        reason: 'Extensión de horario por alta demanda',
      })
      .expect(200);

    // Consulta del historial: orden descendente, motivo trimmed, sin email/document/hash
    const historyRes = await coord.agent.get(`/api/trainings/${course.id}/reschedules`).expect(200);
    assert.equal(historyRes.body.data.length, 2);
    assert.equal(historyRes.body.data[0].reason, 'Extensión de horario por alta demanda');
    assert.equal(historyRes.body.data[0].previous_start_date, '2027-09-09');
    assert.equal(historyRes.body.data[0].new_start_date, '2027-09-08');
    assert.equal(historyRes.body.data[1].reason, 'Mantenimiento de sala principal');
    assert.equal(historyRes.body.data[1].previous_start_date, '2027-09-10');
    assert.equal(historyRes.body.data[1].new_start_date, '2027-09-09');
    for (const row of historyRes.body.data) {
      assert.equal('email' in row, false);
      assert.equal('document' in row, false);
      assert.equal('password_hash' in row, false);
      assert.ok(row.rescheduled_by_name);
    }

    // Permisos de lectura del historial:
    // - sin sesión -> 401
    // - participante inscrito -> 200
    // - instructor asignado -> 200
    // - participante ajeno -> 404
    await request(context.app).get(`/api/trainings/${course.id}/reschedules`).expect(401);
    const memberSession = await login(context.app, participant.email);
    await memberSession.agent.get(`/api/trainings/${course.id}/reschedules`).expect(200);
    await instructorSession.agent.get(`/api/trainings/${course.id}/reschedules`).expect(200);
    const outsiderSession = await login(context.app, outsider.email);
    await outsiderSession.agent.get(`/api/trainings/${course.id}/reschedules`).expect(404);
  } finally {
    await context.close();
  }
});

test('HU-27 integración PostgreSQL: concurrencia, rollback completo y restricciones SQL/RLS', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const course = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({
        code: 'HU27-CONC',
        title: 'Taller concurrente',
        start_date: '2027-10-10',
        end_date: '2027-10-12',
        status: 'programada',
      }))
      .expect(201)).body.data;

    // 1. Concurrencia: dos reprogramaciones simultáneas con mismas fechas esperadas
    const [resA, resB] = await Promise.all([
      admin.agent.post(`/api/trainings/${course.id}/reschedule`).set('X-CSRF-Token', admin.csrf).send({
        start_date: '2027-10-15',
        end_date: '2027-10-17',
        expected_start_date: '2027-10-10',
        expected_end_date: '2027-10-12',
        reason: 'Solicitud concurrente A',
      }),
      admin.agent.post(`/api/trainings/${course.id}/reschedule`).set('X-CSRF-Token', admin.csrf).send({
        start_date: '2027-10-20',
        end_date: '2027-10-22',
        expected_start_date: '2027-10-10',
        expected_end_date: '2027-10-12',
        reason: 'Solicitud concurrente B',
      }),
    ]);
    assert.deepEqual([resA.status, resB.status].sort((a, b) => a - b), [200, 409]);
    const rowsAfterConc = await context.db
      .prepare('SELECT * FROM training_reschedules WHERE training_id=?')
      .all(course.id);
    assert.equal(rowsAfterConc.length, 1);

    const winner = resA.status === 200 ? resA.body.data : resB.body.data;

    // 2. Rollback completo si falla la inserción en training_reschedules
    const eventsBeforeRollback = (await context.db
      .prepare('SELECT COUNT(*) AS n FROM training_events WHERE training_id=?')
      .get(course.id)).n;
    const auditBeforeRollback = (await context.db
      .prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity='training' AND entity_id=?")
      .get(course.id)).n;

    await context.db.exec(`
      CREATE FUNCTION fail_reschedule_insert() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'forced_reschedule_failure'; END; $$;
      CREATE TRIGGER tr_fail_reschedule BEFORE INSERT ON training_reschedules
      FOR EACH ROW EXECUTE FUNCTION fail_reschedule_insert();
    `);

    const failed = await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-11-01',
        end_date: '2027-11-03',
        expected_start_date: winner.start_date,
        expected_end_date: winner.end_date,
        reason: 'Debe revertirse completamente',
      });
    assert.equal(failed.status, 500);

    await context.db.exec('DROP TRIGGER tr_fail_reschedule ON training_reschedules; DROP FUNCTION fail_reschedule_insert();');

    const persistedAfterRollback = await context.db
      .prepare('SELECT start_date, end_date FROM trainings WHERE id=?')
      .get(course.id);
    assert.equal(persistedAfterRollback.start_date, winner.start_date);
    assert.equal(persistedAfterRollback.end_date, winner.end_date);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_reschedules WHERE training_id=?').get(course.id)).n, 1);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_events WHERE training_id=?').get(course.id)).n, eventsBeforeRollback);
    assert.equal((await context.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity='training' AND entity_id=?").get(course.id)).n, auditBeforeRollback);

    // 3. Restricciones SQL directas: año no bisiesto, sin cambio efectivo y bisiesto válido
    await assert.rejects(() => context.db.prepare(
      `INSERT INTO training_reschedules (training_id, previous_start_date, previous_end_date, new_start_date, new_end_date, reason, rescheduled_by, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(course.id, '2027-02-28', '2027-02-28', '2027-02-29', '2027-02-29', 'Fecha inválida', admin.user.id, '2027-01-01T00:00:00Z'));

    await assert.rejects(() => context.db.prepare(
      `INSERT INTO training_reschedules (training_id, previous_start_date, previous_end_date, new_start_date, new_end_date, reason, rescheduled_by, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(course.id, '2027-10-10', '2027-10-12', '2027-10-10', '2027-10-12', 'Sin cambio efectivo', admin.user.id, '2027-01-01T00:00:00Z'));

    await context.db.prepare(
      `INSERT INTO training_reschedules (training_id, previous_start_date, previous_end_date, new_start_date, new_end_date, reason, rescheduled_by, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(course.id, '2028-02-28', '2028-02-28', '2028-02-29', '2028-02-29', 'Bisiesto válido', admin.user.id, '2028-01-01T00:00:00Z');

    // 4. Seguridad RLS y verificación del esquema
    const report = await verifyDatabase(context.db);
    assert.deepEqual(report.tables_without_rls, []);
    const policies = await context.db
      .prepare("SELECT policyname FROM pg_policies WHERE schemaname=? AND tablename='training_reschedules'")
      .all(context.db.config.schema);
    assert.deepEqual(policies, []);
  } finally {
    await context.close();
  }
});

test('HU-27 integración PostgreSQL: conserva certificados existentes en otra capacitación al no permitir reprogramar finalizada', async () => {
  const context = await fixture();
  try {
    const admin = await login(context.app);
    const instructor = (await admin.agent.get('/api/users?role=instructor').expect(200)).body.data[0];
    const participant = (await admin.agent.get('/api/users?role=participante').expect(200)).body.data[0];

    const course = (await admin.agent
      .post('/api/trainings')
      .set('X-CSRF-Token', admin.csrf)
      .send(trainingInput({
        code: 'HU27-CERT',
        title: 'Curso certificado',
        start_date: '2027-12-01',
        end_date: '2027-12-01',
        status: 'programada',
        instructor_id: instructor.id,
        certification_enabled: true,
      }))
      .expect(201)).body.data;

    const session = (await admin.agent
      .post(`/api/trainings/${course.id}/sessions`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ title: 'Sesión única', date: '2027-12-01' })
      .expect(201)).body.data;

    const enrollment = (await admin.agent
      .post(`/api/trainings/${course.id}/enrollments`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ participant_id: participant.id })
      .expect(201)).body.data;

    const instSession = await login(context.app, instructor.email, demoPassword);
    await instSession.agent
      .put(`/api/sessions/${session.id}/attendance`)
      .set('X-CSRF-Token', instSession.csrf)
      .send({ records: [{ enrollment_id: enrollment.id, status: 'presente' }] })
      .expect(200);
    await instSession.agent
      .put(`/api/enrollments/${enrollment.id}/evaluation`)
      .set('X-CSRF-Token', instSession.csrf)
      .send({ grade: '18', observation: 'Sobresaliente' })
      .expect(200);

    const editable = ({
      code, title, description, start_date, end_date, start_time, end_time,
      modality, location, capacity, instructor_id, certification_enabled,
    }, status) => ({
      code, title, description, start_date, end_date, start_time, end_time,
      modality, location, capacity, status, instructor_id, certification_enabled,
    });

    await admin.agent.put(`/api/trainings/${course.id}`).set('X-CSRF-Token', admin.csrf).send(editable(course, 'en_curso')).expect(200);
    await admin.agent.put(`/api/trainings/${course.id}`).set('X-CSRF-Token', admin.csrf).send(editable(course, 'finalizada')).expect(200);
    const cert = (await admin.agent
      .post(`/api/enrollments/${enrollment.id}/certificate`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ type: 'certificado' })
      .expect(201)).body.data.certificate;

    // Una capacitación finalizada con certificado no puede reprogramarse y conserva el certificado íntegro
    await admin.agent
      .post(`/api/trainings/${course.id}/reschedule`)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        start_date: '2027-12-05',
        end_date: '2027-12-05',
        expected_start_date: '2027-12-01',
        expected_end_date: '2027-12-01',
        reason: 'Intento sobre finalizada',
      })
      .expect(409);

    const storedCert = await context.db
      .prepare('SELECT id, status FROM certificates WHERE id=?')
      .get(cert.id);
    assert.equal(storedCert.status, 'vigente');
  } finally {
    await context.close();
  }
});
