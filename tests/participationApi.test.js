import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, errorMessage, request } from '../src/api.ts';
import { checkMarks } from '../src/participation.ts';
import { enroll, saveMarks, saveWorker, ownEnrollments, trainingDetail, changeEnrollment } from '../src/participationApi.ts';
import { ownPath } from '../src/trainingViews.ts';

function reply(t, payload, status = 200) {
  return t.mock.method(globalThis, 'fetch', async () => Response.json(payload, { status }));
}

const training = { id: 10, available_seats: 1 };
const mark = { id: 8, session_id: 2, enrollment_id: 3, status: 'presente' };
const change = { enrollment_id: 3, status: 'tardanza' };
test('AD-64 servidor no confirma sede solicitada', async t => {
  reply(t, { data: { id: 4, site_id: 3, area_id: 5 } });
  await assert.rejects(saveWorker({ site_id: 1, area_id: 5 }, 4), /no confirmó/);
});
test('AD-66 ruta y método para la capacitación seleccionada', async t => {
  const fetch = reply(t, { data: { id: 1, training_id: 10, participant_id: 4, status: 'inscrito' } }, 201);
  await enroll(training, [], 4);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.deepEqual([url, options.method, JSON.parse(options.body)], ['/api/trainings/10/enrollments', 'POST', { participant_id: 4 }]);
});
test('AD-66 conflicto HTTP no genera confirmación', async t => {
  reply(t, { error: { message: 'Cupo agotado' } }, 409);
  await assert.rejects(enroll(training, [], 4), { status: 409, message: 'Cupo agotado' });
});
test('AD-66 respuesta de otra persona', async t => {
  reply(t, { data: { id: 1, training_id: 10, participant_id: 7, status: 'inscrito' } });
  await assert.rejects(enroll(training, [], 4), /no confirmó/);
});
test('AD-70 acceso denegado no se convierte en lista vacía', async t => {
  reply(t, { error: { message: 'Sin permiso' } }, 403);
  await assert.rejects(request(ownPath(1)), { status: 403, message: 'Sin permiso' });
});
test('AD-72 conserva el identificador al corregir', () => {
  assert.equal(checkMarks(2, [{ ...mark, ...change }], [mark], [change])[0].id, 8);
});
test('AD-72 identificador sustituido en corrección', () => {
  assert.throws(() => checkMarks(2, [{ ...mark, ...change, id: 9 }], [mark], [change]), /no confirmó/);
});
test('AD-72 respuesta de otra sesión', () => {
  assert.throws(() => checkMarks(7, [mark]), /inválida/);
});
test('AD-72 respuesta parcial', () => {
  assert.throws(() => checkMarks(2, [], [mark], [change]), /no confirmó/);
});
test('AD-72 JSON solo contiene marcas modificadas', async t => {
  const fetch = reply(t, { data: [{ ...mark, ...change }] });
  await saveMarks(2, [mark], [{ id: 3 }, { id: 4 }], { 3: 'tardanza' });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.deepEqual([url, options.method, JSON.parse(options.body)], ['/api/sessions/2/attendance', 'PUT', { records: [change] }]);
});
test('AD-72 presenta el error de la fila indicada', () => {
  assert.equal(errorMessage(new ApiError(422, 'Inválido', { 'records.0.status': 'Revisar' })), 'Inválido records.0.status: Revisar');
});
test('AD-72 rechazo del servidor al guardar', async t => {
  reply(t, { error: { message: 'Sesión cerrada' } }, 409);
  await assert.rejects(saveMarks(2, [mark], [{ id: 3 }], { 3: 'tardanza' }), { status: 409 });
});


test('AD-72 confirma cambios en una nómina completa sin exigir IDs internos de asistencia', async t => {
  const rows = [{ enrollment_id: 1, status: 'ausente' }, change];
  reply(t, { data: rows });
  assert.deepEqual(await saveMarks(2, [], [{ id: 3 }], { 3: 'tardanza' }), [change]);
});

test('AD-72 rechaza una confirmación incompleta o distinta del cambio', async t => {
  reply(t, { data: [{ enrollment_id: 3, status: 'ausente' }] });
  await assert.rejects(saveMarks(2, [], [{ id: 3 }], { 3: 'tardanza' }), /no confirmó/);
});

test('AD-66 inscripción cancelada no bloquea la reactivación por POST', async t => {
  const previous = { id: 8, training_id: 10, participant_id: 4, status: 'cancelado' };
  const fetch = reply(t, { data: { ...previous, status: 'inscrito' } }, 201);
  await enroll(training, [previous], 4);
  assert.equal(fetch.mock.callCount(), 1);
});


test('AD-66/72 no mezcla una sesión o inscripción de otra capacitación', async t => {
  reply(t, { data: { id: 10, sessions: [{ training_id: 11 }], enrollments: [] } });
  await assert.rejects(trainingDetail(10), /no corresponden/);
});

test('AD-66 una respuesta de cambio para otra identidad no confirma la operación', async t => {
  const row = { id: 11, training_id: 10, participant_id: 4, status: 'inscrito' };
  reply(t, { data: { ...row, participant_id: 5, status: 'cancelado' } });
  await assert.rejects(changeEnrollment(row), /no confirmó/);
});

test('AD-70 filtra identidad aun con permisos globales y conserva la paginación del servidor', async t => {
  const meta = { page: 2, pageSize: 10, total: 11, totalPages: 2 };
  const own = { id: 6, participant_id: 4, training_id: 10, status: 'inscrito' };
  t.mock.method(globalThis, 'fetch', async url => {
    assert.ok(!url.includes('participant_id'));
    if (url === '/api/trainings?page=2') return Response.json({ data: [training], meta });
    assert.equal(url, '/api/trainings/10');
    return Response.json({ data: { ...training, sessions: [], enrollments: [own, { ...own, id: 7, participant_id: 5 }] } });
  });
  const result = await ownEnrollments('/trainings?page=2', 4, new AbortController().signal);
  assert.deepEqual(result, { meta, data: [{ ...own, training }] });
});

test('AD-70 página vacía sin consultas de detalle', async t => {
  const fetch = reply(t, { data: [], meta: { page: 1, total: 0, totalPages: 0 } });
  assert.deepEqual((await ownEnrollments('/trainings', 4, new AbortController().signal)).data, []);
  assert.equal(fetch.mock.callCount(), 1);
});
