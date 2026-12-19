const select = `SELECT e.*,trim(concat(u.first_name,' ',u.last_name)) AS participant_name
  FROM enrollments e JOIN users u ON u.id=e.participant_id`;

export const findEnrollment = (db, id, lock = false) => db.prepare(`${select} WHERE e.id=?${lock ? ' FOR UPDATE OF e' : ''}`).get(id);
export const findParticipantEnrollment = (db, trainingId, participantId) => db.prepare('SELECT * FROM enrollments WHERE training_id=? AND participant_id=?').get(trainingId, participantId);
export async function isActiveParticipant(db, id) {
  return Boolean(await db.prepare(`SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
    WHERE u.id=? AND u.active=1 AND r.code='participante' FOR UPDATE OF u,ur,r`).get(id));
}
export async function insertEnrollment(db, trainingId, participantId, timestamp) {
  return (await db.prepare("INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (?,?,'inscrito',?,?)").run(trainingId, participantId, timestamp, timestamp)).lastInsertRowid;
}
export const saveEnrollmentStatus = (db, id, status, timestamp) => db.prepare('UPDATE enrollments SET status=?,updated_at=? WHERE id=?').run(status, timestamp, id);

export async function listTrainingEnrollments(db, trainingId, participantId = null) {
  const rows = await db.prepare(`${select} WHERE e.training_id=?${participantId === null ? '' : ' AND e.participant_id=?'} ORDER BY u.last_name,u.first_name,e.id`)
    .all(trainingId, ...(participantId === null ? [] : [participantId]));
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  const attendance = await db.prepare(`SELECT id,enrollment_id,session_id,status FROM attendance WHERE enrollment_id IN (${ids.map(() => '?').join(',')}) ORDER BY session_id,id`).all(...ids);
  const totalSessions = (await db.prepare('SELECT COUNT(*) AS n FROM training_sessions WHERE training_id=?').get(trainingId)).n;
  return rows.map(row => {
    const marks = attendance.filter(mark => mark.enrollment_id === row.id).map(({ id, session_id, status }) => ({ id, session_id, status }));
    const attended = marks.filter(mark => ['presente', 'tardanza'].includes(mark.status)).length;
    return { ...row, attendance: marks, attendance_percentage: totalSessions ? Math.round(attended * 10000 / totalSessions) / 100 : 0, evaluation: null, certificate: null };
  });
}
