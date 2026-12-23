import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMarks } from '../src/participation.ts';

const first = { id: 11, session_id: 3, enrollment_id: 1, status: 'presente' };
const second = { id: 12, session_id: 3, enrollment_id: 2, status: 'ausente' };

test('AD-72 rechaza marcas de personas distintas con el mismo ID de marca', () => {
  assert.throws(() => checkMarks(3, [first, { ...second, id: first.id }]), /Respuesta de asistencia/);
});

test('AD-72 rechaza confirmaciones en otro orden', () => {
  assert.throws(() => checkMarks(3, [second, first], [], [first, second]), /no confirmó/);
});

test('AD-72 admite una corrección y un alta en el mismo lote', () => {
  const previous = [{ ...first, status: 'ausente' }];
  const received = [first, second];
  assert.deepEqual(checkMarks(3, received, previous, [first, second]), received);
});
