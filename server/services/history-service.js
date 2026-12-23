import { HttpError, paginated } from '../errors.js';
import { transaction } from '../db.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { findHistoryIdentity, searchHistory } from '../repositories/history-repository.js';
import { parseHistoryQuery } from '../validation/history-validation.js';

export function summarizeHistoryAttendance(records) {
  const present = records.filter(record => record.status === 'presente').length;
  const late = records.filter(record => record.status === 'tardanza').length;
  const absent = records.filter(record => record.status === 'ausente').length;
  const recorded = present + late + absent;
  return {
    summary: { recorded, missing: records.length - recorded, present, late, absent },
    percentage: records.length && recorded ? Math.round((present + late) * 10000 / records.length) / 100 : null,
  };
}

function historyView(row, sessions) {
  const marks = new Map(row.attendance.map(mark => [mark.session_id, mark]));
  const attendance = sessions.map(session => ({
    id: marks.get(session.id)?.id ?? null,
    session_id: session.id, date: session.date, title: session.title,
    start_time: session.start_time, end_time: session.end_time,
    status: marks.get(session.id)?.status ?? null,
  }));
  const { summary, percentage } = summarizeHistoryAttendance(attendance);
  return {
    id: row.id, training_id: row.training_id, participant_id: row.participant_id,
    participant_name: row.participant_name, status: row.status,
    created_at: row.created_at, updated_at: row.updated_at,
    training_title: row.training_title, training_code: row.training_code,
    start_date: row.start_date, end_date: row.end_date, training_status: row.training_status,
    instructor_id: row.instructor_id, instructor_name: row.instructor_name,
    certification_enabled: row.certification_enabled,
    session_count: sessions.length, attendance_recorded: summary.recorded,
    attendance, attendance_summary: summary, attendance_percentage: percentage,
    evaluation: row.evaluation, certificate: row.certificate,
  };
}

export async function listHistory(db, query, user) {
  if (!user?.id) throw new HttpError(401, 'Inicie sesión para continuar.');
  return transaction(db, async () => {
    // Actor, total, página, sesiones y marcas pertenecen al mismo snapshot.
    // No se escribe auditoría ni se toma ningún bloqueo académico de escritura.
    await db.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const actor = await createUserRepository(db).find(user.id);
    assertPermission(actor, 'history.view', 'learning.view');
    const filters = parseHistoryQuery(query);
    const participantId = filters.participant_id ?? actor.id;
    if (participantId !== actor.id && !actor.permissions.includes('history.view')) {
      throw new HttpError(403, 'Solo puede consultar su propio historial.');
    }
    if (!await findHistoryIdentity(db, participantId)) throw new HttpError(404, 'La persona consultada no existe.');
    const { rows, total, sessions } = await searchHistory(db, filters, participantId);
    const byTraining = new Map();
    for (const session of sessions) {
      if (!byTraining.has(session.training_id)) byTraining.set(session.training_id, []);
      byTraining.get(session.training_id).push(session);
    }
    return paginated(rows.map(row => historyView(row, byTraining.get(row.training_id) || [])), total, filters.page, filters.pageSize);
  });
}
