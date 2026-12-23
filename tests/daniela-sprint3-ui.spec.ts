import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { login, prepareMenu } from './menuFixtures';
import { reportCsv, type ReportRow } from '../src/danielaReportCsv';

test('HU-13 historial propio y rechazo de historia ajena', async ({ page, browser }, info) => {
  const { participant } = await prepareMenu(page, 'DAN-HISTORY', true);
  const member = await browser.newPage();
  try {
    await login(member, 'participante@demo.test');
    await member.getByRole('button', { name: 'Historial de capacitación', exact: true }).click();
    await expect(member.getByLabel('ID del trabajador')).toHaveCount(0);
    await member.getByLabel('Desde', {exact:true}).fill('2027-05-14');
    await member.getByLabel('Hasta', {exact:true}).fill('2027-05-14');
    await member.getByRole('button', {name:'Consultar', exact:true}).click();
    await expect(member.getByRole('row').filter({hasText:'Taller DAN-HISTORY'})).toContainText('Pendiente');
    expect((await member.request.get('/api/history?participant_id=' + (participant + 1))).status()).toBe(403);
    await member.screenshot({path:info.outputPath('HU13-historial-propio.png')});
  } finally { await member.close(); }
});

test('HU-14 exporta filtros aplicados y conteos reales; coordinador sin permiso', async ({ page, browser }, info) => {
  await prepareMenu(page, 'DAN-REPORT', true);
  expect((await page.request.get('/api/reports')).status()).toBe(403);
  const admin = await browser.newPage();
  try {
    await login(admin);
    await admin.getByRole('button', { name: 'Reportes consolidados', exact: true }).click();
    await admin.getByLabel('Desde', {exact:true}).fill('2027-05-14');
    await admin.getByLabel('Hasta', {exact:true}).fill('2027-05-14');
    const loaded = admin.waitForResponse(response => response.url().includes('/api/reports?') && response.url().includes('from=2027-05-14') && response.status() === 200);
    await admin.getByRole('button', {name:'Consultar',exact:true}).click();
    const response = await loaded;
    const rows: ReportRow[] = (await response.json()).data;
    expect(rows.length).toBeGreaterThan(0);
    await expect(admin.getByRole('button',{name:'Exportar CSV'})).toBeEnabled();
    const downloadPromise = admin.waitForEvent('download');
    await admin.getByRole('button',{name:'Exportar CSV'}).click();
    const download = await downloadPromise;
    const file = info.outputPath('HU14-reporte.csv');
    await download.saveAs(file);
    expect((await readFile(file,'utf8')).replace(/^\uFEFF/,'')).toBe(reportCsv(rows,{from:'2027-05-14',to:'2027-05-14'}));
    await admin.screenshot({path:info.outputPath('HU14-reportes-exportacion.png')});
  } finally { await admin.close(); }
});

test('HU-27 conserva inscripción y sesiones; rechaza intervalo incompatible', async ({ page }, info) => {
  const { id } = await prepareMenu(page, 'DAN-RESCHEDULE', true);
  const path = '/api/trainings/' + id;
  const before = (await (await page.request.get(path)).json()).data;
  await page.getByRole('button',{name:'Reprogramar capacitaciones',exact:true}).click();
  const row = page.getByRole('row').filter({hasText:'Taller DAN-RESCHEDULE'});
  await row.getByRole('button',{name:'Reprogramar',exact:true}).click();
  await page.getByLabel('Nueva fecha de inicio').fill('2027-05-15');
  await page.getByLabel('Nueva fecha de fin').fill('2027-05-15');
  await page.getByLabel('Motivo de reprogramación').fill('Prueba de intervalo incompatible con sesión');
  await page.getByRole('button',{name:'Guardar fechas'}).click();
  await expect(page.getByRole('alert')).toContainText(/sesiones/i);
  await page.getByLabel('Nueva fecha de inicio').fill('2027-05-13');
  await page.getByLabel('Nueva fecha de fin').fill('2027-05-15');
  await page.getByLabel('Motivo de reprogramación').fill('Ajuste de disponibilidad del aula');
  await page.getByRole('button',{name:'Guardar fechas'}).click();
  await expect(page.getByText('Capacitación reprogramada.',{exact:true})).toBeVisible();
  const after = (await (await page.request.get(path)).json()).data;
  expect(after.id).toBe(before.id);
  expect(after.status).toBe(before.status);
  expect(after.start_date).toBe('2027-05-13');
  expect(after.end_date).toBe('2027-05-15');
  expect(after.enrollments.map((e:{id:number})=>e.id)).toEqual(before.enrollments.map((e:{id:number})=>e.id));
  expect(after.sessions.map((e:{id:number})=>e.id)).toEqual(before.sessions.map((e:{id:number})=>e.id));
  await page.screenshot({path:info.outputPath('HU27-reprogramacion-preserva-inscritos.png')});
});

// HU-25 real contra backend y PostgreSQL aislado.
test('HU-25 real: asigna sede, consulta por sede explícita y filtra resultados reales', async ({ page }) => {
  await login(page);
  const sitesRes = await page.request.get('/api/sites?pageSize=100');
  expect(sitesRes.status()).toBe(200);
  const sites: Array<{ id: number; name: string }> = (await sitesRes.json()).data;
  expect(sites.length).toBeGreaterThanOrEqual(2);
  const [siteA, siteB] = sites;

  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva capacitación', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Código *').fill('REAL-HU25');
  await dialog.getByLabel('Título de la capacitación *').fill('Taller real sede A');
  await dialog.getByLabel('Fecha de inicio *').fill('2027-06-15');
  await dialog.getByLabel('Fecha de fin *').fill('2027-06-15');
  await dialog.getByLabel('Lugar o enlace *').fill('Aula 101');
  await dialog.getByRole('checkbox', { name: siteA.name }).check();
  await dialog.getByRole('button', { name: 'Crear capacitación', exact: true }).click();
  await expect(page.getByText('La capacitación se registró correctamente.')).toBeVisible();

  await page.getByRole('button', { name: 'Capacitaciones por sede', exact: true }).click();
  await page.getByLabel('Sede', { exact: true }).selectOption(String(siteA.id));
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Taller real sede A' })).toContainText(siteA.name);

  await page.getByLabel('Sede', { exact: true }).selectOption(String(siteB.id));
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Taller real sede A' })).toHaveCount(0);
});

test('HU-23 real: consulta trabajadores pendientes por capacitación y período sin simulación', async ({ page, browser }) => {
  await login(page);
  const trainingsRes = await page.request.get('/api/trainings?pageSize=20');
  expect(trainingsRes.status()).toBe(200);
  const demoCourse = (await trainingsRes.json()).data.find((t: { code: string }) => t.code === 'DEMO-002');
  expect(demoCourse).toBeTruthy();

  const participantSession = await browser.newPage();
  try {
    await login(participantSession, 'participante@demo.test');
    expect((await participantSession.request.get(`/api/reports/pending-workers?training_id=${demoCourse.id}&from=${demoCourse.end_date}&to=${demoCourse.end_date}`)).status()).toBe(403);
  } finally {
    await participantSession.close();
  }

  await page.getByRole('button', { name: 'Trabajadores pendientes', exact: true }).click();
  await page.getByLabel('Capacitación requerida').selectOption(String(demoCourse.id));
  await page.getByLabel('Desde', { exact: true }).fill(demoCourse.end_date);
  await page.getByLabel('Hasta', { exact: true }).fill(demoCourse.end_date);
  await page.getByRole('button', { name: 'Consultar pendientes', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Participante Demostración' })).toContainText('Sin inscripción activa');

  const outDir = resolve('docs/evidencias/sprint3/daniela/fase4-hu23');
  mkdirSync(outDir, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: resolve(outDir, 'hu23-pendientes-escritorio.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.sidebar')).not.toHaveClass(/is-open/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(outDir, 'hu23-pendientes-movil.png'), fullPage: true });
});
