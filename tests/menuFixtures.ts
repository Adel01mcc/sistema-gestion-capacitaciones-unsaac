import { expect, type Page } from '@playwright/test';
const password = 'Pruebas-ficticias-2026!';
export async function login(page: Page, email = 'admin@demo.test') {
  await page.goto('/');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
}
export async function openTraining(page: Page, code: string) {
  await page.getByRole('button', { name: 'Capacitaciones', exact: true }).click();
  await page.getByLabel('Buscar capacitaciones por título o código').fill(code);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('row').filter({ hasText: code }).getByRole('button', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Inscripciones', exact: true })).toBeVisible();
}

export async function prepareMenu(page: Page, code: string, enrolled: boolean) {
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
