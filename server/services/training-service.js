import { HttpError, paginated } from '../errors.js';
import { TRANSITIONS } from '../constants.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { calculateAvailableSeats } from './capacity-service.js';
import { parseTrainingInput, parseTrainingQuery } from '../validation/training-validation.js';
import { findTraining, lockTraining, searchTrainings, isActiveInstructor, trainingCodeExists, insertTraining, saveTraining, readTrainingDashboard } from '../repositories/training-repository.js';
import { hasSessionsOutside, listTrainingSessions } from '../repositories/session-repository.js';
import { listTrainingEnrollments } from '../repositories/enrollment-repository.js';

function accessFilter(user) {
  if (user.permissions.includes('trainings.view_all') || user.permissions.includes('trainings.manage')) return { where: '1=1', args: [] };
  const parts = [], args = [];
  if (user.permissions.includes('teaching.manage')) { parts.push('t.instructor_id=?'); args.push(user.id); }
  if (user.permissions.includes('learning.view')) {
    parts.push("EXISTS(SELECT 1 FROM enrollments own WHERE own.training_id=t.id AND own.participant_id=? AND own.status='inscrito')");
    args.push(user.id);
  }
  return { where: parts.length ? parts.map(part => `(${part})`).join(' OR ') : '0=1', args,
    participantId: user.permissions.includes('learning.view') && !user.permissions.includes('teaching.manage') ? user.id : null };
}
export async function getTraining(db, id, user) {
  const row = await findTraining(db, id, accessFilter(user));
  if (!row) throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
  const roster = user.permissions.includes('trainings.manage') || (user.permissions.includes('teaching.manage') && row.instructor_id === user.id);
  const enrollments = roster ? await listTrainingEnrollments(db, id)
    : user.permissions.includes('learning.view') ? await listTrainingEnrollments(db, id, user.id) : [];
  return { ...row, sessions: await listTrainingSessions(db, id), enrollments };
}
export async function listTrainings(db, query, user) {
  const filters = parseTrainingQuery(query);
  const { rows, total } = await searchTrainings(db, filters, accessFilter(user));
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
    if (['finalizada', 'cancelada'].includes(current.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
    if (await hasSessionsOutside(db, id, value)) throw new HttpError(409, 'El nuevo intervalo excluye sesiones registradas. Revise las sesiones antes de reprogramar.');
    if (value.status !== current.status && !TRANSITIONS[current.status].includes(value.status)) throw new HttpError(409, 'El cambio de estado solicitado no está permitido.', { status: 'Revise las transiciones documentadas.' });
    calculateAvailableSeats(value.capacity, current.enrolled_count);
    await checkInstructor(db, value.instructor_id);
    await assertCode(db, value.code, id);
    await saveTraining(db, id, value, now());
    await audit(db, user.id, 'update', 'training', id);
    const training = await getTraining(db, id, user);
    const changed = Object.keys(value).some(key => value[key] !== current[key]);
    const type = current.status !== 'programada' && value.status === 'programada' ? 'training.scheduled' : 'training.updated';
    const eventId = changed ? await events?.record(type, training) : null;
    return { training, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return result.training;
}
export async function dashboard(db, user) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return readTrainingDashboard(db, accessFilter(user), today, user.permissions.includes('users.manage'));
}
