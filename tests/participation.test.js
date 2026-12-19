import test from 'node:test';
import assert from 'node:assert/strict';
import { enrollmentBody, attendanceBody } from '../src/participation.ts';

test('AD-6 envía solo la identidad', () => {
  assert.deepEqual(enrollmentBody(4, [], 1), { participant_id: 4 });
});
test('AD-66 participante no seleccionado', () => {
  assert.throws(() => enrollmentBody(0, [], 1), /Selecciona/);
});
test('AD-66 identificadores inválidos', () => {
  for (const id of [-1, NaN, 1.2, '4']) assert.throws(() => enrollmentBody(id, [], 1), /Selecciona/);
});
test('AD-66 duplicado', () => {
  assert.throws(() => enrollmentBody(4, [4], 1), /inscrita/);
});
test('AD-66 cupo agotado', () => {
  assert.throws(() => enrollmentBody(4, [], 0), /cupos/);
});
const first = { enrollment_id: 21, status: 'presente' };
test('AD-8 conserva orden y omite autor del cliente', () => {
  const second = { enrollment_id: 22, status: 'ausente' };
  assert.deepEqual(attendanceBody([{ ...first, recorded_by: 45 }, second], [22,21]), { records: [first, second] });
});
test('AD-72 acepta tardanza', () => {
  assert.equal(attendanceBody([{ ...first, status: 'tardanza' }], [21]).records[0].status, 'tardanza');
});
test('AD-72 lote vacío', () => {
  assert.throws(() => attendanceBody([], []), /Agrega/);
});
test('AD-72 inscripción repetida', () => {
  assert.throws(() => attendanceBody([first, first], [21]), /repetida/);
});
test('AD-72 inscripción ajena', () => {
  assert.throws(() => attendanceBody([first], [22]), /inválida/);
});
test('AD-72 estado desconocido invalida lote', () => {
  assert.throws(() => attendanceBody([first, { enrollment_id: 22, status: 'otro' }], [21,22]), /Selecciona/);
});
test('AD-8 limita el JSON ASCII a 64 KiB', () => {
  const ids = Array.from({ length: 2000 }, (_, i) => i + 1);
  assert.throws(() => attendanceBody(ids.map(enrollment_id => ({ ...first, enrollment_id })), ids), /Divide/);
});

test('AD-72 acepta exactamente 64 KiB de JSON ASCII', () => {
  const ids = Array.from({ length: 1550 }, (_, i) => i + 1);
  const rows = ids.map(enrollment_id => ({ enrollment_id, status: enrollment_id <= 20 ? 'ausente' : 'presente' }));
  assert.equal(Buffer.byteLength(JSON.stringify(attendanceBody(rows, ids))), 65536);
});
