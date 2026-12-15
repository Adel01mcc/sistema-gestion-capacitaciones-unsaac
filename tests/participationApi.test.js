import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, errorMessage, request } from '../src/api.ts';
import { checkMarks } from '../src/participation.ts';
import { enroll, saveMarks, saveWorker } from '../src/participationApi.ts';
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
