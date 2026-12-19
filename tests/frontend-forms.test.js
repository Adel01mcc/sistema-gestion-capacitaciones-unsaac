import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyInstructorForm, validateInstructorForm, buildInstructorPayload } from '../src/instructorForm.ts';
import { initialTrainingStatuses, trainingEditStatuses, initialTrainingValues, validateTrainingForm, toTrainingPayload } from '../src/trainingForm.ts';
import { prepareCatalogEntry, prepareCampaign } from '../src/catalogForms.ts';
import { validCalendarDate } from '../src/formDates.ts';
import { prepareSession } from '../src/sessionForm.ts';

test('instructorForm: el alta exige identidad, especialidad y contraseña; la edición permite omitir contraseña', () => {
  const empty = emptyInstructorForm();
  assert.equal(empty.active, true);
  assert.deepEqual(Object.keys(validateInstructorForm(empty)), ['first_name', 'last_name', 'email', 'password', 'specialty']);
  const profile = { ...empty, first_name: 'Nombre', last_name: 'Ficticio', email: 'persona@demo.test', specialty: 'Catálogos' };
  assert.ok(validateInstructorForm(profile).password);
  assert.deepEqual(validateInstructorForm(profile, true), {});
  assert.ok(validateInstructorForm({ ...profile, email: 'correo inválido' }, true).email);
});

test('instructorForm: el payload conserva el estado, trata campos opcionales y excluye datos ajenos al contrato', () => {
  const form = {
    ...emptyInstructorForm(), first_name: ' Nombre ', last_name: ' Ficticio ', email: ' persona@demo.test ',
    document: ' ', department: ' Formación ', specialty: ' Catálogos ', active: false, roles: ['administrador'],
  };
  const payload = buildInstructorPayload(form);
  assert.deepEqual(payload, {
    first_name: 'Nombre', last_name: 'Ficticio', email: 'persona@demo.test', document: null,
    department: 'Formación', specialty: 'Catálogos', active: false,
  });
  const password = ' Clave ficticia con espacios ';
  assert.deepEqual(buildInstructorPayload({ ...form, document: ' DEMO-1 ', password }), { ...payload, document: 'DEMO-1', password });
});

test('trainingForm: el payload convierte los valores del formulario y conserva el estado seleccionado', () => {
  const form = initialTrainingValues(null);
  assert.equal(form.status, 'planificada');
  assert.equal(toTrainingPayload(form).instructor_id, null);
  const training = { ...form, capacity: 28, instructor_id: 12, status: 'programada' };
  const edit = initialTrainingValues(training);
  assert.equal(edit.capacity, '28');
  assert.equal(edit.instructor_id, '12');
  assert.deepEqual(toTrainingPayload(edit), training);
});

test('trainingForm: la capacidad respeta enteros, límites del contrato e inscripciones activas', () => {
  const form = { ...initialTrainingValues(null), title: 'Capacitacion ficticia' };
  for (const capacity of ['', '0', '-1', '1.5', '10001', 'abc']) {
    assert.ok(validateTrainingForm({ ...form, capacity }).capacity, capacity);
  }
  assert.ok(validateTrainingForm({ ...form, capacity: '7' }, 8).capacity);
  for (const [capacity, enrolled] of [['1', 0], ['8', 8], ['10000', 20]]) {
    assert.deepEqual(validateTrainingForm({ ...form, capacity }, enrolled), {});
  }
});

test('trainingForm: rechaza intervalos invertidos y conserva las transiciones editables', () => {
  const form = {
  ...initialTrainingValues(null),
  title: 'Capacitacion ficticia',
  start_date: '2027-01-21',
  end_date: '2027-01-20',
  start_time: '10:00',
  end_time: '10:00',
  };
  assert.deepEqual(Object.keys(validateTrainingForm(form)), ['end_date', 'end_time']);
  assert.deepEqual(initialTrainingStatuses, ['planificada', 'programada']);
  assert.deepEqual(trainingEditStatuses, {
    planificada: ['planificada', 'programada', 'cancelada'],
    programada: ['programada', 'planificada', 'en_curso', 'cancelada'],
    en_curso: ['en_curso', 'finalizada', 'cancelada'],
    finalizada: [], cancelada: [],
  });
});

test('catalogForms: normaliza el nombre sin perder acentos y verifica los límites', () => {
  assert.deepEqual(prepareCatalogEntry('  Cafe\u0301   Ficticio  '), { name: 'Café Ficticio' });
  assert.equal(prepareCatalogEntry('x'.repeat(160)).name.length, 160);
  for (const input of ['   ', 'x'.repeat(161)]) assert.throws(() => prepareCatalogEntry(input), /nombre/);
});

test('catalogForms: una campaña de un día es válida y se rechazan fechas imposibles o invertidas', () => {
  const date = '2028-02-29';
  assert.deepEqual(prepareCampaign(' Campaña ', date, date), { name: 'Campaña', start_date: date, end_date: date });
  assert.throws(() => prepareCampaign('Campaña', '2027-02-29', date), /fechas/);
  assert.throws(() => prepareCampaign('Campaña', date, '2028-02-28'), /igual o posterior/);
});

test('formDates: acepta fechas ISO reales y distingue bisiestos, siglos y formatos inválidos', () => {
  for (const date of ['2027-01-01', '2028-02-29', '2000-02-29', '2027-12-31']) assert.equal(validCalendarDate(date), true, date);
  for (const date of ['', '2027-1-01', '2027-02-29', '1900-02-29', '2028-02-30', '2027-13-01', '2027-01-01T00:00:00Z']) {
    assert.equal(validCalendarDate(date), false, date);
  }
});

const trainingWindow = { start_date: '2028-02-28', end_date: '2028-03-01', start_time: '09:00', end_time: '11:00' };
const sessionDraft = { title: ' Sesión ficticia ', date: '2028-02-29', start_time: '09:00', end_time: '11:00' };

test('sessionForm: conserva el intervalo inclusivo de la capacitación y no muta el borrador', () => {
  for (const date of [trainingWindow.start_date, sessionDraft.date, trainingWindow.end_date]) {
    const draft = Object.freeze({ ...sessionDraft, date });
    assert.deepEqual(prepareSession(draft, trainingWindow), { ...draft, title: 'Sesión ficticia' });
  }
});

test('sessionForm: rechaza títulos, fechas y horarios fuera del contrato', () => {
  for (const title of [' ', 'x'.repeat(161)]) assert.throws(() => prepareSession({ ...sessionDraft, title }, trainingWindow), /título/);
  for (const date of ['2028-02-27', '2028-02-30', '2028-03-02']) {
    assert.throws(() => prepareSession({ ...sessionDraft, date }, trainingWindow), /período/);
  }
  for (const [start_time, end_time] of [['08:59', '11:00'], ['09:00', '11:01'], ['10:00', '10:00'], ['11:00', '09:00'], ['', '11:00'], ['09:60', '11:00']]) {
    assert.throws(() => prepareSession({ ...sessionDraft, start_time, end_time }, trainingWindow), /horario/);
  }
});
