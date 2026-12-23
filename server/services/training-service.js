import { HttpError, paginated } from '../errors.js';
import { TRANSITIONS } from '../constants.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { limaToday } from '../time.js';
import { currentActor } from '../authorization/actor.js';
import { calculateAvailableSeats } from './capacity-service.js';
import { getReportsOverview } from './reports-service.js';
import { parseDashboardQuery, parseTrainingInput, parseTrainingQuery, parseTrainingSitesInput } from '../validation/training-validation.js';
import { findTraining, lockTraining, searchTrainings, isActiveInstructor, trainingCodeExists, insertTraining, saveTraining, readTrainingDashboard, listTrainingSiteIds, replaceTrainingSites } from '../repositories/training-repository.js';
import { hasSessionsOutside, listTrainingSessions } from '../repositories/session-repository.js';
import { insertRescheduling } from '../repositories/rescheduling-repository.js';
import { createOrganizationRepository } from '../repositories/organization-repository.js';
import { trainingScope, resultScope } from '../authorization/learning-policy.js';
import { listTrainingEnrollments } from '../repositories/enrollment-repository.js';

export const SCHEDULE_FIELDS = ['start_date', 'end_date', 'start_time', 'end_time'];
export const scheduleOf = value => Object.fromEntries(SCHEDULE_FIELDS.map(field => [field, value[field]]));
export const sameSchedule = (left, right) => SCHEDULE_FIELDS.every(field => left[field] === right[field]);

export async function getTraining(db, id, user) {
  const row = await findTraining(db, id, trainingScope(user));
  if (!row) throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
  const roster = user.permissions.includes('trainings.manage') || (user.permissions.includes('teaching.manage') && row.instructor_id === user.id);
  const enrollments = roster ? await listTrainingEnrollments(db, id)
    : user.permissions.includes('learning.view') ? await listTrainingEnrollments(db, id, user.id) : [];
  return { ...row, sessions: await listTrainingSessions(db, id), enrollments };
}
export async function listTrainings(db, query, user) {
  const filters = parseTrainingQuery(query);
  // HU-25: una sede inexistente no se interpreta como «todas las sedes».
  if (filters.site_id !== undefined && !await createOrganizationRepository(db).findSite(filters.site_id)) throw new HttpError(404, 'La sede no existe.');
  const { rows, total } = await searchTrainings(db, filters, trainingScope(user));
  return paginated(rows, total, filters.page, filters.pageSize);
}
async function checkInstructor(db, id) {
  if (id !== null && !await isActiveInstructor(db, id)) throw new HttpError(422, 'Seleccione un instructor activo.', { instructor_id: 'El usuario debe estar activo y tener rol instructor.' });
}
async function assertCode(db, code, id = 0) {
  if (await trainingCodeExists(db, code, id)) throw new HttpError(409, 'Ya existe una capacitación con ese código.', { code: 'Use otro código.' });
}
export async function createTraining(db, input, user, { events } = {}) {
  const value = parseTrainingInput(input);
  if (!['planificada', 'programada'].includes(value.status)) throw new HttpError(422, 'Una capacitación nueva debe estar planificada o programada.', { status: 'Seleccione planificada o programada.' });
  const result = await transaction(db, async () => {
    await checkInstructor(db, value.instructor_id);
    await assertCode(db, value.code);
    const id = await insertTraining(db, value, user.id, now());
    await audit(db, user.id, 'create', 'training', id);
    const training = await getTraining(db, id, user);
    const eventId = value.status === 'programada' ? await events?.record('training.scheduled', training) : null;
    return { training, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return result.training;
}
export async function updateTraining(db, id, input, user, { events } = {}) {
  const value = parseTrainingInput(input);
  const result = await transaction(db, async () => {
    await lockTraining(db, id);
    const current = await getTraining(db, id, user);
    if (input.certification_enabled === undefined) value.certification_enabled = current.certification_enabled;
    if (['finalizada', 'cancelada'].includes(current.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
    if (await hasSessionsOutside(db, id, value)) throw new HttpError(409, 'El nuevo intervalo excluye sesiones registradas. Revise las sesiones antes de reprogramar.');
    if (value.status !== current.status && !TRANSITIONS[current.status].includes(value.status)) throw new HttpError(409, 'El cambio de estado solicitado no está permitido.', { status: 'Revise las transiciones documentadas.' });
    calculateAvailableSeats(value.capacity, current.enrolled_count);
    await checkInstructor(db, value.instructor_id);
    await assertCode(db, value.code, id);
    const timestamp = now();
    await saveTraining(db, id, value, timestamp);
    await audit(db, user.id, 'update', 'training', id);
    // HU-27: la edición general conserva su contrato, pero deja trazabilidad del
    // cambio de intervalo con origen propio y sin fabricar un motivo.
    if (!sameSchedule(current, value)) await insertRescheduling(db, id, scheduleOf(current), scheduleOf(value), user.id, timestamp, null, 'general_edit');
    const training = await getTraining(db, id, user);
    const changed = Object.keys(value).some(key => value[key] !== current[key]);
    const type = current.status !== 'programada' && value.status === 'programada' ? 'training.scheduled' : 'training.updated';
    const eventId = changed ? await events?.record(type, training) : null;
    return { training, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return result.training;
}
// HU-25: define dónde se ejecuta la capacitación. Las sedes ya asociadas pueden
// conservarse aunque luego se desactiven; una sede nueva debe estar activa.
export async function setTrainingSites(db, id, input, user) {
  const { site_ids: siteIds } = parseTrainingSitesInput(input);
  return transaction(db, async () => {
    if (!await lockTraining(db, id)) throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
    const actor = await currentActor(db, user, 'trainings.manage');
    const current = await getTraining(db, id, actor);
    if (['finalizada', 'cancelada'].includes(current.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
    const previous = new Set(await listTrainingSiteIds(db, id));
    const organization = createOrganizationRepository(db);
    for (const siteId of siteIds) {
      const site = await organization.findSite(siteId, true);
      if (!site || (!site.active && !previous.has(siteId))) {
        throw new HttpError(422, 'Revise los campos indicados.', { site_ids: `La sede ${siteId} no existe o está inactiva.` });
      }
    }
    await replaceTrainingSites(db, id, siteIds);
    await audit(db, actor.id, 'update_sites', 'training', id);
    return getTraining(db, id, actor);
  });
}
export async function dashboard(db, user, query = {}) {
  const { include, ...reportFilters } = parseDashboardQuery(query);
  const data = await readTrainingDashboard(db, trainingScope(user), limaToday(), user.permissions.includes('users.manage'), resultScope(user));
  // HU-14: el agregado opcional usa exactamente la definición de /reports y su permiso.
  if (include === 'reports') data.reports = await getReportsOverview(db, reportFilters, user);
  return data;
}
