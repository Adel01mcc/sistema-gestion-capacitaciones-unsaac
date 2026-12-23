import { expect, test, type Page } from '@playwright/test';
import { login, openTraining, prepareMenu } from './menuFixtures';
import type { Result } from '../src/results';

const capture = (page: Page, name: string) => page.screenshot({
  path: '.verification/s3/' + name + '.png', animations: 'disabled',
});

async function mockResults(page: Page) {
  const data: Result = { enrollment_id: 0, attendance: 0, evaluation: null, certificate: null };
  await page.route(/\/api\/enrollments\/\d+\/(results|evaluation|certificate)$/, route => {
    const req = route.request();
    const [, id, resource] = req.url().match(/(\d+)\/(\w+)$/)!;
    data.enrollment_id = Number(id);
    if (resource === 'evaluation') {
      expect(req.method()).toBe('PUT');
      if (req.postDataJSON().grade === 'inválida')
        return route.fulfill({ status: 422, json: { error: { message: 'Nota rechazada' } } });
      data.evaluation = req.postDataJSON();
    }
    if (resource === 'certificate') {
      expect(req.method()).toBe('POST');
      data.certificate = { ...req.postDataJSON(), id: 81, issued_at: '2026-12-22T16:00:00Z', downloadable: false };
    }
    return route.fulfill({ json: { data } });
  });
  return data;
}

async function selectMember(page: Page, code: string) {
  await openTraining(page, code);
  await page.getByLabel('Participante inscrito', { exact: true }).selectOption({ index: 1 });
  await page.getByText('Consultar resultados', { exact: true }).click();
  await expect(page.getByText(/Nota: Pendiente/)).toBeVisible();
}

test('AD-9 simulada en curso real asignado, validación, rechazo y consulta', async ({ page, browser }) => {
  await prepareMenu(page, 'S3-NOTA', true);
  const teacher = await browser.newPage();
  try {
    await login(teacher, 'instructor@demo.test');
    await mockResults(teacher);
    await selectMember(teacher, 'S3-NOTA');
    await expect(teacher.getByText('Registrar documento')).toHaveCount(0);
    const save = teacher.getByText('Guardar evaluación');
    await save.click();
    await expect(teacher.getByText('Ingresa la nota.')).toBeVisible();
    await teacher.getByLabel('Nota', { exact: true }).fill('inválida');
    await save.click();
    await expect(teacher.getByText('Nota rechazada')).toBeVisible();
    await teacher.getByLabel('Nota', { exact: true }).fill('0');
    await teacher.getByLabel('Observación').fill('Revisar el ejercicio');
    await save.click();
    await expect(teacher.getByText('Evaluación registrada.')).toBeVisible();
    await capture(teacher, 'ad9');
    await teacher.getByText('Actualizar resultados').click();
    await expect(teacher.getByText(/Nota: 0/)).toBeVisible();
  } finally { await teacher.close(); }
});

test('AD-10 simulada sin archivo y sin permiso de evaluación', async ({ page }) => {
  const { id } = await prepareMenu(page, 'S3-DOC', true);
  const headers = { 'X-CSRF-Token': (await (await page.request.get('/api/auth/me')).json()).data.csrfToken };
  const path = '/api/trainings/' + id;
  const { code, title, start_date, end_date, start_time, end_time, modality, location, capacity, instructor_id } = (await (await page.request.get(path)).json()).data;
  for (const status of ['en_curso', 'finalizada']) {
    const data = { code, title, start_date, end_date, start_time, end_time, modality, location, capacity, instructor_id, status };
    expect((await page.request.put(path, { headers, data })).status()).toBe(200);
  }
  await mockResults(page);
  await selectMember(page, 'S3-DOC');
  await expect(page.getByText('Guardar evaluación')).toHaveCount(0);
  await page.getByLabel('Tipo de documento').selectOption('constancia');
  await page.getByText('Registrar documento').click();
  await expect(page.getByText('Documento registrado.')).toBeVisible();
  await expect(page.getByText('Sin archivo disponible.')).toBeVisible();
  await expect(page.getByText('Registrar documento')).toHaveCount(0);
  await capture(page, 'ad10');
});

test('AD-12 y AD-18 simuladas, consulta propia, reintento y descarga', async ({ page, browser }) => {
  await prepareMenu(page, 'S3-MIO', true);
  const member = await browser.newPage();
  try {
    await login(member, 'participante@demo.test');
    await member.getByRole('button', { name: 'Mis inscripciones' }).click();
    const row = member.getByRole('row').filter({ hasText: 'S3-MIO' });
    await member.setViewportSize({ width: 360, height: 800 });
    const response = member.waitForResponse(/\/api\/enrollments\/\d+\/results$/);
    await row.getByText('Consultar resultados').click();
    expect((await response).status()).toBe(200);
    await expect(row.getByText(/Nota: Pendiente/)).toBeVisible();
    await capture(member, 'movil');
    expect(await member.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await member.setViewportSize({ width: 1440, height: 900 });
    const data = await mockResults(member);
    await member.route('**/enrollments/*/results', route => route.fulfill({
      status: 403, json: { error: { message: 'Consulta denegada' } },
    }), { times: 1 });
    await row.getByText(/Reintentar consulta|Actualizar resultados/).click();
    await expect(row.getByText('Consulta denegada')).toBeVisible();
    await row.getByText('Reintentar consulta').click();
    await expect(row.getByText(/Nota: Pendiente/)).toBeVisible();
    data.evaluation = { grade: '0', observation: 'Práctica' };
    data.certificate = { id: 81, type: 'certificado', issued_at: '2026-12-22T16:00:00Z', downloadable: true };
    await row.getByText('Actualizar resultados').click();
    await expect(row.getByText(/Nota: 0/)).toBeVisible();
    await expect(row.getByText('Guardar evaluación')).toHaveCount(0);
    await capture(member, 'ad12');
    const url = '**/certificates/81/download';
    await member.route(url, route => route.fulfill({ status: 403 }), { times: 1 });
    await row.getByText('Descargar PDF').click();
    await expect(row.getByText('Acceso denegado al documento.')).toBeVisible();
    await row.getByText('Reintentar consulta').click();
    await member.route(url, route => route.fulfill({ contentType: 'application/pdf', body: 'Error' }), { times: 1 });
    await row.getByText('Descargar PDF').click();
    await expect(row.getByText(/no es un PDF válido/)).toBeVisible();
    await member.route(url, route => route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' }));
    const file = member.waitForEvent('download');
    await row.getByText('Descargar PDF').click();
    expect((await file).suggestedFilename()).toBe('certificado-81.pdf');
  } finally { await member.close(); }
});

test('AD-46 agenda real y cancelación simulada al actualizar', async ({ page }) => {
  await login(page, 'participante@demo.test');
  const dashboard = await (await page.request.get('/api/dashboard')).json();
  await page.getByRole('button', { name: 'Avisos', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Próximas capacitaciones' });
  const rows = dashboard.data.upcoming.filter((t: {status:string}) => t.status === 'programada');
  await expect(panel.locator('li')).toHaveCount(rows.length);
  if (rows.length) await expect(panel).toContainText(rows[0].title);
  else await expect(panel).toContainText('Sin alertas');
  await expect(page.getByRole('region', { name: 'Bandeja de avisos' })).toBeVisible();
  await capture(page, 'ad46');
  await page.route('**/api/dashboard', route => route.fulfill({ json: { data: {
    upcoming: [{ status: 'cancelada', title: 'Curso anulado' }],
  } } }));
  await page.getByText('Actualizar avisos').click();
  await expect(panel).toContainText('Sin alertas');
  await expect(panel).not.toContainText('Curso anulado');
});
