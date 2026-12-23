import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { login, prepareMenu } from './menuFixtures';

const evidenceDir = resolve('docs/evidencias/sprint3/daniela/fase1-ui');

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

test('Fase 1 visual: pantallas de Daniela en escritorio (1440x900) y móvil (390x844)', async ({ page, browser }) => {
  mkdirSync(evidenceDir, { recursive: true });
  await prepareMenu(page, 'DAN-UI-F1', true);
  const admin = await browser.newPage();
  try {
    await login(admin);

    const views = [
      { nav: 'Historial de capacitación', file: 'hu13-historial' },
      { nav: 'Reportes consolidados', file: 'hu14-reportes' },
      { nav: 'Trabajadores pendientes', file: 'hu23-pendientes' },
      { nav: 'Capacitaciones por sede', file: 'hu25-sedes' },
      { nav: 'Reprogramar capacitaciones', file: 'hu27-reprogramar' },
    ];

    // Escritorio
    await admin.setViewportSize({ width: 1440, height: 900 });
    for (const view of views) {
      await admin.getByRole('button', { name: view.nav, exact: true }).click();
      await expect(admin.locator('.page-heading h1')).toBeVisible();
      await expect(admin.locator('.loading')).toHaveCount(0);
      await assertNoOverflow(admin, `${view.file}-escritorio`);
      await admin.screenshot({ path: resolve(evidenceDir, `${view.file}-escritorio.png`), fullPage: true });
    }

    // Modal de reprogramación en escritorio
    const row = admin.getByRole('row').filter({ hasText: 'Taller DAN-UI-F1' });
    await row.getByRole('button', { name: 'Reprogramar', exact: true }).click();
    await expect(admin.getByRole('dialog')).toBeVisible();
    await admin.screenshot({ path: resolve(evidenceDir, 'hu27-modal-escritorio.png') });
    await admin.getByRole('button', { name: 'Cancelar', exact: true }).click();

    // Móvil
    await admin.setViewportSize({ width: 390, height: 844 });
    for (const view of views) {
      await admin.getByRole('button', { name: 'Abrir menú' }).click();
      await admin.getByRole('button', { name: view.nav, exact: true }).click();
      await expect(admin.locator('.sidebar')).not.toHaveClass(/is-open/);
      await expect(admin.locator('.page-heading h1')).toBeVisible();
      await expect(admin.locator('.loading')).toHaveCount(0);
      await admin.waitForTimeout(350);
      await assertNoOverflow(admin, `${view.file}-movil`);
      await admin.screenshot({ path: resolve(evidenceDir, `${view.file}-movil.png`), fullPage: true });
    }

    // Modal de reprogramación en móvil
    const mobileRow = admin.getByRole('row').filter({ hasText: 'Taller DAN-UI-F1' });
    await mobileRow.getByRole('button', { name: 'Reprogramar', exact: true }).click();
    await expect(admin.getByRole('dialog')).toBeVisible();
    await assertNoOverflow(admin, 'hu27-modal-movil');
    await admin.screenshot({ path: resolve(evidenceDir, 'hu27-modal-movil.png') });
    await admin.getByRole('button', { name: 'Cancelar', exact: true }).click();
  } finally {
    await admin.close();
  }
});
