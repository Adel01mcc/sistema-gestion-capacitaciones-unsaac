import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionInput } from '../server/validation/session-validation.js';
import { trainingInput } from './helpers.js';

test('HU28 unidad: horarios heredados y explícitos, calendario bisiesto y límites inclusivos', () => {
  const training = trainingInput({ start_date: '2028-02-28', end_date: '2028-03-01' });
  const inherited = parseSessionInput({ date: '2028-02-29', title: '  Sesión bisiesta  ' }, training);
  assert.deepEqual(inherited, { date: '2028-02-29', title: 'Sesión bisiesta', start_time: '09:00', end_time: '11:00' });
  for (const date of [training.start_date, training.end_date]) {
    assert.equal(parseSessionInput({ date, title: 'Límite', start_time: '09:00', end_time: '11:00' }, training).date, date);
  }
});

test('HU28 unidad: rechaza fecha imposible, horas parciales/invertidas y fuera del padre sin mutar entradas', () => {
  const training = trainingInput();
  const before = structuredClone(training);
  for (const overrides of [
    { date: '2027-02-29' }, { date: '2027-01-19' }, { date: '2027-01-21' },
    { start_time: '09:00' }, { end_time: '10:00' },
    { start_time: '11:00', end_time: '11:00' },
    { start_time: '10:00', end_time: '09:00' },
    { start_time: '08:59', end_time: '10:00' },
    { start_time: '09:00', end_time: '11:01' },
    { start_time: '09:60', end_time: '10:00' }, { title: ' ' }, { instructor_id: 3 },
  ]) {
    const input = { date: training.start_date, title: 'Prueba', ...overrides };
    const copy = structuredClone(input);
    assert.throws(() => parseSessionInput(input, training), error => error.status === 422);
    assert.deepEqual(input, copy);
  }
  assert.deepEqual(training, before);
});
