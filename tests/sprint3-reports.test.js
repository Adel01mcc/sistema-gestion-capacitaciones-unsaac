import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput, userInput } from './helpers.js';
import { exportReportsCsv, REPORT_EXPORT_LIMIT } from '../server/services/reports-service.js';

const send = (actor, method, path, body = {}) => actor.agent[method](path).set('X-CSRF-Token', actor.csrf).send(body);

test('HU-14: reportes devuelve métricas vacías y los cinco estados sin dividir entre cero', async t => {
  const context = await fixture();
  t.after(() => context.close());
  const admin = await login(context.app);
  const response = await admin.agent.get('/api/reports').query({ from: '2099-01-01' }).expect(200);
  assert.deepEqual(response.body.data.summary, {
    trainings: 0, participants: 0, enrollments: 0, capacity: 0, available_seats: 0,
    attendance_percentage: null, average_grade: null, certificates: 0,
  });
  assert.deepEqual(response.body.data.by_status, ['planificada', 'programada', 'en_curso', 'finalizada', 'cancelada'].map(status => ({ status, count: 0 })));
  assert.deepEqual(response.body.data.trainings, []);
  assert.deepEqual(response.body.meta, { page: 1, pageSize: 20, total: 0, totalPages: 0 });
});

test('HU-14 CP-14-V: métricas agregadas, sin duplicar sesiones ni participantes, concuerdan con cálculo manual', async t => {
  const context = await fixture();
  t.after(() => context.close());
  const admin = await login(context.app);
  const instructor = await login(context.app, 'instructor@demo.test');
  await send(admin, 'post', '/api/users', userInput({ email: 'gerencia@demo.test', document: 'GER-001', roles: ['gerencia'] })).expect(201);
  const gerencia = await login(context.app, 'gerencia@demo.test');

  const p1 = 4; // participante@demo.test
  const p2 = (await send(admin, 'post', '/api/users', userInput({ email: 'rep-p2@demo.test', document: 'REP-P2' })).expect(201)).body.data.id;
  const siteA = (await send(admin, 'post', '/api/sites', { name: 'Sede Norte Ficticia' }).expect(201)).body.data.id;
  const siteB = (await send(admin, 'post', '/api/sites', { name: 'Sede Sur Ficticia' }).expect(201)).body.data.id;

  // Curso 1 (finalizada, Sede A): 2 sesiones, 2 inscritos (p1, p2), 3 marcas positivas de 4 esperadas (75%), notas 16 y 0 (promedio 8), 1 certificado vigente.
  const c1Input = trainingInput({ code: 'REP-01', title: '=FormulaMaliciosa', instructor_id: instructor.user.id, capacity: 10, status: 'programada', start_date: '2027-04-01', end_date: '2027-04-02' });
  const c1 = (await send(admin, 'post', '/api/trainings', c1Input).expect(201)).body.data;
  await send(admin, 'put', `/api/trainings/${c1.id}/sites`, { site_ids: [siteA] }).expect(200);
  const e11 = (await send(admin, 'post', `/api/trainings/${c1.id}/enrollments`, { participant_id: p1 }).expect(201)).body.data;
  const e12 = (await send(admin, 'post', `/api/trainings/${c1.id}/enrollments`, { participant_id: p2 }).expect(201)).body.data;
  const s11 = (await send(admin, 'post', `/api/trainings/${c1.id}/sessions`, { date: '2027-04-01', title: 'S1' }).expect(201)).body.data;
  const s12 = (await send(admin, 'post', `/api/trainings/${c1.id}/sessions`, { date: '2027-04-02', title: 'S2' }).expect(201)).body.data;
  await send(instructor, 'put', `/api/sessions/${s11.id}/attendance`, { records: [{ enrollment_id: e11.id, status: 'presente' }, { enrollment_id: e12.id, status: 'tardanza' }] }).expect(200);
  await send(instructor, 'put', `/api/sessions/${s12.id}/attendance`, { records: [{ enrollment_id: e11.id, status: 'presente' }, { enrollment_id: e12.id, status: 'ausente' }] }).expect(200);
  await send(instructor, 'put', `/api/enrollments/${e11.id}/evaluation`, { grade: 16, observation: 'OK' }).expect(200);
  await send(instructor, 'put', `/api/enrollments/${e12.id}/evaluation`, { grade: 0, observation: 'Cero válido' }).expect(200);
  await send(admin, 'put', `/api/trainings/${c1.id}`, { ...c1Input, status: 'en_curso' }).expect(200);
  await send(admin, 'put', `/api/trainings/${c1.id}`, { ...c1Input, status: 'finalizada' }).expect(200);
  await send(admin, 'post', `/api/enrollments/${e11.id}/certificate`, { type: 'certificado' }).expect(201);

  // Curso 2 (programada, Sede A): p1 repite inscripción (participante distinto sigue siendo 2, no 3); 1 sesión, sin marcas aún -> 0% (0 de 1).
  const c2 = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'REP-02', title: '＋AnchoCompleto', instructor_id: instructor.user.id, capacity: 5, status: 'programada', start_date: '2027-04-05', end_date: '2027-04-05' })).expect(201)).body.data;
  await send(admin, 'put', `/api/trainings/${c2.id}/sites`, { site_ids: [siteA] }).expect(200);
  await send(admin, 'post', `/api/trainings/${c2.id}/enrollments`, { participant_id: p1 }).expect(201);
  await send(admin, 'post', `/api/trainings/${c2.id}/sessions`, { date: '2027-04-05', title: 'S1' }).expect(201);

  // Curso 3 (cancelada, Sede A): mantiene enrollment=1 y capacity=4 en enrollments/capacity, pero NO suma en participants/asistencia/promedio.
  const c3Input = trainingInput({ code: 'REP-03', instructor_id: instructor.user.id, capacity: 4, status: 'planificada', start_date: '2027-04-10', end_date: '2027-04-10' });
  const c3 = (await send(admin, 'post', '/api/trainings', c3Input).expect(201)).body.data;
  await send(admin, 'put', `/api/trainings/${c3.id}/sites`, { site_ids: [siteA] }).expect(200);
  await send(admin, 'post', `/api/trainings/${c3.id}/enrollments`, { participant_id: p1 }).expect(201);
  await send(admin, 'put', `/api/trainings/${c3.id}`, { ...c3Input, status: 'cancelada' }).expect(200);

  // Curso 4 (Sede B): no debe entrar al filtrar por Sede A.
  const c4 = (await send(admin, 'post', '/api/trainings', trainingInput({ code: 'REP-04', start_date: '2027-04-12', end_date: '2027-04-12' })).expect(201)).body.data;
  await send(admin, 'put', `/api/trainings/${c4.id}/sites`, { site_ids: [siteB] }).expect(200);

  const report = (await gerencia.agent.get('/api/reports').query({ site_id: siteA, from: '2027-04-01', to: '2027-04-30', page: 1, pageSize: 1 }).expect(200)).body;
  // Summary cubre todo el filtro aunque pageSize=1:
  // trainings=3, participants=2 (p1 y p2 en no cancelados), enrollments=4 (2+1+1), capacity=19 (10+5+4), available_seats=15
  // expected_attendance = 2*2 + 1*1 = 5; attended = 3 + 0 = 3 -> 60%
  // grades = [16, 0] -> promedio 8; certificates = 1
  assert.deepEqual(report.data.summary, {
    trainings: 3, participants: 2, enrollments: 4, capacity: 19, available_seats: 15,
    attendance_percentage: 60, average_grade: 8, certificates: 1,
  });
  assert.deepEqual(report.data.by_status, [
    { status: 'planificada', count: 0 }, { status: 'programada', count: 1 },
    { status: 'en_curso', count: 0 }, { status: 'finalizada', count: 1 }, { status: 'cancelada', count: 1 },
  ]);
  assert.equal(report.data.trainings.length, 1);
  assert.deepEqual(report.meta, { page: 1, pageSize: 1, total: 3, totalPages: 3 });

  // Dashboard con include=reports reutiliza exactamente la misma definición y filtros.
  const dashBase = (await gerencia.agent.get('/api/dashboard').expect(200)).body.data;
  assert.equal(dashBase.reports, undefined);
  const dashReports = (await gerencia.agent.get('/api/dashboard').query({ include: 'reports', site_id: siteA, from: '2027-04-01', to: '2027-04-30' }).expect(200)).body.data;
  assert.deepEqual(dashReports.reports, { summary: report.data.summary, by_status: report.data.by_status });

  // Exportación CSV exporta las 3 capacitaciones (no solo pageSize=1), incluye TOTAL y neutraliza fórmulas/ancho completo.
  const csv = await gerencia.agent.get('/api/reports/export.csv').query({ site_id: siteA, from: '2027-04-01', to: '2027-04-30', page: 1, pageSize: 1 }).expect(200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  const lines = csv.text.trim().split('\r\n');
  assert.equal(lines.length, 5); // cabecera + 3 capacitaciones + TOTAL
  assert.ok(lines.some(line => line.includes(`"\t'=FormulaMaliciosa"`)));
  assert.ok(lines.some(line => line.includes(`"\t'＋AnchoCompleto"`)));
  assert.ok(lines[4].startsWith('"","TOTAL","Total del filtro","","","","3","2","4","19","15","60","8","1"'));
});

test('HU-14 CP-14-I y CP-14-L: permisos, referencias inexistentes, validación y límite de exportación', async t => {
  const context = await fixture();
  t.after(() => context.close());
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const instructor = await login(context.app, 'instructor@demo.test');
  const learner = await login(context.app, 'participante@demo.test');
  const admin = await login(context.app);

  for (const actor of [coordinator, instructor, learner]) {
    await actor.agent.get('/api/reports').expect(403);
    await actor.agent.get('/api/reports/export.csv').expect(403);
    await actor.agent.get('/api/dashboard?include=reports').expect(403);
  }
  await admin.agent.get('/api/dashboard?site_id=1').expect(422);
  await admin.agent.get('/api/reports?from=2027-05-02&to=2027-05-01').expect(422);
  await admin.agent.get('/api/reports?site_id=abc').expect(422);
  await admin.agent.get('/api/reports?status=invalido').expect(422);
  await admin.agent.get('/api/reports?site_id=999999').expect(404);
  await admin.agent.get('/api/reports?training_id=999999').expect(404);
  await admin.agent.get('/api/reports?instructor_id=999999').expect(404);

  // Frontera de exportación > REPORT_EXPORT_LIMIT sin truncar en silencio.
  const fakeDb = {
    prepare() {
      return {
        all: async () => [{
          total_trainings: REPORT_EXPORT_LIMIT + 1, total_participants: 0, total_enrollments: 0,
          total_capacity: 0, total_available_seats: 0, total_expected_attendance: 0, total_attended: 0,
          total_grade_sum: 0, total_grade_count: 0, total_certificates: 0,
          count_planificada: 0, count_programada: 0, count_en_curso: 0, count_finalizada: 0, count_cancelada: 0,
          id: null,
        }],
      };
    },
  };
  await assert.rejects(exportReportsCsv(fakeDb, {}, admin.user), { status: 422 });
});
