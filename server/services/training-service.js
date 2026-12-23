import { HttpError, paginated } from '../errors.js';
import { TRANSITIONS } from '../constants.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { calculateAvailableSeats } from './capacity-service.js';
import { parseRescheduleInput, parseTrainingInput, parseTrainingQuery } from '../validation/training-validation.js';
import { findTraining, lockTraining, searchTrainings, isActiveInstructor, trainingCodeExists, insertTraining, saveTraining, readTrainingDashboard } from '../repositories/training-repository.js';
import { hasSessionsOutside, listTrainingSessions } from '../repositories/session-repository.js';
import { insertTrainingReschedule, listTrainingReschedules } from '../repositories/training-reschedule-repository.js';
import { findSitesByIds, replaceTrainingSites } from '../repositories/site-repository.js';
import { trainingScope, resultScope } from '../authorization/learning-policy.js';
import { listTrainingEnrollments } from '../repositories/enrollment-repository.js';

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
  const { rows, total } = await searchTrainings(db, filters, trainingScope(user));
  return paginated(rows, total, filters.page, filters.pageSize);
}
async function checkInstructor(db, id) {
  if (id !== null && !await isActiveInstructor(db, id)) throw new HttpError(422, 'Seleccione un instructor activo.', { instructor_id: 'El usuario debe estar activo y tener rol instructor.' });
}
async function assertCode(db, code, id = 0) {
  if (await trainingCodeExists(db, code, id)) throw new HttpError(409, 'Ya existe una capacitación con ese código.', { code: 'Use otro código.' });
}
async function syncTrainingSites(db, trainingId, nextSiteIds, currentSiteIds = []) {
  const uniqueNext = [...nextSiteIds];
  if (uniqueNext.length) {
    const found = await findSitesByIds(db, uniqueNext);
    if (found.length !== uniqueNext.length) {
      throw new HttpError(422, 'Seleccione sedes válidas.', { site_ids: 'Una o más sedes no existen.' });
    }
    const existingSet = new Set(currentSiteIds);
    if (found.some(site => !site.active && !existingSet.has(site.id))) {
      throw new HttpError(422, 'Seleccione sedes activas.', { site_ids: 'Una o más sedes seleccionadas están inactivas.' });
    }
  }
  const sortedNext = [...uniqueNext].sort((a, b) => a - b);
  const sortedCurrent = [...currentSiteIds].sort((a, b) => a - b);
  const changed = sortedNext.length !== sortedCurrent.length
    || sortedNext.some((siteId, index) => siteId !== sortedCurrent[index]);
  if (changed) {
    await replaceTrainingSites(db, trainingId, uniqueNext);
  }
  return changed;
}
export async function createTraining(db, input, user, { events } = {}) {
  const value = parseTrainingInput(input);
  if (!['planificada', 'programada'].includes(value.status)) throw new HttpError(422, 'Una capacitación nueva debe estar planificada o programada.', { status: 'Seleccione planificada o programada.' });
  const result = await transaction(db, async () => {
    await checkInstructor(db, value.instructor_id);
    await assertCode(db, value.code);
    const id = await insertTraining(db, value, user.id, now());
    if (value.site_ids?.length) await syncTrainingSites(db, id, value.site_ids, []);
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
    const currentSiteIds = (current.sites ?? []).map(site => site.id);
    const sitesChanged = value.site_ids !== undefined
      ? await syncTrainingSites(db, id, value.site_ids, currentSiteIds)
      : false;
    const fieldsChanged = Object.keys(value).some(key => key !== 'site_ids' && value[key] !== current[key]);
    const changed = fieldsChanged || sitesChanged;
    if (changed) {
      await saveTraining(db, id, value, now());
      await audit(db, user.id, 'update', 'training', id);
    }
    const training = await getTraining(db, id, user);
    const type = current.status !== 'programada' && value.status === 'programada' ? 'training.scheduled' : 'training.updated';
    const eventId = changed ? await events?.record(type, training) : null;
    return { training, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return result.training;
}
export async function rescheduleTraining(db, id, input, user, { events } = {}) {
  const value = parseRescheduleInput(input);
  const result = await transaction(db, async () => {
    await lockTraining(db, id);
    const current = await getTraining(db, id, user);
    if (!['planificada', 'programada'].includes(current.status)) {
      throw new HttpError(409, 'Estado no reprogramable.');
    }
    if (current.start_date !== value.expected_start_date || current.end_date !== value.expected_end_date) {
      throw new HttpError(409, 'Las fechas cambiaron. Actualice la consulta.');
    }
    const changed = value.start_date !== current.start_date || value.end_date !== current.end_date;
    if (!changed) {
      return { training: current, eventId: null };
    }
    const next = {
      code: current.code,
      title: current.title,
      description: current.description,
      start_date: value.start_date,
      end_date: value.end_date,
      start_time: current.start_time,
      end_time: current.end_time,
      modality: current.modality,
      location: current.location,
      capacity: current.capacity,
      status: current.status,
      instructor_id: current.instructor_id,
      certification_enabled: current.certification_enabled,
    };
    if (await hasSessionsOutside(db, id, next)) {
      throw new HttpError(409, 'El nuevo intervalo excluye sesiones registradas. Revise las sesiones antes de reprogramar.');
    }
    const timestamp = now();
    await saveTraining(db, id, next, timestamp);
    await insertTrainingReschedule(db, {
      trainingId: id,
      previousStartDate: current.start_date,
      previousEndDate: current.end_date,
      newStartDate: value.start_date,
      newEndDate: value.end_date,
      reason: value.reason,
      rescheduledBy: user.id,
      createdAt: timestamp,
    });
    await audit(db, user.id, 'update', 'training', id);
    const training = await getTraining(db, id, user);
    const eventId = await events?.record('training.updated', training);
    return { training, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return result.training;
}
export async function getTrainingReschedules(db, id, user) {
  const row = await findTraining(db, id, trainingScope(user));
  if (!row) throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
  return listTrainingReschedules(db, id);
}
export async function dashboard(db, user) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return readTrainingDashboard(db, trainingScope(user), today, user.permissions.includes('users.manage'), resultScope(user));
}
