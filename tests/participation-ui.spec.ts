import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const password = 'Pruebas-ficticias-2026!';
async function login(page: Page, email = 'admin@demo.test') {
  await page.goto('/');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
}
async function openTraining(page: Page, code: string) {
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByLabel('Buscar capacitaciones por título o código').fill(code);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('row').filter({ hasText: code }).getByRole('button', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Inscripciones', exact: true })).toBeVisible();
}

test('inscribe, controla cupo, registra sesión y asistencia persistente; instructor y participante consultan su alcance', async ({ page, browser }) => {
  await login(page);
  const session = await (await page.request.get('/api/auth/me')).json();
  const headers = { 'X-CSRF-Token': session.data.csrfToken };
  const instructors = await (await page.request.get('/api/instructors?search=Demostración')).json();
  const instructor = instructors.data.find((row: { first_name: string }) => row.first_name === 'Instructor');
  expect(instructor).toBeTruthy();
  const creation = await page.request.post('/api/trainings', { headers, data: {
    code: 'SPR2-PARTICIPACION', title: 'Integración de participación', description: 'Datos ficticios',
    start_date: '2027-04-01', end_date: '2027-04-01', start_time: '09:00', end_time: '11:00',
    modality: 'presencial', location: 'Sala ficticia', capacity: 1, status: 'programada', instructor_id: instructor.id,
  } });
  expect(creation.status()).toBe(201);
  await openTraining(page, 'SPR2-PARTICIPACION');
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Buscar participante', { exact: true }).fill('Participante Demostración');
  await dialog.getByRole('button', { name: 'Buscar participante', exact: true }).click();
  await dialog.getByLabel('Participante para inscribir', { exact: true }).selectOption({ label: 'Participante Demostración' });
  await dialog.getByRole('button', { name: 'Inscribir participante', exact: true }).click();
  await expect(dialog.getByText('Inscripción registrada.', { exact: true })).toBeVisible();
  await expect(dialog.getByText('1 inscritos · 0 cupos disponibles de 1', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Inscribir participante', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancelar inscripción', exact: true }).click();
  await expect(dialog.getByText('0 inscritos · 1 cupos disponibles de 1', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Reactivar inscripción', exact: true }).click();
  await expect(dialog.getByText('1 inscritos · 0 cupos disponibles de 1', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Nueva sesión', exact: true }).click();
  await dialog.getByLabel('Título de la sesión', { exact: true }).fill('Sesión práctica');
  await dialog.getByRole('button', { name: 'Registrar sesión', exact: true }).click();
  await expect(dialog.getByText('Sesión registrada.', { exact: true })).toBeVisible();
  await dialog.getByLabel('Sesión para consultar asistencia').selectOption({ index: 1 });
  await dialog.getByLabel('Asistencia de Participante Demostración').selectOption('presente');
  await dialog.getByRole('button', { name: 'Guardar asistencia', exact: true }).click();
  await expect(dialog.getByText('Asistencia guardada.', { exact: true })).toBeVisible();
  mkdirSync(resolve('docs/evidencias/cierre-sprint2'), { recursive: true });
  await dialog.screenshot({ path: resolve('docs/evidencias/cierre-sprint2/participacion-escritorio.png') });
  await dialog.getByRole('button', { name: 'Cerrar detalle', exact: true }).click();
  await page.reload();
  await openTraining(page, 'SPR2-PARTICIPACION');
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Sesión para consultar asistencia').selectOption({ index: 1 });
  await expect(dialog.getByLabel('Asistencia de Participante Demostración')).toHaveValue('presente');

  for (const role of ['instructor', 'participante']) {
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:3101', viewport: { width: 390, height: 844 } });
    const member = await context.newPage();
    await login(member, `${role}@demo.test`);
    await member.getByRole('button', { name: 'Abrir menú', exact: true }).click();
    await openTraining(member, 'SPR2-PARTICIPACION');
    const detail = member.getByRole('dialog');
    await expect(detail.getByRole('button', { name: 'Inscribir participante', exact: true })).toHaveCount(0);
    await detail.getByLabel('Sesión para consultar asistencia').selectOption({ index: 1 });
    if (role === 'instructor') {
      await detail.getByLabel('Asistencia de Participante Demostración').selectOption('tardanza');
      await detail.getByRole('button', { name: 'Guardar asistencia', exact: true }).click();
      await expect(detail.getByText('Asistencia guardada.', { exact: true })).toBeVisible();
    } else {
      await expect(detail.getByRole('cell', { name: 'Tardanza', exact: true })).toBeVisible();
      await expect(detail.getByRole('button', { name: 'Guardar asistencia', exact: true })).toHaveCount(0);
      expect(await detail.locator('.modal-body').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await detail.locator('.modal-body').evaluate(element => { element.scrollTop = 0; });
      await detail.screenshot({ path: resolve('docs/evidencias/cierre-sprint2/participacion-movil-contexto.png') });
      await detail.getByRole('cell', { name: 'Tardanza', exact: true }).scrollIntoViewIfNeeded();
      await detail.screenshot({ path: resolve('docs/evidencias/cierre-sprint2/participacion-movil.png') });
    }
    expect(await member.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  }
});
