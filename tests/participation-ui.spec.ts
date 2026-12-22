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


// AD-66/68/70/72. Cada caso prepara su propio curso por HTTP sin interceptar la red.
async function prepareMenu(page: Page, code: string, enrolled: boolean) {
  await login(page, 'coordinacion@demo.test');
  const api = page.request;
  const headers = { 'X-CSRF-Token': (await (await api.get('/api/auth/me')).json()).data.csrfToken };
  const person = async (kind: string, name: string) => {
    const response = await api.get('/api/' + kind + '?search=Demostración');
    expect(response.status()).toBe(200);
    return (await response.json()).data.find((p: { first_name: string }) => p.first_name === name).id;
  };
  const participant = await person('participants', 'Participante');
  const create = async (path: string, data: object) => {
    const response = await api.post('/api/' + path, { headers, data });
    expect(response.status()).toBe(201);
    return (await response.json()).data.id;
  };
  const course = {
    code, title: 'Taller ' + code, description: 'Prueba de menú', start_date: '2027-05-14', end_date: '2027-05-14',
    start_time: '09:00', end_time: '11:00', modality: 'presencial', location: 'Aula ficticia',
    capacity: 1, status: 'programada', instructor_id: await person('instructors', 'Instructor'),
  };
  const id = await create('trainings', course);
  if (enrolled) await create('trainings/' + id + '/enrollments', { participant_id: participant });
  const session = await create('trainings/' + id + '/sessions', { date: '2027-05-14', title: 'Práctica ' + code });
  const path = '/api/trainings/' + id;
  return {
    id, participant, session,
    duplicate: () => api.post(path + '/enrollments', { headers, data: { participant_id: participant } }),
    reschedule: () => api.put(path, { headers, data: { ...course, end_time: '12:30' } }),
  };
}

const menu = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
async function evidence(page: Page, code: string) {
  await page.screenshot({ path: resolve('.verification/menus74/' + code + '.png'), fullPage: true, animations: 'disabled' });
}

test('AD-66 menú real, cupo, cancelación y reactivación de la misma inscripción', async ({ page }) => {
  const { id, participant, duplicate } = await prepareMenu(page, 'MENU-66', false);
  await menu(page, 'Inscripciones').click();
  await choice(page, 'Capacitación').selectOption(String(id));
  await expect(choice(page, 'Participante')).toBeVisible();
  await choice(page, 'Participante').selectOption(String(participant));
  await menu(page, 'Inscribir participante').click();
  await expect(menu(page, 'Cancelar inscripción')).toBeVisible();
  const roster = async () => (await (await page.request.get('/api/trainings/' + id)).json()).data.enrollments;
  const initial = await roster();
  expect(initial).toHaveLength(1);
  expect((await duplicate()).status()).toBe(409);
  await expect(menu(page, 'Inscribir participante')).toBeDisabled();
  await menu(page, 'Cancelar inscripción').click();
  await expect(menu(page, 'Reactivar inscripción')).toBeVisible();
  await expect(page.getByText('1 cupos disponibles', { exact: true })).toBeVisible();
  await menu(page, 'Reactivar inscripción').click();
  await expect(menu(page, 'Cancelar inscripción')).toBeVisible();
  expect(await roster()).toMatchObject([{ id: initial[0].id, participant_id: participant, status: 'inscrito' }]);
  await evidence(page, 'AD-66');
});

test('AD-72 menú real de instructor, registra y corrige asistencia persistida', async ({ page, browser }) => {
  const { id, session } = await prepareMenu(page, 'MENU-72', true);
  const teacher = await browser.newPage();
  try {
    await login(teacher, 'instructor@demo.test');
    await expect(menu(teacher, 'Inscripciones')).toHaveCount(0);
    await menu(teacher, 'Asistencia').click();
    await choice(teacher, 'Capacitación').selectOption(String(id));
    await expect(choice(teacher, 'Sesión')).toBeVisible();
    await choice(teacher, 'Sesión').selectOption(String(session));
    const recorded = teacher.getByRole('row').filter({ hasText: 'Participante Demostración' }).getByRole('cell').nth(1);
    await expect(recorded).toHaveText('Sin marca');
    for (const status of ['presente', 'ausente', 'tardanza']) {
      await choice(teacher, 'Asistencia de Participante Demostración').selectOption(status);
      await menu(teacher, 'Guardar asistencia').click();
      await expect(recorded).toHaveText(status);
      const response = await page.request.get('/api/sessions/' + session + '/attendance');
      expect((await response.json()).data).toMatchObject([{ status }]);
    }
    await evidence(teacher, 'AD-72');
  } finally { await teacher.close(); }
});

test('AD-70 y AD-68 menú real, detalle propio y rechazo de capacitación ajena', async ({ page, browser }) => {
  const { id, reschedule } = await prepareMenu(page, 'MENU-70', true);
  const member = await browser.newPage();
  try {
    await login(member, 'participante@demo.test');
    await expect(menu(member, 'Asistencia')).toHaveCount(0);
    await expect(menu(member, 'Inscripciones')).toHaveCount(0);
    await menu(member, 'Mis inscripciones').click();
    const row = member.getByRole('row').filter({ hasText: 'Taller MENU-70' });
    await expect(row).toContainText('Inscrito');
    await expect(row).toContainText('09:00');
    await expect(row).toContainText('2027');
    await expect(row).toContainText('11:00');
    expect((await reschedule()).status()).toBe(200);
    await member.reload();
    await menu(member, 'Mis inscripciones').click();
    await expect(row).toContainText('12:30');
    await evidence(member, 'AD-70');
    await row.getByRole('button', { name: 'Ver detalle' }).click();
    await expect(member.getByRole('dialog')).toContainText('Taller MENU-70');
    expect((await member.request.get('/api/trainings/' + id)).status()).toBe(200);
    const other = await browser.newPage();
    try {
      const foreign = await prepareMenu(other, 'MENU-AJENO', false);
      expect((await member.request.get('/api/trainings/' + foreign.id)).status()).toBe(404);
      await member.reload();
      await menu(member, 'Capacitaciones').click();
      await expect(member.getByRole('row').filter({ hasText: 'MENU-70' })).toBeVisible();
      await expect(member.getByText('Taller MENU-AJENO')).toHaveCount(0);
    } finally { await other.close(); }
  } finally { await member.close(); }
});
