import { HttpError, paginated } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { RESCHEDULABLE_STATUSES } from '../constants.js';
import { limaToday } from '../time.js';
import { currentActor } from '../authorization/actor.js';
import { findTraining, lockTraining } from '../repositories/training-repository.js';
import { listSessionsOutside } from '../repositories/session-repository.js';
import { insertRescheduling, saveTrainingSchedule, searchReschedulings } from '../repositories/rescheduling-repository.js';
import { parseReschedulingInput, parseReschedulingQuery } from '../validation/rescheduling-validation.js';
import { getTraining, sameSchedule, scheduleOf } from './training-service.js';

const unavailable = () => new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
const unrestricted = { where: '1=1', args: [] };

// HU-27. Política acordada en docs/evidencias/sprint3/NOTAS_REPROGRAMACION.md:
// solo estados pendientes, motivo obligatorio, sin mover sesiones automáticamente
// y sin tocar inscripciones, asistencia, instructor, cupo ni estado.
export async function rescheduleTraining(db, id, input, user, { events, today = limaToday } = {}) {
  const value = parseReschedulingInput(input);
  // SUPUESTO documentado: una reprogramación no puede iniciar en el pasado (America/Lima).
  if (value.start_date < today()) throw new HttpError(422, 'Revise los campos indicados.', { start_date: 'La nueva fecha de inicio no puede ser anterior a hoy.' });
  const result = await transaction(db, async () => {
    // El bloqueo serializa con PUT, sesiones, inscripciones y entrega de avisos.
    if (!await lockTraining(db, id)) throw unavailable();
    const actor = await currentActor(db, user, 'trainings.manage');
    const current = await getTraining(db, id, actor);
    if (!RESCHEDULABLE_STATUSES.includes(current.status)) {
      throw new HttpError(409, 'Solo se reprograman capacitaciones planificadas o programadas.', { status: `Estado actual: ${current.status}.` });
    }
    const before = scheduleOf(current), after = scheduleOf(value);
    if (sameSchedule(before, after)) throw new HttpError(422, 'Revise los campos indicados.', { start_date: 'El nuevo intervalo es idéntico al vigente.' });
    const outside = await listSessionsOutside(db, id, after);
    if (outside.length) {
      throw new HttpError(409, `El nuevo intervalo excluye ${outside.length} sesión(es) registrada(s). Ajuste las sesiones antes de reprogramar.`,
        { sessions: outside.map(session => `${session.date} ${session.start_time}-${session.end_time}`).join(', ') });
    }
    const timestamp = now();
    await saveTrainingSchedule(db, id, after, timestamp);
    const rescheduling = await insertRescheduling(db, id, before, after, actor.id, timestamp, value.reason);
    await audit(db, actor.id, 'reschedule', 'training', id);
    const training = await getTraining(db, id, actor);
    // El evento (outbox) se confirma con el cambio; el motivo no viaja en el aviso.
    const eventId = await events?.record('training.updated', training) ?? null;
    return { training, rescheduling, eventId };
  });
  if (result.eventId) await events.dispatch(result.eventId);
  return { training: result.training, rescheduling: result.rescheduling };
}

// Los motivos son internos: gestor o instructor asignado. Para el resto la
// capacitación se presenta como no disponible, sin revelar su existencia.
export async function listReschedulings(db, id, query, user) {
  const filters = parseReschedulingQuery(query);
  const training = await findTraining(db, id, unrestricted);
  const allowed = training && (user.permissions.includes('trainings.manage')
    || (user.permissions.includes('teaching.manage') && training.instructor_id === user.id));
  if (!allowed) throw unavailable();
  const { rows, total } = await searchReschedulings(db, id, filters, unrestricted);
  return paginated(rows, total, filters.page, filters.pageSize);
}
