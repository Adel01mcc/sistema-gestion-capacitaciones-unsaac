import test from 'node:test';
import assert from 'node:assert/strict';
import { changeSite, workerBody, workerPath } from '../src/organization.ts';

test('AD-64 cambia de sede y limpia el área anterior', () => {
  assert.deepEqual(changeSite({ site_id: 1, area_id: 5 }, 2), { site_id: 2, area_id: 0 });
});

test('AD-64 conserva el área al mantener la sede', () => {
  assert.deepEqual(changeSite({ site_id: 1, area_id: 5 }, 1), { site_id: 1, area_id: 5 });
});

const place = { site_id: 1, area_id: 5 };
const areas = [{ id: 5, active: true, site_id: 1 }];
test('AD-64 sede obligatoria', () => {
  assert.throws(() => workerBody({ ...place, site_id: 0 }, areas), /sede/);
});
test('AD-64 área obligatoria', () => {
  assert.throws(() => workerBody({ ...place, area_id: 0 }, areas), /área/);
});
test('AD-64 área de otra sede', () => {
  assert.throws(() => workerBody({ ...place, site_id: 3 }, areas), /no está activa/);
});
test('AD-64 área inactiva', () => {
  assert.throws(() => workerBody(place, [{ ...areas[0], active: false }]), /no está activa/);
});
test('AD-64 identidad fraccionaria', () => {
  assert.throws(() => workerBody(place, areas, 1.5), /identidad/);
});
test('AD-64 alta incluye usuario', () => {
  assert.deepEqual(workerBody(place, areas, 4), { ...place, user_id: 4 });
});
test('AD-64 modificar excluye identidad y roles', () => {
  assert.deepEqual(workerBody({ ...place, user_id: 1, roles: [] }, areas), place);
});
test('AD-64 filtros paginados y búsqueda codificada', () => {
  assert.equal(workerPath(place, ' A & B ', 2), '/workers?page=2&pageSize=20&search=A+%26+B&site_id=1&area_id=5');
});
test('AD-64 omite filtros vacíos y área sin sede', () => {
  assert.equal(workerPath({site_id: 0, area_id: 5}, ' ', 1), '/workers?page=1&pageSize=20');
});
