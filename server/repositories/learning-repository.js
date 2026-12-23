// La asistencia pendiente se conserva como null; los ceros son datos registrados.
const attendanceRows = `(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'session_id',a.session_id,'status',a.status) ORDER BY a.session_id),'[]'::jsonb) FROM attendance a WHERE a.enrollment_id=e.id)`;
const sessionCount = '(SELECT COUNT(*) FROM training_sessions s WHERE s.training_id=t.id)';
const markedCount = '(SELECT COUNT(*) FROM attendance a WHERE a.enrollment_id=e.id)';
const presentCount = "(SELECT COUNT(*) FROM attendance a WHERE a.enrollment_id=e.id AND a.status IN ('presente','tardanza'))";
const select = `SELECT e.*,TRIM(CONCAT(u.first_name,' ',u.last_name)) AS participant_name,t.certification_enabled,
  t.title AS training_title,t.code AS training_code,t.status AS training_status,t.start_date,t.end_date,t.instructor_id,
  CASE WHEN i.id IS NULL THEN NULL ELSE TRIM(CONCAT(i.first_name,' ',i.last_name)) END AS instructor_name,
  ${attendanceRows} AS attendance,${sessionCount} AS session_count,${markedCount} AS attendance_recorded,
  CASE WHEN ${markedCount}=0 THEN NULL ELSE (100.0*${presentCount}/NULLIF(${sessionCount},0))::double precision END AS attendance_percentage,
  (SELECT jsonb_build_object('grade',v.grade,'observation',v.observation,'recorded_by',v.recorded_by,'created_at',v.created_at,'updated_at',v.updated_at) FROM evaluations v WHERE v.enrollment_id=e.id) AS evaluation,
  (SELECT jsonb_build_object('id',c.id,'type',c.type,'code',c.code,'status',c.status,'issued_at',c.issued_at) FROM certificates c WHERE c.enrollment_id=e.id) AS certificate
  FROM enrollments e JOIN trainings t ON t.id=e.training_id JOIN users u ON u.id=e.participant_id LEFT JOIN users i ON i.id=t.instructor_id`;

export function findEnrollment(db, id, scope = { where: '1=1', args: [] }) {
  return db.prepare(`${select} WHERE e.id=? AND (${scope.where})`).get(id, ...scope.args);
}
export async function listEnrollments(db, scope, { page, pageSize, from, to }, { trainingId, participantId } = {}) {
  const clauses = [`(${scope.where})`], args = [...scope.args];
  if (trainingId !== undefined) { clauses.push('e.training_id=?'); args.push(trainingId); }
  if (participantId !== undefined) { clauses.push('e.participant_id=?'); args.push(participantId); }
  if (from) { clauses.push('t.start_date>=?'); args.push(from); }
  if (to) { clauses.push('t.start_date<=?'); args.push(to); }
  const where = clauses.join(' AND ');
  const total = (await db.prepare(`SELECT COUNT(*) AS total FROM enrollments e JOIN trainings t ON t.id=e.training_id WHERE ${where}`).get(...args)).total;
  const rows = await db.prepare(`${select} WHERE ${where} ORDER BY e.id DESC LIMIT ? OFFSET ?`).all(...args, pageSize, (page - 1) * pageSize);
  return { rows, total };
}
export function findTrainingForLearning(db, id) { return db.prepare('SELECT * FROM trainings WHERE id=?').get(id); }
export function upsertEvaluation(db, enrollmentId, value, actorId, timestamp) {
  return db.prepare(`INSERT INTO evaluations(enrollment_id,grade,observation,recorded_by,created_at,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(enrollment_id) DO UPDATE SET grade=EXCLUDED.grade,observation=EXCLUDED.observation,recorded_by=EXCLUDED.recorded_by,updated_at=EXCLUDED.updated_at
    RETURNING grade,observation,recorded_by,created_at,updated_at`).get(enrollmentId, value.grade, value.observation, actorId, timestamp, timestamp);
}
export function findCertificate(db, id) { return db.prepare('SELECT c.*,e.participant_id,e.training_id FROM certificates c JOIN enrollments e ON e.id=c.enrollment_id WHERE c.id=?').get(id); }
export function insertCertificate(db, enrollmentId, code, actorId, timestamp, snapshot, pdf) {
  return db.prepare(`INSERT INTO certificates(enrollment_id,code,type,issued_by,issued_at,snapshot,pdf) VALUES (?,?,?,?,?,?::jsonb,?) RETURNING id,type,code,status,issued_at`)
    .get(enrollmentId, code, snapshot.type, actorId, timestamp, JSON.stringify(snapshot), pdf);
}
