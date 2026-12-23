// Los fragmentos SQL proceden únicamente de este módulo; los valores del cliente
// siempre se envían como parámetros. EXISTS evita duplicar un curso con dos sedes.
function trainingFilter(filters) {
  const clauses = ['1=1'], args = [];
  if (filters.from) { clauses.push('t.end_date>=?'); args.push(filters.from); }
  if (filters.to) { clauses.push('t.start_date<=?'); args.push(filters.to); }
  if (filters.status) { clauses.push('t.status=?'); args.push(filters.status); }
  if (filters.training_id) { clauses.push('t.id=?'); args.push(filters.training_id); }
  if (filters.instructor_id) { clauses.push('t.instructor_id=?'); args.push(filters.instructor_id); }
  if (filters.site_id) {
    clauses.push('EXISTS(SELECT 1 FROM training_sites ts WHERE ts.training_id=t.id AND ts.site_id=?)');
    args.push(filters.site_id);
  }
  return { where: clauses.join(' AND '), args };
}

export async function reportReferenceExists(db, kind, id) {
  const tables = { training: 'trainings', instructor: 'users', site: 'sites' };
  const table = tables[kind];
  if (!table) throw new TypeError('Referencia de reporte desconocida.');
  return Boolean(await db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(id));
}

// Una sola sentencia comparte snapshot para totales y página. Cada relación se
// agrega antes de unirla: sesiones x personas no multiplica notas/documentos.
export async function readReports(db, filters, { limit = filters.pageSize, offset = (filters.page - 1) * filters.pageSize } = {}) {
  const { where, args } = trainingFilter(filters);
  return db.prepare(`WITH selected_trainings AS MATERIALIZED (
      SELECT t.id,t.code,t.title,t.start_date,t.end_date,t.status,t.capacity FROM trainings t WHERE ${where}
    ), enrolled AS (
      SELECT e.training_id,COUNT(*) AS enrollments FROM enrollments e JOIN selected_trainings t ON t.id=e.training_id
      WHERE e.status='inscrito' GROUP BY e.training_id
    ), academic_enrollments AS MATERIALIZED (
      SELECT e.id,e.training_id,e.participant_id FROM enrollments e JOIN selected_trainings t ON t.id=e.training_id
      WHERE e.status='inscrito' AND t.status<>'cancelada'
    ), academic_counts AS (
      SELECT training_id,COUNT(*) AS participants FROM academic_enrollments GROUP BY training_id
    ), session_counts AS (
      SELECT s.training_id,COUNT(*) AS sessions FROM training_sessions s JOIN selected_trainings t ON t.id=s.training_id GROUP BY s.training_id
    ), attendance_counts AS (
      SELECT e.training_id,COUNT(*) FILTER(WHERE a.status IN ('presente','tardanza')) AS attended
      FROM academic_enrollments e JOIN attendance a ON a.enrollment_id=e.id
      JOIN training_sessions s ON s.id=a.session_id AND s.training_id=e.training_id GROUP BY e.training_id
    ), grade_counts AS (
      SELECT e.training_id,SUM(v.grade)::double precision AS grade_sum,COUNT(*) AS grade_count
      FROM academic_enrollments e JOIN evaluations v ON v.enrollment_id=e.id GROUP BY e.training_id
    ), certificate_counts AS (
      SELECT e.training_id,COUNT(*) AS certificates FROM certificates c JOIN enrollments e ON e.id=c.enrollment_id
      JOIN selected_trainings t ON t.id=e.training_id WHERE c.status='vigente' GROUP BY e.training_id
    ), metrics AS MATERIALIZED (
      SELECT t.id,t.code,t.title,t.start_date,t.end_date,t.status,1::bigint AS trainings,
        COALESCE(ac.participants,0)::bigint AS participants,COALESCE(e.enrollments,0)::bigint AS enrollments,
        t.capacity::bigint AS capacity,(t.capacity-COALESCE(e.enrollments,0))::bigint AS available_seats,
        (COALESCE(sc.sessions,0)*COALESCE(ac.participants,0))::bigint AS expected_attendance,
        COALESCE(a.attended,0)::bigint AS attended,COALESCE(g.grade_sum,0)::double precision AS grade_sum,
        COALESCE(g.grade_count,0)::bigint AS grade_count,COALESCE(c.certificates,0)::bigint AS certificates
      FROM selected_trainings t LEFT JOIN enrolled e ON e.training_id=t.id
      LEFT JOIN academic_counts ac ON ac.training_id=t.id LEFT JOIN session_counts sc ON sc.training_id=t.id
      LEFT JOIN attendance_counts a ON a.training_id=t.id LEFT JOIN grade_counts g ON g.training_id=t.id
      LEFT JOIN certificate_counts c ON c.training_id=t.id
    ), summary AS (
      SELECT COUNT(*) AS total_trainings,
        (SELECT COUNT(DISTINCT participant_id) FROM academic_enrollments) AS total_participants,
        COALESCE(SUM(enrollments),0)::bigint AS total_enrollments,COALESCE(SUM(capacity),0)::bigint AS total_capacity,
        COALESCE(SUM(available_seats),0)::bigint AS total_available_seats,
        COALESCE(SUM(expected_attendance),0)::bigint AS total_expected_attendance,
        COALESCE(SUM(attended),0)::bigint AS total_attended,
        COALESCE(SUM(grade_sum),0)::double precision AS total_grade_sum,
        COALESCE(SUM(grade_count),0)::bigint AS total_grade_count,
        COALESCE(SUM(certificates),0)::bigint AS total_certificates,
        COUNT(*) FILTER(WHERE status='planificada') AS count_planificada,
        COUNT(*) FILTER(WHERE status='programada') AS count_programada,
        COUNT(*) FILTER(WHERE status='en_curso') AS count_en_curso,
        COUNT(*) FILTER(WHERE status='finalizada') AS count_finalizada,
        COUNT(*) FILTER(WHERE status='cancelada') AS count_cancelada
      FROM metrics
    ) SELECT summary.*,page.* FROM summary LEFT JOIN LATERAL (
      SELECT * FROM metrics ORDER BY start_date DESC,id DESC LIMIT ? OFFSET ?
    ) page ON TRUE`).all(...args, limit, offset);
}
