import { expect, test } from '@playwright/test';
import { login, prepareMenu } from './menuFixtures';

test('HU-13 real: historial propio y aislamiento de participante', async ({ page, browser }) => {
  const { participant } = await prepareMenu(page, 'INT-HIST', true);
  const member = await browser.newPage();
  try {
    await login(member, 'participante@demo.test');
    await member.getByRole('button', { name: 'Historial de capacitación', exact: true }).click();
    await expect(member.getByLabel('ID del trabajador')).toHaveCount(0);
    await member.getByLabel('Desde', { exact: true }).fill('2027-05-14');
    await member.getByLabel('Hasta', { exact: true }).fill('2027-05-14');
    await member.getByRole('button', { name: 'Consultar', exact: true }).click();
    await expect(member.getByRole('row').filter({ hasText: 'Taller INT-HIST' })).toContainText('Pendiente');
    expect((await member.request.get(`/api/history?participant_id=${participant + 1}`)).status()).toBe(403);
  } finally {
    await member.close();
  }
});

test('HU-14 real: reportes consolidados y descarga CSV desde el servidor', async ({ page, browser }) => {
  await prepareMenu(page, 'INT-REP', true);
  expect((await page.request.get('/api/reports')).status()).toBe(403);

  const admin = await browser.newPage();
  try {
    await login(admin);
    await admin.getByRole('button', { name: 'Reportes consolidados', exact: true }).click();
    await admin.getByLabel('Desde', { exact: true }).fill('2027-05-14');
    await admin.getByLabel('Hasta', { exact: true }).fill('2027-05-14');
    await admin.getByRole('button', { name: 'Consultar', exact: true }).click();
    await expect(admin.getByRole('row').filter({ hasText: 'Taller INT-REP' })).toBeVisible();

    const downloadPromise = admin.waitForEvent('download');
    await admin.getByRole('button', { name: 'Exportar CSV', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('.csv');
  } finally {
    await admin.close();
  }
});

test('HU-25 real: crea sede, asigna multisede en capacitación y consulta por sede explícita', async ({ page }) => {
  await login(page);
  const csrf = (await (await page.request.get('/api/auth/me')).json()).data.csrfToken;
  const siteA = (await (await page.request.post('/api/sites', {
    headers: { 'X-CSRF-Token': csrf },
    data: { name: 'Sede Integrada A', active: true },
  })).json()).data;
  const siteB = (await (await page.request.post('/api/sites', {
    headers: { 'X-CSRF-Token': csrf },
    data: { name: 'Sede Integrada B', active: true },
  })).json()).data;

  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva capacitación', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Código *').fill('INT-SITE-25');
  await dialog.getByLabel('Estado *').selectOption('programada');
  await dialog.getByLabel('Título de la capacitación *').fill('Curso multisede integrado');
  await dialog.getByLabel('Fecha de inicio *').fill('2027-08-20');
  await dialog.getByLabel('Fecha de fin *').fill('2027-08-20');
  await dialog.getByLabel('Lugar o enlace *').fill('Sala A/B');
  await dialog.getByRole('checkbox', { name: siteA.name }).check();
  await dialog.getByRole('checkbox', { name: siteB.name }).check();
  await dialog.getByRole('button', { name: 'Crear capacitación', exact: true }).click();
  await expect(page.getByText('La capacitación se registró correctamente.')).toBeVisible();

  await page.getByRole('button', { name: 'Capacitaciones por sede', exact: true }).click();
  await page.getByLabel('Sede', { exact: true }).selectOption(String(siteA.id));
  await page.getByRole('button', { name: 'Consultar capacitaciones', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Curso multisede integrado' })).toContainText(siteB.name);
});

test('HU-27 real: reprograma con motivo obligatorio, conserva inscripciones/sesiones y muestra historial', async ({ page }) => {
  const { id } = await prepareMenu(page, 'INT-RESCH', true);
  const before = (await (await page.request.get(`/api/trainings/${id}`)).json()).data;

  await page.getByRole('button', { name: 'Reprogramar capacitaciones', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Taller INT-RESCH' });
  await row.getByRole('button', { name: 'Reprogramar', exact: true }).click();

  await page.getByLabel('Nueva fecha de inicio').fill('2027-05-13');
  await page.getByLabel('Nueva fecha de fin').fill('2027-05-15');
  await page.getByLabel('Motivo de reprogramación').fill('Reprogramación integrada con motivo real');
  await page.getByRole('button', { name: 'Guardar fechas', exact: true }).click();
  await expect(page.getByText('Capacitación reprogramada.', { exact: true })).toBeVisible();

  const after = (await (await page.request.get(`/api/trainings/${id}`)).json()).data;
  expect(after.start_date).toBe('2027-05-13');
  expect(after.end_date).toBe('2027-05-15');
  expect(after.enrollments.map((e: { id: number }) => e.id)).toEqual(before.enrollments.map((e: { id: number }) => e.id));
  expect(after.sessions.map((s: { id: number }) => s.id)).toEqual(before.sessions.map((s: { id: number }) => s.id));

  await page.getByRole('row').filter({ hasText: 'Taller INT-RESCH' }).getByRole('button', { name: 'Ver historial', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Reprogramación integrada con motivo real');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
});

test('HU-23 real: consulta trabajadores pendientes usando /api/requirements y /api/pending-workers', async ({ page }) => {
  await login(page);
  const csrf = (await (await page.request.get('/api/auth/me')).json()).data.csrfToken;
  const headers = { 'X-CSRF-Token': csrf };

  const site = (await (await page.request.post('/api/sites', { headers, data: { name: 'Sede Req 23', active: true } })).json()).data;
  const area = (await (await page.request.post('/api/areas', { headers, data: { site_id: site.id, name: 'Área Req 23', active: true } })).json()).data;
  const participant = (await (await page.request.get('/api/participants?search=Participante')).json()).data[0];
  await page.request.post('/api/workers', { headers, data: { user_id: participant.id, site_id: site.id, area_id: area.id } });

  const training = (await (await page.request.post('/api/trainings', {
    headers,
    data: {
      code: 'INT-REQ-23',
      title: 'Curso obligatorio integrado',
      start_date: '2027-09-01',
      end_date: '2027-09-05',
      start_time: '09:00',
      end_time: '11:00',
      modality: 'presencial',
      location: 'Sala 23',
      capacity: 15,
      status: 'programada',
    },
  })).json()).data;

  const reqRes = await page.request.post('/api/requirements', {
    headers,
    data: {
      name: 'Requisito integrado HU-23',
      site_id: site.id,
      area_id: area.id,
      compliance: 'aprobacion',
      period_start: '2027-09-01',
      period_end: '2027-09-30',
      training_ids: [training.id],
      active: true,
    },
  });
  expect(reqRes.status()).toBe(201);
  const requirement = (await reqRes.json()).data;

  await page.getByRole('button', { name: 'Trabajadores pendientes', exact: true }).click();
  await page.getByLabel('Requisito de capacitación').selectOption(String(requirement.id));
  await page.getByRole('button', { name: 'Consultar pendientes', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Participante Demostración' })).toContainText('Pendiente');
});


test('HU-25 y HU-04: protege cambios de sedes antes del cierre', async ({ page }) => {
  await login(page);

  const csrf = (await (await page.request.get('/api/auth/me')).json()).data.csrfToken;
  const headers = { 'X-CSRF-Token': csrf };

  const siteResponse = await page.request.post('/api/sites', {
    headers,
    data: { name: 'Sede Control Cierre', active: true },
  });
  expect(siteResponse.status()).toBe(201);
  const site = (await siteResponse.json()).data;

  const response = await page.request.post('/api/trainings', {
    headers,
    data: {
      code: 'INT-SITE-CLOSE',
      title: 'Curso control de cierre',
      start_date: '2027-10-01',
      end_date: '2027-10-01',
      start_time: '09:00',
      end_time: '11:00',
      modality: 'presencial',
      location: 'Sala de control',
      capacity: 15,
      status: 'programada',
    },
  });

  expect(response.status()).toBe(201);
  const training = (await response.json()).data;

  const read = async () => {
    const result = await page.request.get(`/api/trainings/${training.id}`);
    expect(result.ok()).toBeTruthy();
    return (await result.json()).data;
  };

  const before = await read();

  await page.getByRole('button', {
    name: 'Capacitaciones', exact: true
  }).click();

  const edit = page.getByRole('button', {
    name: 'Editar Curso control de cierre', exact: true
  });

  await edit.click();

  const dialog = page.getByRole('dialog');
  const state = dialog.getByLabel('Estado *');
  const save = dialog.getByRole('button', {
    name: 'Guardar cambios', exact: true
  });

  await dialog.getByRole('checkbox', {
    name: site.name, exact: true
  }).check();

  await state.selectOption('cancelada');
  await save.click();

  await expect(dialog.getByText(
    'Guarda primero los cambios de sedes antes de finalizar o cancelar la capacitación.'
  )).toBeVisible();

  const blocked = await read();
  expect(blocked.status).toBe(before.status);
  expect(blocked.sites).toEqual(before.sites);

  await state.selectOption('programada');
  await save.click();
  await expect(dialog).toHaveCount(0);

  const saved = await read();
  expect(saved.status).toBe('programada');
  expect(saved.sites.map((s: { id: number }) => s.id)).toContain(site.id);

  await edit.click();
  await state.selectOption('cancelada');
  await save.click();
  await expect(dialog).toHaveCount(0);

  const closed = await read();
  expect(closed.status).toBe('cancelada');
  expect(closed.sites.map((s: { id: number }) => s.id)).toContain(site.id);
});
