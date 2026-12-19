import test from 'node:test';
import assert from 'node:assert/strict';
import { initialTrainingValues, validateTrainingForm } from '../src/trainingForm.ts';

for (const title of ['   ', ' ab ', 'abc', 'a'.repeat(160), 'a'.repeat(161)]) {
  test('HU-03/04 título tras recortar, longitud ' + title.trim().length, () => {
    const form = { ...initialTrainingValues(null), title };
    const length = title.trim().length;
    assert.deepEqual(validateTrainingForm(form), length >= 3 && length <= 160
      ? {} : { title: 'Ingrese un título de 3 a 160 caracteres.' });
  });
}
