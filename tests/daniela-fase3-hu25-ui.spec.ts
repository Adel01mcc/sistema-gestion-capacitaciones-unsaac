import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { login } from './menuFixtures';

const evidenceDir = resolve('docs/evidencias/sprint3/daniela/fase3-hu25');

async function assertNoOverflow(page: import('@playwright/test').Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Desbordamiento horizontal detectado en ${label}`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

test('HU-25 Fase 3: selector multisede, detalle, reporte real y evidencias escritorio/móvil', async ({ page }) => {
  mkdirSync(evidenceDir, { recursive: true });
  await login(page);

  const sites: Array<{ id: number; name: string }> = (await (await page.request.get('/api/sites?pageSize=100')).json()).data;
  expect(sites.length).toBeGreaterThanOrEqual(2);
  const [siteA, siteB] = sites;

  // 1. Alta multisede en escritorio (1440x900)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva capacitación', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Sedes asignadas')).toBeVisible();
  await dialog.getByLabel('Código *').fill('HU25-MULTI');
  await dialog.getByLabel('Estado *').selectOption('programada');
  await dialog.getByLabel('Título de la capacitación *').fill('Taller multisede real');
  await dialog.getByLabel('Fecha de inicio *').fill('2027-08-18');
  await dialog.getByLabel('Fecha de fin *').fill('2027-08-18');
  await dialog.getByLabel('Modalidad *').selectOption('hibrida');
  await dialog.getByLabel('Lugar o enlace *').fill('Sala híbrida + enlace');
  await dialog.getByRole('checkbox', { name: siteA.name }).check();
  await dialog.getByRole('checkbox', { name: siteB.name }).check();
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-selector-sedes-escritorio.png') });
  await dialog.getByRole('button', { name: 'Crear capacitación', exact: true }).click();
  await expect(page.getByText('La capacitación se registró correctamente.')).toBeVisible();

  // 2. Detalle de capacitación mostrando ambas sedes
  const row = page.getByRole('row').filter({ hasText: 'HU25-MULTI' });
  await row.getByRole('button', { name: 'Ver detalle', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText(siteA.name);
  await expect(page.getByRole('dialog')).toContainText(siteB.name);
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-detalle-capacitacion.png') });
  await page.getByRole('button', { name: 'Cerrar detalle', exact: true }).click();

  // 3. Reporte por sede en escritorio (multisede + filtros + vacío + error)
  await page.getByRole('button', { name: 'Capacitaciones por sede', exact: true }).click();

  // Error de validación al consultar sin sede
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Seleccione una sede.');
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-error-validacion.png') });

  // Multisede en reporte
  await page.getByLabel('Sede', { exact: true }).selectOption(String(siteA.id));
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  const reportRow = page.getByRole('row').filter({ hasText: 'Taller multisede real' });
  await expect(reportRow).toContainText(siteA.name);
  await expect(reportRow).toContainText(siteB.name);
  await assertNoOverflow(page, 'hu25-multisede-escritorio');
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-multisede-escritorio.png'), fullPage: true });
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-reporte-escritorio.png'), fullPage: true });

  // Filtros de estado y fechas
  await page.getByLabel('Estado').selectOption('programada');
  await page.getByLabel('Desde', { exact: true }).fill('2027-08-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2027-08-31');
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Taller multisede real' })).toBeVisible();
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-filtros.png'), fullPage: true });

  // Estado vacío con rango sin resultados
  await page.getByLabel('Desde', { exact: true }).fill('2029-01-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2029-01-31');
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sin capacitaciones' })).toBeVisible();
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-estado-vacio.png'), fullPage: true });

  // 4. Vistas en móvil (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Desde', { exact: true }).fill('');
  await page.getByLabel('Hasta', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Taller multisede real' })).toBeVisible();
  await assertNoOverflow(page, 'hu25-reporte-movil');
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-reporte-movil.png'), fullPage: true });

  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await expect(page.locator('.sidebar')).not.toHaveClass(/is-open/);
  await page.waitForTimeout(300);
  await page.getByRole('row').filter({ hasText: 'HU25-MULTI' }).getByTitle('Editar Taller multisede real').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await assertNoOverflow(page, 'hu25-selector-sedes-movil');
  await page.screenshot({ path: resolve(evidenceDir, 'hu25-selector-sedes-movil.png') });
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
});
