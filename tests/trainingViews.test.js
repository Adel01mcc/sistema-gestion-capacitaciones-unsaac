import test from 'node:test';
import assert from 'node:assert/strict';
import { trainingRow, trainingsPath, listState, enrollmentRows, ownPath, formatDate } from '../src/trainingViews.ts';

const training = {
  id: 12, title: 'Curso de prueba', status: 'en_curso', instructor_name: null,
  start_date: '2027-01-21', end_date: '2027-01-22', start_time: '08:10', end_time: '11:45',
};
const own = { id: 3, training_id: 12, status: 'inscrito', training };

test('AD-68 transforma instructor sin asignar', () => {
  assert.equal(trainingRow(training).instructor, 'Sin asignar');
});
test('AD-68 presenta rango de fechas sin desplazamiento de día', () => {
  assert.match(trainingRow(training).dates, /^21.*2027 – 22.*2027$/);
});
test('AD-68 un solo día evita repetir fecha', () => {
  assert.equal(trainingRow({ ...training, end_date: training.start_date }).dates, formatDate(training.start_date));
});
test('AD-68 conserva minutos en el horario', () => {
  assert.equal(trainingRow(training).hours, '08:10 – 11:45');
});
test('AD-68 estado legible', () => {
  assert.equal(trainingRow(training).state, 'En curso');
});
test('AD-68 paginación sin suplantar instructor', () => {
  assert.equal(trainingsPath(3, 'A+B', 'programada', '', ''), '/trainings?page=3&pageSize=10&search=A%2BB&status=programada&from=&to=');
});
test('AD-68 respuesta sin asignaciones', () => {
  assert.equal(listState(false, '', 0), 'empty');
});
test('AD-68 el error prevalece sobre datos antiguos', () => {
  assert.equal(listState(false, 'Error', 3), 'error');
});
test('AD-68 carga sin destello de vacío', () => {
  assert.equal(listState(true, '', 0), 'loading');
});
test('AD-70 transforma la inscripción propia y habilita detalle', () => {
  const [row] = enrollmentRows([own]);
  assert.deepEqual([row.id, row.training.title, row.canOpen], [3, 'Curso de prueba', true]);
});
test('AD-70 distingue inscripción vigente de curso cancelado', () => {
  const [row] = enrollmentRows([{ ...own, training: { ...training, status: 'cancelada' } }]);
  assert.deepEqual([row.label, row.training.state], ['Inscrito', 'Cancelada']);
});
test('AD-70 conserva cancelada sin acceso a detalle', () => {
  const [row] = enrollmentRows([{ ...own, status: 'cancelado' }]);
  assert.deepEqual([row.label, row.canOpen], ['Inscripción cancelada', false]);
});
test('AD-70 rechaza detalle incoherente', () => {
  assert.equal(enrollmentRows([{ ...own, training_id: 11 }])[0].canOpen, false);
});
test('AD-70 lista vacía', () => {
  assert.deepEqual(enrollmentRows([]), []);
});
test('AD-70 página propia sin participant_id', () => {
  assert.equal(ownPath(2), '/enrollments?page=2&pageSize=20');
});
