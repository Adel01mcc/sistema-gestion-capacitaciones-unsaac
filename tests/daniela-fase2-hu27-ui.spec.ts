import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { prepareMenu } from './menuFixtures';

const evidenceDir = resolve('docs/evidencias/sprint3/daniela/fase2-hu27');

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

test('HU-27 Fase 2: motivo obligatorio, reprogramación exitosa, historial persistido y capturas escritorio/móvil', async ({ page }) => {
  mkdirSync(evidenceDir, { recursive: true });
  await prepareMenu(page, 'HU27-F2', true);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Reprogramar capacitaciones', exact: true }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Reprogramar capacitaciones');

  const row = page.getByRole('row').filter({ hasText: 'Taller HU27-F2' });
  await row.getByRole('button', { name: 'Reprogramar', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-modal-escritorio.png') });

  // Validación: motivo vacío / solo espacios
  await page.getByLabel('Motivo de reprogramación').fill('   ');
  await page.getByRole('button', { name: 'Guardar fechas', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('motivo');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-error-motivo-obligatorio.png') });

  // Validación: fechas invertidas
  await page.getByLabel('Nueva fecha de inicio').fill('2027-05-20');
  await page.getByLabel('Nueva fecha de fin').fill('2027-05-10');
  await page.getByLabel('Motivo de reprogramación').fill('Prueba de fechas invertidas');
  await page.getByRole('button', { name: 'Guardar fechas', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('fecha de fin');

  // Reprogramación válida con motivo y contador actualizado
  await page.getByLabel('Nueva fecha de inicio').fill('2027-05-13');
  await page.getByLabel('Nueva fecha de fin').fill('2027-05-15');
  const reasonText = 'Reajuste operativo de sala e instructor confirmado.';
  await page.getByLabel('Motivo de reprogramación').fill(reasonText);
  await expect(page.getByRole('dialog')).toContainText(`${reasonText.length} / 500`);
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-modal-completo-escritorio.png') });

  await page.getByRole('button', { name: 'Guardar fechas', exact: true }).click();
  await expect(page.getByText('Capacitación reprogramada.', { exact: true })).toBeVisible();
  await assertNoOverflow(page, 'hu27-escritorio-exito');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-escritorio-exito.png'), fullPage: true });

  // Consultar historial persistido en escritorio
  const updatedRow = page.getByRole('row').filter({ hasText: 'Taller HU27-F2' });
  await updatedRow.getByRole('button', { name: 'Ver historial', exact: true }).click();
  await expect(page.getByRole('dialog').getByText(reasonText)).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('14 may. 2027');
  await expect(page.getByRole('dialog')).toContainText('13 may. 2027');
  await expect(page.getByRole('dialog')).toContainText('15 may. 2027');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-historial-escritorio.png') });
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

  // Verificación y capturas en móvil (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoOverflow(page, 'hu27-movil-listado');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-movil-listado.png'), fullPage: true });

  await updatedRow.getByRole('button', { name: 'Reprogramar', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await assertNoOverflow(page, 'hu27-modal-movil');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-modal-movil.png') });
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

  await updatedRow.getByRole('button', { name: 'Ver historial', exact: true }).click();
  await expect(page.getByRole('dialog').getByText(reasonText)).toBeVisible();
  await assertNoOverflow(page, 'hu27-historial-movil');
  await page.screenshot({ path: resolve(evidenceDir, 'hu27-historial-movil.png') });
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
});
