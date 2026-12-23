import { listEnrollments } from './learning-repository.js';

// La identidad histórica no depende de conservar el rol o estado activo actual.
export const findHistoryIdentity = (db, id) => db.prepare('SELECT id FROM users WHERE id=?').get(id);

export async function searchHistory(db, filters, participantId) {
  const clauses = ['e.participant_id=?'], args = [participantId];
  if (filters.from) { clauses.push('t.end_date>=?'); args.push(filters.from); }
  if (filters.to) { clauses.push('t.start_date<=?'); args.push(filters.to); }
  if (filters.status) { clauses.push('t.status=?'); args.push(filters.status); }
  // Reutiliza evaluaciones, certificados y asistencia de Franshesco sin unir
  // filas que multipliquen las inscripciones ni cargar PDF/snapshots privados.
  const result = await listEnrollments(db, { where: clauses.join(' AND '), args }, filters);
  const ids = [...new Set(result.rows.map(row => row.training_id))];
  const sessions = ids.length ? await db.prepare(`SELECT id,training_id,date,title,start_time,end_time FROM training_sessions
    WHERE training_id IN (${ids.map(() => '?').join(',')}) ORDER BY date,start_time,id`).all(...ids) : [];
  return { ...result, sessions };
}
