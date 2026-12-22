// La asistencia pendiente se conserva como null; los ceros son datos registrados.
const attendanceRows = `(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'session_id',a.session_id,'status',a.status) ORDER BY a.session_id),'[]'::jsonb) FROM attendance a WHERE a.enrollment_id=e.id)`;
const sessionCount = '(SELECT COUNT(*) FROM training_sessions s WHERE s.training_id=t.id)';
const markedCount = '(SELECT COUNT(*) FROM attendance a WHERE a.enrollment_id=e.id)';
const presentCount = "(SELECT COUNT(*) FROM attendance a WHERE a.enrollment_id=e.id AND a.status IN ('presente','tardanza'))";
const select = `SELECT e.*,TRIM(CONCAT(u.first_name,' ',u.last_name)) AS participant_name,u.email AS participant_email,
  t.title AS training_title,t.code AS training_code,t.status AS training_status,t.start_date,t.end_date,t.instructor_id,
  CASE WHEN i.id IS NULL THEN NULL ELSE TRIM(CONCAT(i.first_name,' ',i.last_name)) END AS instructor_name,
  ${attendanceRows} AS attendance,${sessionCount} AS session_count,${markedCount} AS attendance_recorded,
  CASE WHEN ${markedCount}=0 THEN NULL ELSE (100.0*${presentCount}/NULLIF(${sessionCount},0))::double precision END AS attendance_percentage,
  (SELECT jsonb_build_object('grade',v.grade,'observation',v.observation,'recorded_by',v.recorded_by,'created_at',v.created_at,'updated_at',v.updated_at) FROM evaluations v WHERE v.enrollment_id=e.id) AS evaluation,
  (SELECT jsonb_build_object('id',c.id,'code',c.code,'status',c.status,'issued_at',c.issued_at) FROM certificates c WHERE c.enrollment_id=e.id) AS certificate
  FROM enrollments e JOIN trainings t ON t.id=e.training_id JOIN users u ON u.id=e.participant_id LEFT JOIN users i ON i.id=t.instructor_id`;

export function findEnrollment(db, id, scope = { where: '1=1', args: [] }) {
  return db.prepare(`${select} WHERE e.id=? AND (${scope.where})`).get(id, ...scope.args);
}
export async function listEnrollments(db, scope, { page, pageSize }, { trainingId, participantId } = {}) {
  const clauses = [`(${scope.where})`], args = [...scope.args];
  if (trainingId !== undefined) { clauses.push('e.training_id=?'); args.push(trainingId); }
  if (participantId !== undefined) { clauses.push('e.participant_id=?'); args.push(participantId); }
  const where = clauses.join(' AND ');
  const total = (await db.prepare(`SELECT COUNT(*) AS total FROM enrollments e JOIN trainings t ON t.id=e.training_id WHERE ${where}`).get(...args)).total;
  const rows = await db.prepare(`${select} WHERE ${where} ORDER BY e.id DESC LIMIT ? OFFSET ?`).all(...args, pageSize, (page - 1) * pageSize);
  return { rows, total };
}
export function findTrainingForLearning(db, id) { return db.prepare('SELECT * FROM trainings WHERE id=?').get(id); }
export function findSession(db, id) { return db.prepare('SELECT * FROM training_sessions WHERE id=?').get(id); }
export async function isParticipant(db, id) {
  return Boolean(await db.prepare("SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.id=? AND u.active=1 AND r.code='participante' FOR UPDATE OF u").get(id));
}
export function findExistingEnrollment(db, trainingId, participantId) { return db.prepare('SELECT * FROM enrollments WHERE training_id=? AND participant_id=?').get(trainingId, participantId); }
export async function insertEnrollment(db, trainingId, participantId, timestamp) {
  const row = await db.prepare("INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (?,?,'inscrito',?,?) RETURNING id").get(trainingId, participantId, timestamp, timestamp);
  return row.id;
}
export function setEnrollmentStatus(db, id, status, timestamp) { return db.prepare('UPDATE enrollments SET status=?,updated_at=? WHERE id=?').run(status, timestamp, id); }
export function upsertAttendance(db, trainingId, sessionId, row, actorId, timestamp) {
  return db.prepare(`INSERT INTO attendance(training_id,session_id,enrollment_id,status,recorded_by,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(session_id,enrollment_id) DO UPDATE SET status=EXCLUDED.status,recorded_by=EXCLUDED.recorded_by,updated_at=EXCLUDED.updated_at
    RETURNING id,session_id,enrollment_id,status,recorded_by,updated_at`).get(trainingId, sessionId, row.enrollment_id, row.status, actorId, timestamp);
}
export function readAttendance(db, sessionId) { return db.prepare('SELECT id,session_id,enrollment_id,status,recorded_by,updated_at FROM attendance WHERE session_id=? ORDER BY enrollment_id').all(sessionId); }
export function upsertEvaluation(db, enrollmentId, value, actorId, timestamp) {
  return db.prepare(`INSERT INTO evaluations(enrollment_id,grade,observation,recorded_by,created_at,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(enrollment_id) DO UPDATE SET grade=EXCLUDED.grade,observation=EXCLUDED.observation,recorded_by=EXCLUDED.recorded_by,updated_at=EXCLUDED.updated_at
    RETURNING grade,observation,recorded_by,created_at,updated_at`).get(enrollmentId, value.grade, value.observation, actorId, timestamp, timestamp);
}
export function findCertificate(db, id) { return db.prepare('SELECT c.*,e.participant_id,e.training_id FROM certificates c JOIN enrollments e ON e.id=c.enrollment_id WHERE c.id=?').get(id); }
export function certificateForEnrollment(db, enrollmentId) { return db.prepare('SELECT id,code,status,issued_at FROM certificates WHERE enrollment_id=?').get(enrollmentId); }
export function insertCertificate(db, enrollmentId, code, actorId, timestamp, snapshot, pdf) {
  return db.prepare(`INSERT INTO certificates(enrollment_id,code,issued_by,issued_at,snapshot,pdf) VALUES (?,?,?,?,?::jsonb,?) RETURNING id,code,status,issued_at`)
    .get(enrollmentId, code, actorId, timestamp, JSON.stringify(snapshot), pdf);
}
