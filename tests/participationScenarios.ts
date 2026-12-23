import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const course = {
  id: 10, code: 'QA-10', title: 'Inducción al servicio', start_date: '2027-01-21', end_date: '2027-01-22',
  start_time: '08:00', end_time: '10:30', status: 'programada', instructor_name: 'Docente de prueba',
  modality: 'presencial', location: 'Sala de práctica', capacity: 2, available_seats: 1,
};
const person = { id: 4, first_name: 'Andrea', last_name: 'Ejemplo', active: true };
const member = { id: 21, training_id: 10, participant_id: 4, participant_name: 'Andrea Ejemplo', status: 'inscrito' };
const list = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 20, total: data.length, totalPages: data.length ? 1 : 0 } });
const conflict = { status: 409, json: { error: { message: 'Conflicto de prueba' } } };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const select = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });

async function capture(page: Page, name: string) {
  if (process.env.SPRINT2_EVIDENCE) await page.screenshot({
    path: resolve('docs/evidencias/sprint2/interfaces/' + name + '.png'), animations: 'disabled',
  });
}

export function participationScenarios(login: (page: Page, email?: string) => Promise<void>) {
  async function open(page: Page, permission: string, menu: string) {
    await page.route('**/api/auth/login', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.user.permissions = permission === 'trainings.manage' ? [permission, 'people.manage'] : [permission];
      json.data.user.id = person.id;
      await route.fulfill({ response, json });
    });
    await page.route('**/api/trainings?*', route => {
      expect(route.request().url()).not.toContain('participant_id');
      return route.fulfill({ json: list(menu === 'Mis inscripciones' ? [course, { ...course, id: 11 }] :
        [{ ...course, instructor_id: person.id }]) });
    });
    await page.route('**/api/participants?*', route => route.fulfill({ json: list([person]) }));
    await page.route('**/api/users?*', route => route.fulfill({ json: list([person]) }));
    await login(page);
    await button(page, menu).click();
  }

  test('AD-64 filtros, alta y edición sin modificar identidad', async ({ page }) => {
    const sites = [{ id: 1, name: 'Centro', active: true }, { id: 2, name: 'Sur', active: true }];
    await page.route('**/api/sites?*', r => r.fulfill({ json: list(sites) }));
    await page.route('**/api/areas?*', r => {
      const site = Number(new URL(r.request().url()).searchParams.get('site_id'));
      return r.fulfill({ json: list([{ id: site + 4, site_id: site, name: site === 1 ? 'Ventas' : 'Logística', active: true }]) });
    });
    let site = 0;
    const row = () => ({ ...person, site_id: site, site_name: sites[site-1].name,
      area_id: site + 4, area_name: site === 1 ? 'Ventas' : 'Logística' });
    await page.route('**/api/workers**', async r => {
      const req = r.request();
      if (req.method() === 'GET') return r.fulfill({ json: list(site ? [row()] : []) });
      const adding = req.method() === 'POST';
      expect(req.postDataJSON()).toEqual(adding ? { user_id: 4, site_id: 1, area_id: 5 } : { site_id: 2, area_id: 6 });
      if (!adding) expect(req.url()).toMatch(/workers\/4$/);
      site = adding ? 1 : 2;
      return r.fulfill({ status: adding ? 201 : 200, json: { data: row() } });
    });
    await open(page, 'workers.manage', 'Trabajadores');
    await expect(page.getByText('Sin trabajadores')).toBeVisible();
    await button(page, 'Asignar trabajador').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Identidad').selectOption('4');
    await dialog.getByLabel('Sede').selectOption('1');
    await dialog.getByLabel('Área').selectOption('5');
    await button(page, 'Guardar asignación').click();
    await expect(page.getByRole('cell', { name: 'Ventas' })).toBeVisible();
    await button(page, 'Modificar').click();
    await dialog.getByLabel('Sede').selectOption('2');
    await expect(dialog.getByLabel('Área')).toHaveValue('0');
    await dialog.getByLabel('Área').selectOption('6');
    await capture(page, 'ad64');
    await button(page, 'Guardar asignación').click();
    await expect(page.getByRole('cell', { name: 'Logística' })).toBeVisible();
    await select(page, 'Sede').selectOption('2');
    await select(page, 'Área').selectOption('6');
    await page.getByRole('searchbox').fill('Andrea');
    const search = page.waitForRequest(r => r.url().includes('search=Andrea'));
    await button(page, 'Buscar').click();
    expect((await search).url()).toContain('site_id=2&area_id=6');
  });

  test('AD-66 conflicto sin éxito falso y actualización tras 201', async ({ page }) => {
    let attempts = 0;
    await page.route('**/api/trainings/10/enrollments**', r => {
      expect(r.request().method()).toBe('POST');
      expect(r.request().postDataJSON()).toEqual({ participant_id: 4 });
      attempts++;
      return r.fulfill(attempts === 1 ? conflict : { status: 201, json: { data: member } });
    });
    await page.route('**/api/trainings/10', r => r.fulfill({ json: { data: {
      ...course, sessions: [], enrollments: attempts === 2 ? [member] : [],
    } } }));
    await open(page, 'trainings.manage', 'Inscripciones');
    await select(page, 'Capacitación').selectOption('10');
    await select(page, 'Participante').selectOption('4');
    await button(page, 'Inscribir participante').click();
    await expect(page.getByRole('alert')).toHaveText('Conflicto de prueba');
    await expect(page.getByText(/Inscripción confirmada/)).toHaveCount(0);
    await capture(page, 'ad66');
    await button(page, 'Inscribir participante').click();
    await expect(page.getByRole('cell', { name: member.participant_name })).toBeVisible();
    await expect(page.getByText(/Inscripción confirmada/)).toBeVisible();
  });

  test('AD-68 instructor con sesión real consulta listado y detalle', async ({ page }) => {
    await login(page, 'instructor@demo.test');
    await button(page, 'Capacitaciones').click();
    await expect(page.getByText(/Solo se muestran capacitaciones/)).toBeVisible();
    await button(page, 'Ver detalle').first().click();
    await expect(page.getByRole('dialog').getByText('Inicio', { exact: true })).toBeVisible();
    await capture(page, 'ad68');
    await button(page, 'Cerrar detalle').click();
    await expect(button(page, 'Nueva capacitación')).toHaveCount(0);
  });

  test('AD-70 consulta propia, cancelación y detalle de inscripción activa', async ({ page }) => {
    await page.route('**/api/trainings/10', r => r.fulfill({ json: { data: {
      ...course, sessions: [], enrolled_count: 1, enrollments: [member],
    } } }));
    await page.route('**/api/trainings/11', r => r.fulfill({ json: { data: {
      ...course, id: 11, code: 'QA-11', title: 'Gestión comercial', sessions: [],
      enrollments: [{ ...member, id: 22, training_id: 11, status: 'cancelado' }],
    } } }));
    await open(page, 'learning.view', 'Mis inscripciones');
    await expect(page.getByText('Inscripción cancelada')).toBeVisible();
    await expect(button(page, 'Ver detalle')).toHaveCount(1);
    await capture(page, 'ad70');
    await button(page, 'Ver detalle').click();
    await expect(page.getByRole('dialog').getByText(course.location)).toBeVisible();
  });

  test('AD-70 simulado: reintenta, distingue página sin inscripción propia y pagina', async ({ page }) => {
    await login(page, 'participante@demo.test');
    const me = await (await page.request.get('/api/auth/me')).json();
    const participant = me.data.user.id;
    // Un montaje puede cancelar la primera petición. Mantener el 503 hasta el reintento explícito.
    let unavailable = true;
    await page.route('**/api/trainings?*', route => {
      const query = new URL(route.request().url()).searchParams;
      expect(query.has('participant_id')).toBe(false);
      if (unavailable) {
        return route.fulfill({ status: 503, json: { error: { message: 'Fallo temporal de consulta' } } });
      }
      const current = Number(query.get('page'));
      return route.fulfill({ json: {
        data: [{ ...course, id: current }], meta: { page: current, pageSize: 1, totalPages: 2, total: 2 },
      } });
    });
    await page.route(/\/api\/trainings\/[12]$/, route => {
      const id = Number(route.request().url().split('/').pop());
      return route.fulfill({ json: { data: { ...course, id, sessions: [],
        enrollments: [{ ...member, training_id: id, participant_id: id === 1 ? participant + 1 : participant }],
      } } });
    });
    await button(page, 'Mis inscripciones').click();
    await expect(page.getByRole('alert')).toHaveText('Fallo temporal de consulta');
    unavailable = false;
    await button(page, 'Reintentar').click();
    await expect(page.getByText('Sin inscripciones en esta página')).toBeVisible();
    await expect(button(page, 'Ver detalle')).toHaveCount(0);
    await button(page, 'Siguiente').click();
    await expect(page.getByRole('row').filter({ hasText: course.title })).toContainText('Inscrito');
    await expect(button(page, 'Siguiente')).toBeDisabled();
    await button(page, 'Anterior').click();
    await expect(page.getByText('Sin inscripciones en esta página')).toBeVisible();
  });

  test('AD-72 lote, rechazo, corrección y recarga de marcas', async ({ page }) => {
    await page.route('**/api/trainings/10', r => r.fulfill({ json: { data: { ...course,
      sessions: [{ id: 7, training_id: 10, date: course.start_date, title: 'Primera sesión' }], enrollments: [member,
      { ...member, id: 22, participant_id: 5, participant_name: 'Luis Ejemplo' },
      { ...member, id: 23, participant_id: 6, participant_name: 'Baja', status: 'cancelado' }] } } }));
    let attempts = 0;
    const mark = { id: 31, session_id: 7, enrollment_id: 21, status: 'presente' };
    const second = { id: 32, session_id: 7, enrollment_id: 22, status: 'ausente' };
    await page.route('**/api/sessions/7/attendance', r => {
      if (r.request().method() === 'GET') return r.fulfill({ json: { data: attempts === 2 ? [mark, second] : [mark] } });
      expect(r.request().method()).toBe('PUT');
      expect(r.request().postDataJSON()).toEqual({ records: [
        { enrollment_id: 21, status: 'tardanza' }, { enrollment_id: 22, status: 'ausente' },
      ] });
      if (++attempts === 1) return r.fulfill(conflict);
      mark.status = 'tardanza';
      return r.fulfill({ json: { data: [mark, second] } });
    });
    await open(page, 'teaching.manage', 'Asistencia');
    await select(page, 'Capacitación').selectOption('10');
    await select(page, 'Sesión').selectOption('7');
    const first = select(page, 'Asistencia de Andrea Ejemplo');
    await expect(first).toHaveValue('presente');
    await expect(select(page, 'Asistencia de Baja')).toHaveCount(0);
    await first.selectOption('tardanza');
    await select(page, 'Asistencia de Luis Ejemplo').selectOption('ausente');
    await button(page, 'Guardar asistencia').click();
    await expect(page.getByRole('alert')).toHaveText('Conflicto de prueba');
    await expect(page.getByText(/Marcas confirmadas/)).toHaveCount(0);
    await expect(first).toHaveValue('tardanza');
    await button(page, 'Guardar asistencia').click();
    await expect(page.getByText(/Marcas confirmadas por el servidor: 2/)).toBeVisible();
    await expect(page.getByRole('cell', { name: 'tardanza', exact: true }).first()).toBeVisible();
    await capture(page, 'ad72');
  });
}
