import { HttpError, paginated } from '../errors.js';
import { TRANSITIONS } from '../constants.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { calculateAvailableSeats } from './capacity-service.js';
import { parseTrainingInput, parseTrainingQuery } from '../validation/training-validation.js';
import { findTraining, searchTrainings, isActiveInstructor, trainingCodeExists, insertTraining, saveTraining, readTrainingDashboard } from '../repositories/training-repository.js';
import { hasSessionsOutside, listTrainingSessions } from '../repositories/session-repository.js';

function accessFilter(user) {
  if (user.permissions.includes('trainings.view_all') || user.permissions.includes('trainings.manage')) return { where: '1=1', args: [] };
  if (user.permissions.includes('teaching.manage')) return { where: 't.instructor_id=?', args: [user.id] };
  // V1 aún no tiene inscripciones; el participante no obtiene datos de terceros.
  return { where: '0=1', args: [] };
}
export function getTraining(db, id, user) {
  const row = findTraining(db, id, accessFilter(user));
  if (!row) throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
  return { ...row, sessions: listTrainingSessions(db, id), enrollments: [] };
}
export function listTrainings(db, query, user) {
  const filters = parseTrainingQuery(query);
  const { rows, total } = searchTrainings(db, filters, accessFilter(user));
  return paginated(rows, total, filters.page, filters.pageSize);
}
function checkInstructor(db, id) {
  if (id !== null && !isActiveInstructor(db, id)) throw new HttpError(422, 'Seleccione un instructor activo.', { instructor_id: 'El usuario debe estar activo y tener rol instructor.' });
}
function assertCode(db, code, id = 0) {
  if (trainingCodeExists(db, code, id)) throw new HttpError(409, 'Ya existe una capacitación con ese código.', { code: 'Use otro código.' });
}
export function createTraining(db, input, user, { events } = {}) {
  const value = parseTrainingInput(input);
  if (!['planificada', 'programada'].includes(value.status)) throw new HttpError(422, 'Una capacitación nueva debe estar planificada o programada.', { status: 'Seleccione planificada o programada.' });
  const result = transaction(db, () => {
    checkInstructor(db, value.instructor_id);
    assertCode(db, value.code);
    const id = insertTraining(db, value, user.id, now());
    audit(db, user.id, 'create', 'training', id);
    const training = getTraining(db, id, user);
    const eventId = value.status === 'programada' ? events?.record('training.scheduled', training) : null;
    return { training, eventId };
  });
  if (result.eventId) events.dispatch(result.eventId);
  return result.training;
}
export function updateTraining(db, id, input, user, { events } = {}) {
  const value = parseTrainingInput(input);
  const result = transaction(db, () => {
    const current = getTraining(db, id, user);
    if (['finalizada', 'cancelada'].includes(current.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
    if (hasSessionsOutside(db, id, value)) throw new HttpError(409, 'El nuevo intervalo excluye sesiones registradas. Revise las sesiones antes de reprogramar.');
    if (value.status !== current.status && !TRANSITIONS[current.status].includes(value.status)) throw new HttpError(409, 'El cambio de estado solicitado no está permitido.', { status: 'Revise las transiciones documentadas.' });
    calculateAvailableSeats(value.capacity, current.enrolled_count);
    checkInstructor(db, value.instructor_id);
    assertCode(db, value.code, id);
    saveTraining(db, id, value, now());
    audit(db, user.id, 'update', 'training', id);
    const training = getTraining(db, id, user);
    const changed = Object.keys(value).some(key => value[key] !== current[key]);
    const type = current.status !== 'programada' && value.status === 'programada' ? 'training.scheduled' : 'training.updated';
    const eventId = changed ? events?.record(type, training) : null;
    return { training, eventId };
  });
  if (result.eventId) events.dispatch(result.eventId);
  return result.training;
}
export function dashboard(db, user) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return readTrainingDashboard(db, accessFilter(user), today, user.permissions.includes('users.manage'));
}
