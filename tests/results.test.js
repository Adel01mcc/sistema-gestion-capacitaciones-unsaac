import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluation, documentBody, scheduled, access, confirmed } from '../src/results.ts';

test('AD-9 exige nota sin imponer escala y conserva cero', () => {
  assert.throws(() => evaluation('  ', ''));
  assert.deepEqual(evaluation(' 0 ', ' bien '), { grade: '0', observation: 'bien' });
});
test('AD-10 exige tipo conocido', () => {
  for (const type of ['', 'otro']) assert.throws(() => documentBody(type));
  assert.equal(documentBody('constancia').type, 'constancia');
});
test('AD-9 y AD-10 separan permisos y asignación', () => {
  assert.equal(access(['teaching.manage'], false).grade, false);
  assert.equal(access(['teaching.manage'], true).grade, true);
  assert.equal(access(['learning.view'], true).issue, false);
  assert.equal(access(['certificates.manage'], false).issue, true);
});
test('AD-12 y AD-18 rechazan datos ajenos y certificados inválidos', () => {
  const data = { enrollment_id: 1, evaluation: null, attendance: 0, certificate: null };
  assert.equal(confirmed(1, data).attendance, 0);
  assert.throws(() => confirmed(2, data));
  assert.throws(() => confirmed(1, {...data, certificate: {id:-1}}));
});
test('AD-46 excluye canceladas y planificadas', () => {
  const rows = ['cancelada','programada','planificada'].map(status => ({status}));
  assert.deepEqual(scheduled(rows), [rows[1]]);
  assert.deepEqual(scheduled([]), []);
});

test('AD-12 un resultado vacío no equivale a una nota registrada', () => {
  const data = { enrollment_id: 4, attendance: null, certificate: null };
  for (const grade of [' ', null, 0]) {
    assert.throws(() => confirmed(4, { ...data, evaluation: { grade, observation: '' } }));
  }
  assert.throws(() => confirmed(0, { ...data, enrollment_id: 0, evaluation: null }));
});
