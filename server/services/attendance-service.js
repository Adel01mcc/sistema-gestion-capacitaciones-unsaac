import { HttpError } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { lockTraining } from '../repositories/training-repository.js';
import { findSessionContext, ownActiveEnrollment, readSessionAttendance, lockSessionEnrollments, saveAttendance } from '../repositories/attendance-repository.js';
import { parseAttendanceInput } from '../validation/participation-validation.js';

async function context(db, sessionId) {
  const session = await findSessionContext(db, sessionId);
  if (!session) throw new HttpError(404, 'La sesión no existe o no está disponible para su cuenta.');
  return session;
}
const canManage = (user, session) => user.permissions.includes('trainings.manage') || (user.permissions.includes('teaching.manage') && session.instructor_id === user.id);
export async function getAttendance(db, sessionId, user) {
  const session = await context(db, sessionId);
  if (canManage(user, session)) return readSessionAttendance(db, sessionId);
  if (user.permissions.includes('learning.view') && await ownActiveEnrollment(db, session.training_id, user.id)) return readSessionAttendance(db, sessionId, user.id);
  throw new HttpError(404, 'La sesión no existe o no está disponible para su cuenta.');
}
export async function recordAttendance(db, sessionId, input, user) {
  const { records } = parseAttendanceInput(input);
  return transaction(db, async () => {
    const actor = await createUserRepository(db).find(user.id);
    assertPermission(actor, 'trainings.manage', 'teaching.manage');
    const initial = await context(db, sessionId);
    await lockTraining(db, initial.training_id);
    const session = await context(db, sessionId);
    if (!canManage(actor, session)) throw new HttpError(404, 'La sesión no existe o no está disponible para su cuenta.');
    if (['finalizada', 'cancelada'].includes(session.training_status)) throw new HttpError(409, 'La capacitación no admite cambios de asistencia.');
    const selected = await lockSessionEnrollments(db, session.training_id, records.map(record => record.enrollment_id));
    if (selected.length !== records.length || selected.some(row => row.status !== 'inscrito')) {
      throw new HttpError(422, 'Todas las inscripciones deben estar activas y pertenecer a la capacitación.', { records: 'Revise las inscripciones del lote.' });
    }
    const timestamp = now();
    for (const record of records) await saveAttendance(db, sessionId, record, actor.id, timestamp);
    await audit(db, actor.id, 'record_batch', 'session_attendance', sessionId);
    return readSessionAttendance(db, sessionId);
  });
}
