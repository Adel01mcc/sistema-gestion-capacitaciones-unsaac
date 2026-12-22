import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const password = 'Pruebas-ficticias-2026!';
async function login(page: Page, email = 'coordinacion@demo.test') {
  await page.goto('/');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
}
async function apiGet(page: Page, path: string) {
  return page.evaluate(async value => {
    const response = await fetch(`/api${value}`);
    return { status: response.status, body: await response.json() };
  }, path);
}
async function prepareTraining(page: Page, code: string) {
  const result = await page.evaluate(async value => {
    const session = await fetch('/api/auth/me').then(response => response.json());
    const response = await fetch('/api/trainings', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.data.csrfToken },
      body: JSON.stringify({ code: value, title: `Capacitación ficticia ${value}`, description: 'Fixture de interfaz', start_date: '2027-03-12', end_date: '2027-03-12', start_time: '09:00', end_time: '11:00', modality: 'presencial', location: 'Sala ficticia', capacity: 5, status: 'planificada', instructor_id: null }) });
    return { status: response.status, body: await response.json() };
  }, code);
  expect(result.status).toBe(201);
  return result.body.data.id as number;
}
async function screenshot(page: Page, name: string) {
  const directory = resolve('docs/evidencias/cierre-sprint2/imagenes');
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: resolve(directory, name), fullPage: true, animations: 'disabled' });
}
async function fillPerson(page: Page, firstName: string, email: string, kind: 'instructor' | 'participante') {
  const requiredMark = kind === 'participante' ? ' *' : '';
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombres' + requiredMark, { exact: true }).fill(firstName);
  await dialog.getByLabel('Apellidos' + requiredMark, { exact: true }).fill('Sprint');
  await dialog.getByLabel('Correo electrónico' + requiredMark, { exact: true }).fill(email);
  await dialog.getByLabel('Contraseña' + requiredMark, { exact: true }).fill(password);
  return dialog;
}
async function linkTraining(page: Page, code: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Asociar capacitación', exact: true }).click();
  await dialog.getByLabel('Buscar capacitación para asociar', { exact: true }).fill(code);
  const picker = dialog.getByRole('region', { name: 'Asociar capacitación', exact: true });
  await picker.getByRole('button', { name: 'Buscar', exact: true }).click();
  const select = picker.getByRole('row').filter({ has: page.getByText(code, { exact: true }) }).getByRole('button', { name: 'Asociar', exact: true });
  await select.click();
  await expect(select).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Confirmar vínculo', exact: true }).click();
  const success = dialog.getByRole('status').filter({ hasText: /^Capacitación asociada\.$/ });
  await expect(success).toBeVisible();
  await expect(success).toHaveText('Capacitación asociada.');
  await expect(dialog.getByRole('row').filter({ hasText: code })).toHaveCount(1);
}

test('Sprint2 HU17: coordinador registra, consulta perfil, modifica y desactiva un instructor sin cambiar su rol', async ({ page }) => {
  const email = 'instructora.cierre.ui@demo.test';
  await login(page);
  await page.getByRole('button', { name: 'Instructores', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar instructor', exact: true }).click();
  let dialog = await fillPerson(page, 'Instructora', email, 'instructor');
  await dialog.getByLabel('Especialidad', { exact: true }).fill('Productos ficticios');
  await dialog.getByRole('button', { name: 'Guardar instructor', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'El instructor se registró correctamente.' })).toBeVisible();
  await page.getByLabel('Buscar instructores por nombre o correo', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Instructora Sprint' });
  await row.getByRole('button', { name: 'Editar', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Correo electrónico', { exact: true })).toHaveValue(email);
  await dialog.getByLabel('Especialidad', { exact: true }).fill('Especialidad actualizada');
  await dialog.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('false');
  await dialog.getByRole('button', { name: 'Guardar instructor', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toContainText('Especialidad actualizada');
  await expect(row).toContainText('Inactivo');
  const list = await apiGet(page, `/instructors?search=${email}`);
  expect(list.status).toBe(200);
  const profile = await apiGet(page, `/instructors/${list.body.data[0].id}`);
  expect(profile.body.data).toMatchObject({ email, active: false, specialty: 'Especialidad actualizada', roles: ['instructor'] });
  expect(profile.body.data.password_hash).toBeUndefined();
  await screenshot(page, 'instructores-escritorio.png');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await screenshot(page, 'instructores-movil.png');
});

test('Sprint2 HU17: error temporal y correo duplicado conservan el borrador y permiten un registro real al corregir', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Instructores', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar instructor', exact: true }).click();
  const dialog = await fillPerson(page, 'Reintento', 'instructor@demo.test', 'instructor');
  await dialog.getByLabel('Especialidad', { exact: true }).fill('Capacitación ficticia');
  let failures = 0;
  await page.route('**/api/instructors', async route => {
    if (route.request().method() === 'POST' && failures++ === 0) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Servicio temporalmente ocupado.' } }) });
    else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Guardar instructor', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Servicio temporalmente ocupado.');
  await expect(dialog.getByLabel('Nombres', { exact: true })).toHaveValue('Reintento');
  await dialog.getByRole('button', { name: 'Guardar instructor', exact: true }).click();
  const email = dialog.getByLabel('Correo electrónico', { exact: true });
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAccessibleDescription('Use otro correo.');
  await expect(email).toBeFocused();
  await expect(dialog.getByLabel('Especialidad', { exact: true })).toHaveValue('Capacitación ficticia');
  await email.fill('reintento.cierre.ui@demo.test');
  await dialog.getByRole('button', { name: 'Guardar instructor', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await apiGet(page, '/instructors?search=reintento.cierre.ui%40demo.test')).body.meta.total).toBe(1);
});

test('Sprint2 HU06: coordinador registra y actualiza participante desde su directorio con rol fijo', async ({ page }) => {
  const email = 'participante.cierre.ui@demo.test';
  await login(page);
  await page.getByRole('button', { name: 'Participantes', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar participante', exact: true }).click();
  let dialog = await fillPerson(page, 'Participante', email, 'participante');
  await dialog.getByLabel('Área', { exact: true }).fill('Área ficticia');
  await dialog.getByRole('button', { name: 'Registrar participante', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Buscar participantes por nombre o correo', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Participante Sprint' });
  await row.getByRole('button', { name: 'Editar participante Participante Sprint', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Correo electrónico *', { exact: true })).toHaveValue(email);
  await dialog.getByLabel('Área', { exact: true }).fill('Área actualizada');
  await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(row).toContainText('Área actualizada');
  const list = await apiGet(page, `/participants?search=${email}`);
  const profile = await apiGet(page, `/participants/${list.body.data[0].id}`);
  expect(profile.body.data).toMatchObject({ email, department: 'Área actualizada', roles: ['participante'] });
  await screenshot(page, 'participantes-escritorio.png');
});

test('Sprint2 HU20: marca persistida, duplicado normalizado, vínculo opcional e historial tras desactivación', async ({ page }) => {
  await login(page);
  const trainingId = await prepareTraining(page, 'CATALOGO-MARCA-UI');
  await page.getByRole('button', { name: 'Marcas proveedoras', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva marca', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Marca Cierre UI');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Nueva marca', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill('  MARCA   cierre UI ');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveAccessibleDescription('Use otro nombre.');
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Marca Cierre UI' });
  await row.getByRole('button', { name: 'Capacitaciones relacionadas', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Aún no hay capacitaciones relacionadas', { exact: true })).toBeVisible();
  await linkTraining(page, 'CATALOGO-MARCA-UI');
  await screenshot(page, 'marca-vinculo-real.png');
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await row.getByRole('button', { name: 'Editar marca Marca Cierre UI', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Marca Cierre UI actualizada');
  await dialog.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('false');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  const updated = page.getByRole('row').filter({ hasText: 'Marca Cierre UI actualizada' });
  await expect(updated).toContainText('Inactiva');
  await updated.getByRole('button', { name: 'Capacitaciones relacionadas', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('row').filter({ hasText: 'CATALOGO-MARCA-UI' })).toHaveCount(1);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Asociar capacitación', exact: true })).toHaveCount(0);
  const brands = await apiGet(page, '/brands?search=Marca%20Cierre%20UI');
  expect(brands.body.meta.total).toBe(1);
  expect(brands.body.data[0].active).toBe(false);
  const related = await apiGet(page, `/brands/${brands.body.data[0].id}/trainings`);
  expect(related.body.data.map((training: { id: number }) => training.id)).toContain(trainingId);
});

test('Sprint2 HU21: rechaza período invertido y registra campaña de un día con capacitación relacionada', async ({ page }) => {
  await login(page);
  const trainingId = await prepareTraining(page, 'CATALOGO-CAMPANA-UI');
  await page.getByRole('button', { name: 'Campañas comerciales', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva campaña', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Campaña Cierre UI');
  await dialog.getByLabel('Fecha de inicio', { exact: true }).fill('2027-03-12');
  await dialog.getByLabel('Fecha de fin', { exact: true }).fill('2027-03-11');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.getByLabel('Fecha de fin', { exact: true })).toHaveAccessibleDescription('La fecha final debe ser igual o posterior al inicio.');
  await dialog.getByLabel('Fecha de fin', { exact: true }).fill('2027-03-12');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole('row').filter({ hasText: 'Campaña Cierre UI' });
  await row.getByRole('button', { name: 'Capacitaciones relacionadas', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('Aún no hay capacitaciones relacionadas', { exact: true })).toBeVisible();
  await linkTraining(page, 'CATALOGO-CAMPANA-UI');
  const campaigns = await apiGet(page, '/campaigns?search=Campaña%20Cierre%20UI');
  expect(campaigns.body.data[0]).toMatchObject({ start_date: '2027-03-12', end_date: '2027-03-12' });
  const related = await apiGet(page, `/campaigns/${campaigns.body.data[0].id}/trainings`);
  expect(related.body.data.map((training: { id: number }) => training.id)).toContain(trainingId);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await screenshot(page, 'campana-vinculo-movil.png');
});

test('Sprint2: participante conserva acceso acotado y no ve acciones de gestión de catálogos o personas', async ({ page }) => {
  await login(page, 'participante@demo.test');
  for (const label of ['Instructores', 'Participantes', 'Marcas proveedoras', 'Campañas comerciales']) await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  expect((await apiGet(page, '/instructors')).status).toBe(403);
  expect((await apiGet(page, '/brands')).status).toBe(403);
});
