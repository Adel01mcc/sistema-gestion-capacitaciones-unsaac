import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { openTraining } from './menuFixtures';
import { expect, test, type Page } from '@playwright/test';
import type { Training, User } from '../src/types';

const demoPassword = 'Pruebas-ficticias-2026!';
const demoEmail = 'admin@demo.test';

async function login(page: Page, email = demoEmail) {
  await page.goto('/');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(demoPassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
}

test('Sprint3: inscripción, asistencia, evaluación y certificado desde la interfaz', async ({ page, browser }, testInfo) => {
  await login(page, 'coordinacion@demo.test');
  const nextYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Lima' }).format(new Date())) + 1;
  const date = nextYear + '-01-01';
  const input = { code: 'SPRINT3-E2E', title: 'Capacitación completa del Sprint 3', description: 'Datos ficticios E2E', start_date: date, end_date: date, start_time: '09:00', end_time: '11:00', modality: 'presencial', location: 'Sala ficticia', capacity: 10, status: 'programada', instructor_id: 3 };
  const session = (await (await page.request.get('/api/auth/me')).json()).data;
  const headers = { 'X-CSRF-Token': session.csrfToken };
  const response = await page.request.post('/api/trainings', { headers, data: input });
  expect(response.status()).toBe(201);
  const training = (await response.json()).data;
  const member = await browser.newPage();
  const teacher = await browser.newPage();
  try {
    await login(member, 'participante@demo.test');
    await member.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
    await searchTrainings(member, input.code);
    await expect(member.getByText('No hay capacitaciones para mostrar')).toBeVisible();
    await openTraining(page, input.code);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Participante para inscribir').selectOption({ label: 'Participante Demostración' });
    await dialog.getByRole('button', { name: 'Inscribir participante', exact: true }).click();
    await expect(dialog.getByText('Inscripción registrada.', { exact: true })).toBeVisible();
    await member.getByRole('button', { name: 'Vista general' }).click();
    await expect(member.getByText(input.title, { exact: true })).toBeVisible();
    await member.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
    await member.getByLabel('Desde', { exact: true }).fill(date);
    await member.getByLabel('Hasta', { exact: true }).fill(date);
    await expect(trainingRow(member, input.code)).toContainText('01 ene');
    await expect(trainingRow(member, input.code)).toContainText(String(nextYear));
    await member.screenshot({ path: testInfo.outputPath('participante-enero.png'), fullPage: true });
    await dialog.getByRole('button', { name: 'Nueva sesión' }).click();
    await dialog.getByLabel('Título de la sesión').fill('Sesión de prueba');
    await dialog.getByRole('button', { name: 'Registrar sesión', exact: true }).click();
    await expect(dialog.getByText('Sesión registrada.', { exact: true })).toBeVisible();
    await dialog.getByLabel('Sesión para consultar asistencia').selectOption({ index: 1 });
    await dialog.getByLabel('Asistencia de Participante Demostración').selectOption('presente');
    await dialog.getByRole('button', { name: 'Guardar asistencia' }).click();
    await expect(dialog.getByText('Asistencia guardada.', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar detalle' }).click();
    await login(teacher, 'instructor@demo.test');
    await openTraining(teacher, input.code);
    const grading = teacher.getByRole('dialog');
    await grading.getByLabel('Participante inscrito', { exact: true }).selectOption({ index: 1 });
    await grading.getByText('Consultar resultados', { exact: true }).click();
    await expect(grading.getByText(/Nota: Pendiente/)).toContainText('100.00 %');
    await grading.getByLabel('Nota', { exact: true }).fill('14');
    await grading.getByLabel('Observación', { exact: true }).fill('Aprobó con práctica y evaluación.');
    await grading.getByRole('button', { name: 'Guardar evaluación' }).click();
    await expect(grading.getByText('Evaluación registrada.')).toBeVisible();
    await expect(grading.getByText(/Nota: 14/)).toBeVisible();
    for (const status of ['en_curso','finalizada']) {
      expect((await page.request.put('/api/trainings/' + training.id, { headers, data: { ...input, status } })).status()).toBe(200);
    }
    await page.getByRole('button', { name: 'Resultados y certificados', exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: input.title });
    await expect(row).toContainText('100.00 %');
    await expect(row).toContainText('14/20');
    await row.getByRole('button', { name: 'Emitir certificado', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await row.getByRole('link', { name: 'Descargar certificado', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^PS-.*\.pdf$/);
    const target = testInfo.outputPath('certificado-ficticio.pdf');
    await download.saveAs(target);
    await member.getByRole('button', { name: 'Mis inscripciones' }).click();
    const own = member.getByRole('row').filter({ hasText: input.title });
    await expect(member.locator('.pagination')).toBeVisible();

    const nextPage = member.getByRole('button', {
      name: 'Siguiente',
      exact: true
    });

    while (!(await own.isVisible()) && await nextPage.isEnabled()) {
      const pageNumber = member.locator('.page-number');
      const previousPage = await pageNumber.innerText();

      await nextPage.click();
      await expect(pageNumber).not.toHaveText(previousPage);
    }

    await expect(own).toBeVisible();
    await own.getByRole('button', {
      name: 'Consultar resultados',
      exact: true
    }).click();
    await expect(own).toContainText('Nota: 14');
    const ownDownload = member.waitForEvent('download');
    await own.getByText('Descargar PDF').click();
    const pdf = await readFile(await (await ownDownload).path());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.equals(await readFile(target))).toBe(true);
  } finally { await teacher.close(); await member.close(); }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator('.sidebar').evaluate(sidebar => sidebar.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator('.page-heading h1').evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return element.scrollWidth <= element.clientWidth && bounds.left >= 0 && bounds.right <= window.innerWidth;
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('sprint3-resultados-movil.png'), fullPage: true });
});

test('rechaza credenciales incorrectas y permite entrar y cerrar la sesión', async ({ page, context }) => {
  await page.goto('/');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(demoEmail);
  await page.getByLabel('Contraseña', { exact: true }).fill('Contraseña-incorrecta-2026!');
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/incorrect|inválid/i);
  await page.getByLabel('Contraseña', { exact: true }).fill(demoPassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
  const cookie = (await context.cookies()).find((item) => item.name === 'sgc_session');
  expect(cookie?.httpOnly).toBe(true);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu equipo, conectado.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible();
});

test('muestra el panel en escritorio y móvil y obtiene capturas del navegador real', async ({ page }, testInfo) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'En la agenda', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Cargando información' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('v1-escritorio.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Abrir menú', exact: true })).toBeVisible();
  await expect.poll(() => page.locator('.sidebar').evaluate((sidebar) => sidebar.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const selector of ['.page-heading h1', '.welcome-banner h2']) {
    const heading = page.locator(selector);
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return element.scrollWidth <= element.clientWidth && bounds.left >= 0 && bounds.right <= window.innerWidth;
    }), `El texto ${selector} debe caber completo en el móvil`).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath('v1-movil.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Capacitaciones', exact: true })).toBeVisible();
});

test('registra y modifica un usuario y explica el rechazo de un correo duplicado', async ({ page }) => {
  const email = 'persona.e2e@demo.test';
  await login(page);
  await page.getByRole('button', { name: 'Usuarios', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar usuario', exact: true }).click();
  let form = page.getByRole('dialog');
  await form.getByLabel('Nombres *', { exact: true }).fill('Persona');
  await form.getByLabel('Apellidos *', { exact: true }).fill('E2E');
  await form.getByLabel('Correo electrónico *', { exact: true }).fill(email);
  await form.getByLabel(/^Contraseña \*/).fill(demoPassword);
  await form.getByRole('button', { name: 'Registrar usuario', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'La cuenta se registró correctamente.' })).toBeVisible();
  await page.getByLabel('Buscar usuarios por nombre o correo', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: email });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Editar a Persona E2E', exact: true }).click();
  form = page.getByRole('dialog');
  await form.getByLabel('Área', { exact: true }).fill('Área ficticia actualizada');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(row).toContainText('Área ficticia actualizada');
  await page.getByRole('button', { name: 'Registrar usuario', exact: true }).click();
  form = page.getByRole('dialog');
  await form.getByLabel('Nombres *', { exact: true }).fill('Cuenta');
  await form.getByLabel('Apellidos *', { exact: true }).fill('Duplicada');
  await form.getByLabel('Correo electrónico *', { exact: true }).fill(email);
  await form.getByLabel(/^Contraseña \*/).fill(demoPassword);
  await form.getByRole('button', { name: 'Registrar usuario', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText(/correo|registrad|duplicad|existe/i);
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
});

test('valida horarios y guarda y edita una capacitación desde el formulario', async ({ page }) => {
  const creationRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/trainings') {
      creationRequests.push(request.url());
    }
  });

  await login(page);
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva capacitación', exact: true }).click();
  let form = page.getByRole('dialog');
  const initialStatus = form.getByRole('combobox', { name: 'Estado *', exact: true });
  await expect(initialStatus).toHaveValue('planificada');
  await expect(initialStatus.locator('option')).toHaveText(['Planificada', 'Programada']);
  await form.getByLabel('Código *', { exact: true }).fill('E2E-001');
  await form.getByLabel('Título de la capacitación *', { exact: true }).fill('Capacitación E2E');
  await form.getByLabel('Fecha de inicio *', { exact: true }).fill('2027-01-15');
  await form.getByLabel('Fecha de fin *', { exact: true }).fill('2027-01-16');
  await form.getByLabel('Hora de inicio *', { exact: true }).fill('10:00');
  const endTime = form.getByLabel('Hora de fin *', { exact: true });
  await endTime.fill('09:00');
  await form.getByLabel('Lugar o enlace *', { exact: true }).fill('Sala ficticia E2E');
  await form.getByLabel('Capacidad de personas *', { exact: true }).fill('1');
  const createButton = form.getByRole('button', { name: 'Crear capacitación', exact: true });
  await createButton.click();
  const scheduleError = 'La hora de fin debe ser posterior a la hora de inicio en cada día de la capacitación.';
  await expect(form.getByRole('alert')).toHaveText(scheduleError);
  await expect(endTime).toHaveAccessibleDescription(scheduleError);
  expect(creationRequests).toHaveLength(0);

  await endTime.fill('11:00');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await form.getByLabel('Fecha de fin *', { exact: true }).fill('2027-01-15');
  await endTime.fill('09:00');
  await createButton.click();
  await expect(endTime).toHaveAccessibleDescription(scheduleError);
  expect(creationRequests).toHaveLength(0);

  await form.getByLabel('Hora de inicio *', { exact: true }).fill('09:00');
  await endTime.fill('10:00');
  await form.getByLabel('Fecha de fin *', { exact: true }).fill('2027-01-16');

  const code = form.getByLabel('Código *', { exact: true });
  await code.fill('DEMO-001');
  await createButton.click();
  await expect(form.getByRole('alert')).toHaveText('Use otro código.');
  await expect(code).toHaveAccessibleDescription('Use otro código.');
  expect(creationRequests).toHaveLength(1);

  await code.fill('E2E-001');
  await createButton.click();
  await expect(form).toHaveCount(0);
  expect(creationRequests).toHaveLength(2);
  await expect(page.getByRole('status').filter({ hasText: 'La capacitación se registró correctamente.' })).toBeVisible();
  await page.getByLabel('Buscar capacitaciones por título o código', { exact: true }).fill('E2E-001');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'E2E-001' });
  await expect(row).toHaveCount(1);
  await expect(row.getByText('1', { exact: true })).toBeVisible();
  await expect(row.getByText('Sin asignar', { exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Editar Capacitación E2E', exact: true }).click();
  form = page.getByRole('dialog');
  await form.getByLabel('Título de la capacitación *', { exact: true }).fill('Capacitación E2E actualizada');
  await form.getByLabel('Capacidad de personas *', { exact: true }).fill('30');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(row).toContainText('Capacitación E2E actualizada');
  await expect(row.getByText('30', { exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Ver detalle', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Capacitación E2E actualizada', exact: true })).toBeVisible();
});

function trainingData(code: string) {
  return {
    code, title: 'Capacitación ' + code, description: 'Caso ficticio de HU-04',
    start_date: '2027-01-20', end_date: '2027-01-21', start_time: '09:00', end_time: '11:00',
    modality: 'presencial', location: 'Sala original', capacity: 10, status: 'planificada',
    instructor_id: null as number | null,
  };
}

async function sessionHeaders(page: Page) {
  const response = await page.request.get('/api/auth/me');
  await expect(response).toBeOK();
  const { data } = await response.json();
  return { 'X-CSRF-Token': data.csrfToken as string };
}

async function createTraining(page: Page, data: ReturnType<typeof trainingData>) {
  const headers = await sessionHeaders(page);
  const response = await page.request.post('/api/trainings', { headers, data });
  expect(response.status()).toBe(201);
  const { data: training } = await response.json();
  const record: Training = training;
  const path = '/api/trainings/' + record.id;
  return {
    record,
    path,
    async update(changes: Partial<typeof data>) {
      const result = await page.request.put(path, { headers, data: { ...data, ...changes } });
      await expect(result).toBeOK();
    },
    async read(): Promise<Training> {
      const result = await page.request.get(path);
      await expect(result).toBeOK();
      return (await result.json()).data;
    },
  };
}

async function searchTrainings(page: Page, code: string) {
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByLabel('Buscar capacitaciones por título o código', { exact: true }).fill(code);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
}

function trainingRow(page: Page, code: string) {
  return page.getByRole('row').filter({ hasText: code });
}

test('HU-05 excluye instructores inactivos en el alta y permite corregir un rechazo del servidor', async ({ page }) => {
  await login(page);
  const headers = await sessionHeaders(page);
  const profile = { first_name: 'Instructor', last_name: 'HU05', email: 'hu05@demo.test', roles: ['instructor'] };
  const created = await page.request.post('/api/users', { headers, data: { ...profile, password: demoPassword } });
  expect(created.status()).toBe(201);
  const { data: instructor } = await created.json() as { data: User };
  const deactivate = () => page.request.put('/api/users/' + instructor.id, { headers, data: { ...profile, active: false } });

  await searchTrainings(page, 'HU05-ALTA');
  await page.getByRole('button', { name: 'Nueva capacitación' }).click();
  const form = page.getByRole('dialog');
  const selector = form.getByLabel(/^Instructor/);
  await selector.selectOption(String(instructor.id));
  await expect(await deactivate()).toBeOK();
  await form.getByLabel('Código *', { exact: true }).fill('HU05-ALTA');
  await form.getByLabel('Título de la capacitación *', { exact: true }).fill('Capacitación HU05-ALTA');
  await form.getByLabel('Fecha de inicio *', { exact: true }).fill('2027-01-20');
  await form.getByLabel('Fecha de fin *', { exact: true }).fill('2027-01-20');
  await form.getByLabel('Lugar o enlace *', { exact: true }).fill('Sala ficticia');

  const save = form.getByRole('button', { name: 'Crear capacitación' });
  await save.click();
  await expect(form.getByRole('alert')).toContainText('El usuario debe estar activo y tener rol instructor.');
  await expect(save).toBeDisabled();
  await selector.selectOption('');
  await expect(selector.locator(`option[value="${instructor.id}"]`)).toHaveCount(0);
  await save.click();
  await expect(form).toHaveCount(0);
  await expect(trainingRow(page, 'HU05-ALTA')).toContainText('Sin asignar');

  await page.getByRole('button', { name: 'Nueva capacitación' }).click();
  await expect(selector.getByRole('option', { name: 'Instructor Demostración', exact: true })).toHaveCount(1);
  await expect(selector.locator(`option[value="${instructor.id}"]`)).toHaveCount(0);
});

test('HU-17 permite al coordinador registrar, editar y desactivar un instructor', async ({ page }) => {
  await login(page, 'coordinacion@demo.test');
  await page.getByRole('button', { name: 'Instructores', exact: true }).click();
  const create = page.getByRole('button', { name: 'Registrar instructor', exact: true });
  await create.click();
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Guardar instructor' }) });
  const save = form.getByRole('button', { name: 'Guardar instructor' });
  await save.click();
  await expect(form.getByText('Ingrese la especialidad.', { exact: true })).toBeVisible();
  await form.getByLabel('Nombres', { exact: true }).fill('Perfil');
  await form.getByLabel('Apellidos', { exact: true }).fill('Ficticio HU17');
  await form.getByLabel('Correo electrónico', { exact: true }).fill('hu17-perfil@demo.test');
  await form.getByLabel('Especialidad', { exact: true }).fill('Especialidad inicial');
  await form.getByLabel('Contraseña', { exact: true }).fill(demoPassword);
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/instructors' && response.request().method() === 'POST');
  await save.click();
  const creation = await created;
  expect(creation.status()).toBe(201);
  const { data: profile } = await creation.json() as { data: User };
  const row = page.getByRole('row').filter({ hasText: 'Perfil Ficticio HU17' });
  await expect(row.getByText('Especialidad inicial', { exact: true })).toBeVisible();
  await expect(row.getByText('Activo', { exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Correo', exact: true })).toHaveCount(0);
  await expect(row.getByText('hu17-perfil@demo.test', { exact: true })).toHaveCount(0);

  await row.getByRole('button', { name: 'Editar', exact: true }).click();
  await expect(form.getByLabel('Correo electrónico', { exact: true })).toHaveValue('hu17-perfil@demo.test');
  await expect(form.getByLabel('Nueva contraseña (opcional)', { exact: true })).toHaveValue('');
  await form.getByLabel('Especialidad', { exact: true }).fill('Especialidad revisada');
  await save.click();
  await expect(row.getByText('Especialidad revisada', { exact: true })).toBeVisible();

  await row.getByRole('button', { name: 'Editar', exact: true }).click();
  await form.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('false');
  await save.click();
  await expect(row.getByText('Inactivo', { exact: true })).toBeVisible();
  const response = await page.request.get('/api/instructors/' + profile.id);
  await expect(response).toBeOK();
  expect((await response.json()).data).toMatchObject({
    id: profile.id, active: false, specialty: 'Especialidad revisada', roles: ['instructor'],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Instructores', exact: true })).toBeVisible();
  await expect(row.getByText('Inactivo', { exact: true })).toBeVisible();
});

test('HU-17 oculta la gestión a un instructor y el servidor rechaza el acceso directo', async ({ page }) => {
  await login(page, 'instructor@demo.test');
  await expect(page.getByRole('button', { name: 'Instructores', exact: true })).toHaveCount(0);
  expect((await page.request.get('/api/instructors')).status()).toBe(403);
  const headers = await sessionHeaders(page);
  const response = await page.request.post('/api/instructors', { headers, data: {} });
  expect(response.status()).toBe(403);
});

test('HU-19 muestra cupos del servidor y rechaza reducciones sin perder el borrador', async ({ page }) => {
  await login(page);
  const data = trainingData('HU19-CUPOS');
  const training = await createTraining(page, data);
  const full = { enrolled_count: 10, available_seats: 0 };
  await page.route(url => url.pathname === '/api/trainings' || url.pathname === training.path, async route => {
    if (route.request().method() === 'PUT') {
      await route.fulfill({ status: 409, json: { error: {
        message: 'El cupo máximo no puede ser menor que la cantidad de inscritos.',
        fields: { capacity: 'Hay 11 participantes inscritos.' },
      } } });
      return;
    }
    const response = await route.fetch();
    const body = await response.json();
    body.data = Array.isArray(body.data)
      ? body.data.map((row: Training) => row.id === training.record.id ? { ...row, ...full } : row)
      : { ...body.data, ...full };
    await route.fulfill({ response, json: body });
  });
  await searchTrainings(page, data.code);
  const row = trainingRow(page, data.code);
  await expect(row).toContainText('Inscritos activos: 10');
  await expect(row).toContainText('Cupos disponibles: 0 (sin cupos)');
  await row.getByRole('button', { name: 'Ver detalle' }).click();
  const form = page.getByRole('dialog');
  await expect(form).toContainText('Capacidad total');
  await expect(form).toContainText('10 personas');
  await expect(form).toContainText('Cupos disponibles: 0 (sin cupos)');
  await form.getByRole('button', { name: 'Cerrar detalle' }).click();
  await row.getByRole('button', { name: /^Editar/ }).click();
  const capacity = form.getByLabel('Capacidad de personas *', { exact: true });
  const save = form.getByRole('button', { name: 'Guardar cambios' });
  for (const invalid of ['0', '1.5']) {
    await capacity.fill(invalid);
    expect(await capacity.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(false);
  }
  await capacity.fill('9');
  await save.click();
  await expect(form.getByRole('alert')).toContainText('La capacidad no puede ser inferior a las inscripciones activas (10).');
  await capacity.fill('10');
  const rejected = page.waitForResponse(entry => new URL(entry.url()).pathname === training.path && entry.request().method() === 'PUT');
  await save.click();
  expect((await rejected).status()).toBe(409);
  await expect(form.getByRole('alert')).toContainText('Hay 11 participantes inscritos.');
  await expect(capacity).toHaveValue('10');
  expect((await training.read()).capacity).toBe(10);
});

test('HU-15 filtra el estado persistido y permite consultar el detalle según el rol', async ({ page }) => {
  await login(page);
  const instructors = await page.request.get('/api/users?role=instructor');
  await expect(instructors).toBeOK();
  const { data } = await instructors.json() as { data: User[] };
  const instructor = data.find(person => person.email === 'instructor@demo.test');
  expect(instructor).toBeDefined();
  const assigned = await createTraining(page, { ...trainingData('HU15-ASIGNADA'), instructor_id: instructor!.id });
  await assigned.update({ status: 'programada' });
  await createTraining(page, { ...trainingData('HU15-AJENA'), status: 'programada' });
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, 'instructor@demo.test');
  await searchTrainings(page, 'HU15-');
  const filter = page.getByLabel('Filtrar por estado');
  await filter.selectOption('planificada');
  await expect(page.getByText('No hay capacitaciones para mostrar')).toBeVisible();
  await filter.selectOption('programada');
  const row = trainingRow(page, 'HU15-ASIGNADA');
  await expect(row.getByText('Programada', { exact: true })).toBeVisible();
  await expect(trainingRow(page, 'HU15-AJENA')).toHaveCount(0);
  await expect(row.getByRole('button', { name: /^Editar/ })).toHaveCount(0);
  await row.getByRole('button', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('dialog').getByText('Programada', { exact: true })).toBeVisible();
  expect((await assigned.read()).status).toBe('programada');
});

async function associateCatalogTraining(page: Page, catalogName: string, trainingCode: string) {
  await page.getByRole('row').filter({ hasText: catalogName }).getByRole('button', { name: 'Capacitaciones relacionadas' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Asociar capacitación', exact: true }).click();
  const picker = dialog.getByRole('region', { name: 'Asociar capacitación' });
  await picker.getByLabel('Buscar capacitación para asociar').fill(trainingCode);
  await picker.getByRole('button', { name: 'Buscar', exact: true }).click();
  const selection = picker.getByRole('row').filter({ hasText: trainingCode }).getByRole('button', { name: 'Asociar', exact: true });
  await selection.click();
  await expect(selection).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: 'Confirmar vínculo', exact: true }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'Capacitación asociada.' })).toBeVisible();
  await expect(dialog.getByRole('row').filter({ hasText: trainingCode })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
}

test('HU-20 registra, busca, asocia y desactiva marcas conservando el vínculo', async ({ page }) => {
  await login(page, 'coordinacion@demo.test');
  const training = trainingData('HU20-VINCULO');
  await createTraining(page, training);
  await page.getByRole('button', { name: 'Marcas proveedoras', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const name = 'Proveedor HU20';
  await page.getByRole('button', { name: 'Nueva marca' }).click();
  await dialog.getByLabel('Nombre').fill('   ');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Ingresa un nombre');
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Buscar marcas').fill('proveedor hu20');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row.getByText('Activa', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Nueva marca' }).click();
  await dialog.getByLabel('Nombre').fill('PROVEEDOR  HU20');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Ya existe una marca con ese nombre.');
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await associateCatalogTraining(page, name, training.code);

  await row.getByRole('button', { name: 'Editar marca Proveedor HU20' }).click();
  await dialog.getByLabel('Nombre').fill('Proveedor HU20 revisado');
  await dialog.getByLabel('Estado').selectOption('false');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Filtrar marcas por estado').selectOption('false');
  await expect(row.getByText('Inactiva', { exact: true })).toBeVisible();
  await expect(row.getByText('Proveedor HU20 revisado', { exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Capacitaciones relacionadas' }).click();
  await expect(dialog.getByRole('row').filter({ hasText: training.code })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Asociar capacitación' })).toHaveCount(0);
});

test('HU-21 valida el período y consulta las capacitaciones asociadas a una campaña', async ({ page }) => {
  await login(page, 'coordinacion@demo.test');
  const training = trainingData('HU21-VINCULO');
  await createTraining(page, training);
  const closed = await createTraining(page, trainingData('HU21-CERRADA'));
  await closed.update({ status: 'cancelada' });
  await page.getByRole('button', { name: 'Campañas comerciales', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva campaña' }).click();
  const dialog = page.getByRole('dialog');
  const name = 'Campaña HU21';
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Fecha de inicio').fill('2027-01-20');
  await dialog.getByLabel('Fecha de fin').fill('2027-01-19');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('La fecha de fin debe ser igual o posterior al inicio.');
  await dialog.getByLabel('Fecha de fin').fill('2027-01-20');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Buscar campañas').fill('HU21');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await associateCatalogTraining(page, name, training.code);
  await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Capacitaciones relacionadas' }).click();
  await expect(dialog.getByRole('row').filter({ hasText: training.code })).toBeVisible();
  await dialog.getByRole('button', { name: 'Asociar capacitación' }).click();
  const picker = dialog.getByRole('region', { name: 'Asociar capacitación' });
  await picker.getByLabel('Buscar capacitación para asociar').fill('HU21-CERRADA');
  await picker.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(picker.getByRole('row').filter({ hasText: 'HU21-CERRADA' }).getByRole('button', { name: 'Asociar', exact: true })).toBeDisabled();
});

test('HU-28 valida el intervalo, registra sesiones y muestra el duplicado devuelto por el backend', async ({ page }) => {
  await login(page, 'coordinacion@demo.test');
  const data = trainingData('HU28-SESIONES');
  const training = await createTraining(page, data);
  await searchTrainings(page, data.code);
  const detail = trainingRow(page, data.code).getByRole('button', { name: 'Ver detalle' });
  await detail.click();
  const dialog = page.getByRole('dialog');
  const sessions = dialog.getByRole('region', { name: 'Sesiones de capacitación' });
  await sessions.getByRole('button', { name: 'Nueva sesión' }).click();
  await sessions.getByLabel('Título de la sesión').fill('Encuentro HU28');
  await sessions.getByLabel('Fecha de la sesión').fill('2027-01-22');
  const submit = sessions.getByRole('button', { name: 'Registrar sesión' });
  await submit.click();
  await expect(sessions.getByRole('alert')).toContainText('dentro del período de la capacitación');
  await sessions.getByLabel('Fecha de la sesión').fill(data.end_date);
  await sessions.getByLabel('Inicio de la sesión').fill('08:00');
  await submit.click();
  await expect(sessions.getByRole('alert')).toContainText('dentro del horario diario');
  await sessions.getByLabel('Inicio de la sesión').fill('09:30');
  await submit.click();
  await expect(sessions.getByRole('row').filter({ hasText: 'Encuentro HU28' })).toContainText('09:30 – 11:00');

  await sessions.getByRole('button', { name: 'Nueva sesión' }).click();
  await sessions.getByLabel('Título de la sesión').fill('Sesión duplicada');
  await sessions.getByLabel('Fecha de la sesión').fill(data.end_date);
  await submit.click();
  await expect(sessions.getByRole('alert')).toContainText('Ya existe una sesión en esa fecha');
  await expect(sessions.getByLabel('Título de la sesión')).toHaveValue('Sesión duplicada');
  await expect(sessions.getByRole('row').filter({ hasText: 'Encuentro HU28' })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Cerrar detalle' }).click();
  await training.update({ status: 'cancelada' });
  await detail.click();
  await expect(sessions.getByRole('row').filter({ hasText: 'Encuentro HU28' })).toBeVisible();
  await expect(sessions.getByRole('button', { name: 'Nueva sesión' })).toHaveCount(0);
});

test('HU-20, HU-21 y HU-28 respetan los permisos de consulta sin habilitar escrituras', async ({ page }) => {
  await login(page);
  const headers = await sessionHeaders(page);
  const readerEmail = 'lectura-comercial@demo.test';
  const reader = await page.request.post('/api/users', { headers, data: {
    email: readerEmail, first_name: 'Consulta', last_name: 'Ficticia', password: demoPassword, roles: ['rrhh'],
  } });
  expect(reader.status()).toBe(201);
  for (const [path, body] of [
    ['brands', { name: 'Marca de consulta' }],
    ['campaigns', { name: 'Campaña de consulta', start_date: '2027-01-20', end_date: '2027-01-21' }],
  ] as const) {
    expect((await page.request.post('/api/' + path, { headers, data: body })).status()).toBe(201);
  }
  const data = trainingData('HU28-LECTURA');
  const training = await createTraining(page, data);
  expect((await page.request.post(training.path + '/sessions', { headers, data: { date: data.start_date, title: 'Sesión de consulta' } })).status()).toBe(201);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, readerEmail);
  for (const [navigation, name] of [['Marcas proveedoras', 'Marca de consulta'], ['Campañas comerciales', 'Campaña de consulta']]) {
    await page.getByRole('button', { name: navigation, exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(page.getByRole('button', { name: /^Nuev[ao] (marca|campaña)$/ })).toHaveCount(0);
    await expect(row.getByRole('button', { name: /^Editar/ })).toHaveCount(0);
    await row.getByRole('button', { name: 'Capacitaciones relacionadas' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Aún no hay capacitaciones relacionadas')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Asociar capacitación' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
  }
  await searchTrainings(page, data.code);
  await trainingRow(page, data.code).getByRole('button', { name: 'Ver detalle' }).click();
  const sessions = page.getByRole('region', { name: 'Sesiones de capacitación' });
  await expect(sessions.getByText('Sesión de consulta', { exact: true })).toBeVisible();
  await expect(sessions.getByRole('button', { name: 'Nueva sesión' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar detalle' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, 'instructor@demo.test');
  await expect(page.getByRole('button', { name: 'Marcas proveedoras', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Campañas comerciales', exact: true })).toHaveCount(0);
});

test('Sprint 2 captura en escritorio y móvil los catálogos, instructores y sesiones', async ({ page }, testInfo) => {
  await login(page);
  const headers = await sessionHeaders(page);
  const data = trainingData('S2-VISUAL');
  const training = await createTraining(page, data);
  for (const [path, body] of [
    ['brands', { name: 'Marca ficticia Sprint 2' }],
    ['campaigns', { name: 'Campaña ficticia Sprint 2', start_date: data.start_date, end_date: data.end_date }],
    [training.path.slice('/api/'.length) + '/sessions', { title: 'Sesión ficticia Sprint 2', date: data.start_date }],
  ] as const) {
    expect((await page.request.post('/api/' + path, { headers, data: body })).status()).toBe(201);
  }

  async function navigate(name: string) {
    const menu = page.getByRole('button', { name: 'Abrir menú' });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  }

  async function capture(name: string) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(name + '.png'), fullPage: true, animations: 'disabled' });
  }

  for (const [device, viewport] of [
    ['escritorio', { width: 1440, height: 900 }],
    ['movil-390', { width: 390, height: 844 }],
  ] as const) {
    await page.setViewportSize(viewport);
    for (const [title, phrase, file] of [
      ['Marcas proveedoras', 'Marca ficticia Sprint 2', 'marcas'],
      ['Campañas comerciales', 'Campaña ficticia Sprint 2', 'campanas'],
      ['Instructores', 'instructor@demo.test', 'instructores'],
    ]) {
      await navigate(title);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole('row').filter({ hasText: phrase })).toBeVisible();
      await capture(file + '-' + device);
    }
    await navigate('Capacitaciones');
    await page.getByLabel('Buscar capacitaciones por título o código', { exact: true }).fill(data.code);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await trainingRow(page, data.code).getByRole('button', { name: 'Ver detalle' }).click();
    const sessions = page.getByRole('region', { name: 'Sesiones de capacitación' });
    await expect(sessions.getByText('Sesión ficticia Sprint 2')).toBeVisible();
    await sessions.scrollIntoViewIfNeeded();
    await capture('sesiones-' + device);
    await page.getByRole('button', { name: 'Cerrar detalle' }).click();
  }
});

test('HU-04 precarga el detalle vigente y guarda título y cupo en el mismo registro', async ({ page }) => {
  await login(page);
  const data = trainingData('HU04-VIGENTE');
  const training = await createTraining(page, data);
  await searchTrainings(page, data.code);
  const edit = trainingRow(page, data.code).getByRole('button', { name: /^Editar/ });
  await expect(edit).toBeVisible();
  await training.update({ location: 'Sala actualizada antes de abrir', capacity: 15 });

  await edit.click();
  const form = page.getByRole('dialog');
  await expect(form.getByLabel('Lugar o enlace *', { exact: true })).toHaveValue('Sala actualizada antes de abrir');
  const capacity = form.getByLabel('Capacidad de personas *', { exact: true });
  await expect(capacity).toHaveValue('15');
  await form.getByLabel('Título de la capacitación *', { exact: true }).fill('Título revisado de HU-04');
  await capacity.fill('30');
  await form.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'La capacitación se actualizó correctamente.' })).toBeVisible();
  expect(await training.read()).toMatchObject({
    id: training.record.id, responsible_id: training.record.responsible_id, status: data.status,
    title: 'Título revisado de HU-04', capacity: 30, location: 'Sala actualizada antes de abrir',
  });
});

test('HU-04 muestra la carga, permite reintentar el detalle y verifica si todavía es editable', async ({ page }) => {
  await login(page);
  const data = trainingData('HU04-REINTENTO');
  const training = await createTraining(page, data);
  await searchTrainings(page, data.code);
  const edit = trainingRow(page, data.code).getByRole('button', { name: /^Editar/ });
  await expect(edit).toBeVisible();
  let release = () => {};
  const gate = new Promise<void>((resolveGate) => { release = resolveGate; });
  const detailUrl = (url: URL) => url.pathname === training.path;
  await page.route(detailUrl, async (route) => {
    await gate;
    await route.fulfill({ status: 503, json: { error: { message: 'Detalle no disponible.' } } });
  });
  const dialog = page.getByRole('dialog');
  try {
    await edit.click();
    await expect(dialog.getByRole('status')).toHaveText('Cargando información…');
    await expect(dialog.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
  } finally {
    release();
  }
  await expect(dialog.getByRole('alert')).toHaveText('Detalle no disponible.');
  await page.unroute(detailUrl);
  await training.update({ status: 'cancelada' });
  await dialog.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('ya no admite cambios');
  await expect(dialog.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
});

test('HU-04 ignora una respuesta de detalle tardía al cerrar y editar otro registro', async ({ page }) => {
  await login(page);
  const first = trainingData('HU04-TARDE-A');
  const second = trainingData('HU04-TARDE-B');
  const training = await createTraining(page, first);
  await createTraining(page, second);
  await searchTrainings(page, 'HU04-TARDE');
  let release = () => {};
  const gate = new Promise<void>((resolveGate) => { release = resolveGate; });
  await page.route((url) => url.pathname === training.path, async (route) => {
    await gate;
    await route.continue();
  });
  const request = page.waitForRequest((entry) => new URL(entry.url()).pathname === training.path);
  const dialog = page.getByRole('dialog');
  try {
    await trainingRow(page, first.code).getByRole('button', { name: /^Editar/ }).click();
    await request;
    await expect(dialog.getByRole('status')).toHaveText('Cargando información…');
    await dialog.getByRole('button', { name: 'Cerrar formulario', exact: true }).click();
    await trainingRow(page, second.code).getByRole('button', { name: /^Editar/ }).click();
    await expect(dialog.getByLabel('Código *', { exact: true })).toHaveValue(second.code);
  } finally {
    release();
  }
  await (await (await request).response())?.finished();
  await expect(dialog.getByLabel('Código *', { exact: true })).toHaveValue(second.code);
});

test('HU-04 ofrece las transiciones válidas y bloquea finalizadas y canceladas', async ({ page }) => {
  await login(page);
  const data = trainingData('HU04-ESTADOS-A');
  const cancelled = trainingData('HU04-ESTADOS-B');
  const training = await createTraining(page, data);
  const other = await createTraining(page, cancelled);
  await searchTrainings(page, 'HU04-ESTADOS');
  const edit = trainingRow(page, data.code).getByRole('button', { name: /^Editar/ });
  const dialog = page.getByRole('dialog');
  const state = dialog.getByRole('combobox', { name: 'Estado *', exact: true });
  const save = dialog.getByRole('button', { name: 'Guardar cambios', exact: true });
  for (const [current, options, next] of [
    ['planificada', ['Planificada', 'Programada', 'Cancelada'], 'programada'],
    ['programada', ['Programada', 'Planificada', 'En curso', 'Cancelada'], 'en_curso'],
    ['en_curso', ['En curso', 'Finalizada', 'Cancelada'], 'finalizada'],
  ] as const) {
    await edit.click();
    await expect(state).toHaveValue(current);
    await expect(state.locator('option')).toHaveText([...options]);
    await state.selectOption(next);
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect((await training.read()).status).toBe(next);
  }
  await expect(edit).toHaveCount(0);
  const otherEdit = trainingRow(page, cancelled.code).getByRole('button', { name: /^Editar/ });
  await otherEdit.click();
  await state.selectOption('cancelada');
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(otherEdit).toHaveCount(0);
  expect((await other.read()).status).toBe('cancelada');
});

for (const action of ['reemplazar', 'desasignar'] as const) {
  test('HU-04 detecta un instructor inactivo y permite ' + action, async ({ page }) => {
    await login(page);
    const headers = await sessionHeaders(page);
    const profile = { first_name: 'Instructor', last_name: 'Ficticio para ' + action, email: action + '@demo.test', roles: ['instructor'] };
    const created = await page.request.post('/api/users', { headers, data: { ...profile, password: demoPassword } });
    expect(created.status()).toBe(201);
    const { data: instructor } = await created.json() as { data: User };
    const data = { ...trainingData('HU04-INSTR-' + action.toUpperCase()), instructor_id: instructor.id };
    const training = await createTraining(page, data);
    await expect(await page.request.put('/api/users/' + instructor.id, { headers, data: { ...profile, active: false } })).toBeOK();

    await searchTrainings(page, data.code);
    await trainingRow(page, data.code).getByRole('button', { name: /^Editar/ }).click();
    const dialog = page.getByRole('dialog');
    const selector = dialog.getByLabel(/^Instructor/);
    const save = dialog.getByRole('button', { name: 'Guardar cambios', exact: true });
    await expect(dialog.getByRole('status').filter({ hasText: 'ya no es elegible' })).toContainText('Instructor Ficticio para ' + action);
    await expect(selector).toHaveValue(String(instructor.id));
    await expect(save).toBeDisabled();
    const updates: string[] = [];
    page.on('request', (entry) => { if (entry.method() === 'PUT' && new URL(entry.url()).pathname === training.path) updates.push(entry.url()); });
    const title = dialog.getByLabel('Título de la capacitación *', { exact: true });
    await title.fill('Título conservado al ' + action);
    await title.evaluate((input: HTMLInputElement) => input.form?.requestSubmit());
    expect(updates).toHaveLength(0);
    expect((await training.read()).instructor_id).toBe(instructor.id);

    const alternative = action === 'desasignar' ? '' : await selector.locator('option').filter({ hasText: 'Instructor Demostración' }).getAttribute('value');
    expect(alternative).not.toBeNull();
    await selector.selectOption(alternative!);
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(updates).toHaveLength(1);
    expect(await training.read()).toMatchObject({
      instructor_id: alternative ? Number(alternative) : null,
      title: 'Título conservado al ' + action,
    });
  });
}

test('HU-04 conserva el borrador al reintentar un catálogo que falló', async ({ page }) => {
  await login(page);
  const response = await page.request.get('/api/users?role=instructor');
  await expect(response).toBeOK();
  const { data: [instructor] } = await response.json() as { data: User[] };
  const data = { ...trainingData('HU04-CATALOGO'), instructor_id: instructor.id };
  await createTraining(page, data);
  const catalogUrl = (url: URL) => url.pathname === '/api/users' && url.searchParams.get('role') === 'instructor';
  await page.route(catalogUrl, (route) => route.abort());
  await searchTrainings(page, data.code);
  await trainingRow(page, data.code).getByRole('button', { name: /^Editar/ }).click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByLabel('Título de la capacitación *', { exact: true });
  const selector = dialog.getByLabel(/^Instructor/);
  await title.fill('Borrador durante el error');
  await expect(dialog.getByRole('alert')).toContainText('No se pudo consultar el catálogo de instructores.');
  await expect(selector.locator('option:checked')).toContainText('sin verificar');
  await expect(dialog.getByText(/ya no es elegible/)).toHaveCount(0);
  await page.unroute(catalogUrl);
  await dialog.getByRole('button', { name: 'Reintentar catálogo', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(selector.locator('option:checked')).toHaveText('Instructor Demostración');
  await expect(title).toHaveValue('Borrador durante el error');
});

test('HU-04 distingue la falta de permiso para consultar el catálogo de un instructor no elegible', async ({ page }) => {
  await login(page);
  const response = await page.request.get('/api/users?role=instructor');
  await expect(response).toBeOK();
  const { data: [instructor] } = await response.json() as { data: User[] };
  const data = { ...trainingData('HU04-SIN-CATALOGO'), instructor_id: instructor.id };
  const training = await createTraining(page, data);
  await page.route((url) => url.pathname === '/api/users' && url.searchParams.get('role') === 'instructor',
    (route) => route.fulfill({ status: 403, json: { error: { message: 'No tiene permiso para consultar usuarios.' } } }));
  await searchTrainings(page, data.code);
  await trainingRow(page, data.code).getByRole('button', { name: /^Editar/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('No tiene permiso para consultar usuarios.');
  await expect(dialog.getByRole('button', { name: 'Reintentar catálogo' })).toHaveCount(0);
  await expect(dialog.getByLabel(/^Instructor/).locator('option:checked')).toContainText('sin verificar');
  await expect(dialog.getByText(/ya no es elegible/)).toHaveCount(0);

  await dialog.getByLabel('Título de la capacitación *', { exact: true }).fill('Título con asignación conservada');
  await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await training.read()).toMatchObject({ instructor_id: instructor.id, title: 'Título con asignación conservada' });
});

test('HU-04 conserva el borrador si el servidor rechaza un cambio de estado y permite ver el detalle vigente', async ({ page }) => {
  await login(page);
  const data = trainingData('HU04-CONFLICTO');
  const training = await createTraining(page, data);
  await searchTrainings(page, data.code);
  await trainingRow(page, data.code).getByRole('button', { name: /^Editar/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar capacitación' });
  const title = dialog.getByLabel('Título de la capacitación *', { exact: true });
  const save = dialog.getByRole('button', { name: 'Guardar cambios', exact: true });
  await title.fill('Título escrito antes del conflicto');
  await training.update({ title: 'Versión cerrada antes de guardar', status: 'cancelada' });
  const rejected = page.waitForResponse((entry) => new URL(entry.url()).pathname === training.path && entry.request().method() === 'PUT');
  await save.click();
  expect((await rejected).status()).toBe(409);
  await expect(dialog.getByRole('alert')).toContainText('El estado de la capacitación cambió');
  await expect(title).toHaveValue('Título escrito antes del conflicto');
  await expect(save).toBeDisabled();
  await expect(page.getByText('La capacitación se actualizó correctamente.', { exact: true })).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Consultar versión vigente', exact: true }).click();
  const detail = dialog.getByRole('region', { name: 'Versión vigente' });
  await expect(detail.getByRole('heading', { name: 'Versión cerrada antes de guardar' })).toBeVisible();
  await expect(detail.getByText('Cancelada', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Cerrar consulta', exact: true }).click();
  await expect(title).toHaveValue('Título escrito antes del conflicto');
  expect((await training.read()).title).toBe('Versión cerrada antes de guardar');
});
test('Fran: programar genera avisos reales, permite leerlos y funciona en móvil', async ({ page }) => {
  await login(page);
  const result = await page.evaluate(async () => {
    const session = await fetch('/api/auth/me').then(response => response.json());
    const response = await fetch('/api/trainings', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.data.csrfToken },
      body: JSON.stringify({ code: 'FRAN-E2E', title: 'Aviso de capacitación E2E', description: 'Prueba ficticia', start_date: '2027-02-01', end_date: '2027-02-01', start_time: '09:00', end_time: '10:00', modality: 'presencial', location: 'Sala ficticia', capacity: 20, status: 'programada', instructor_id: null }),
    });
    return response.status;
  });
  expect(result).toBe(201);
  await page.getByRole('button', { name: 'Avisos', exact: true }).click();
  const item = page.locator('.notification-item').filter({ hasText: 'FRAN-E2E' });
  await expect(item).toContainText('Capacitación programada');
  await expect(item).toContainText('Sin leer');
  await item.getByRole('button', { name: 'Marcar como leído', exact: true }).click();
  await expect(item.locator('.notification-state')).toHaveText('Leído');
  await page.reload();
  await page.getByRole('button', { name: 'Avisos', exact: true }).click();
  await expect(item.locator('.notification-state')).toHaveText('Leído');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Avisos', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Reintentar avisos pendientes', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /Eventos procesados:/ })).toBeVisible();
});

test('CP-01 y CP-02 simulados sin mutaciones HTTP', async ({ page }) => {
  await login(page);
  await page.goto('/?demo=sprint2');
  const writes: string[] = [];
  page.on('request', req => {
    if (req.method() !== 'GET' && /\/(attendance|enrollments)/.test(req.url())) writes.push(req.method());
  });
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Capacitaciones', exact: true })).toBeVisible();
  const demo = page.getByRole('region', { name: 'Simulación de participación' });
  await expect(demo).toHaveCount(0);
  // El prototipo se monta solo en esta prueba, fuera del paquete de la aplicación.
  const { build } = await import('vite');
  const result = await build({
    configFile: false, logLevel: 'error', define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: { write: false, lib: { entry: resolve('tests/demo-entry.tsx'), name: 'Demo', formats: ['iife'] } },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!('output' in bundle)) throw new Error('Falta el paquete de prueba');
  await page.route('**/test-prototype', route => route.fulfill({ contentType: 'text/html', body: '<main id="demo"></main>' }));
  await page.goto('/test-prototype');
  await page.addScriptTag({ content: bundle.output[0].code });
  const enroll = demo.getByRole('button', { name: 'Inscribir en la simulación' });
  await enroll.click();
  await expect(demo.getByRole('alert')).toContainText('Selecciona');
  await demo.getByLabel('Participante ficticio').selectOption('4');
  await enroll.click();
  await expect(demo.getByRole('status')).toContainText('Persona ficticia A');
  await enroll.click();
  await expect(demo.getByRole('alert')).toContainText('ya está inscrita');
  await demo.getByRole('button', { name: 'Registrar marca' }).click();
  await expect(demo.getByRole('alert')).toContainText('Selecciona la asistencia');
  const mark = demo.getByLabel('Asistencia de la sesión 1');
  await mark.selectOption('presente');
  await demo.getByRole('button', { name: 'Registrar marca' }).click();
  await expect(demo.getByText('Sesión 1 · presente')).toBeVisible();
  await mark.selectOption('tardanza');
  await demo.getByRole('button', { name: 'Corregir marca' }).click();
  await expect(demo.getByText(/^Sesión 1 ·/)).toHaveText('Sesión 1 · tardanza');
  expect(writes).toEqual([]);
});

test('AD-7 instructor sin asignaciones recupera el listado tras error', async ({ page }) => {
  await page.route('**/api/auth/login', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.user.permissions = ['teaching.manage'];
    await route.fulfill({ response, json });
  });
  await login(page);
  const pattern = '**/api/trainings?*';
  await page.route(pattern, route => route.fulfill({ status: 500, json: { error: { message: 'Error de prueba' } } }));
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await expect(page.getByText(/Solo se muestran capacitaciones/)).toBeVisible();
  await expect(page.getByText('Error de prueba')).toBeVisible();
  await page.route(pattern, route => route.fulfill({ json: { data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } } }));
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('No hay capacitaciones para mostrar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nueva capacitación' })).toHaveCount(0);
});

import { participationScenarios } from './participationScenarios';
participationScenarios(login);
