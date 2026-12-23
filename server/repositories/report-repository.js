import { MIN_ATTENDANCE, PASSING_GRADE } from '../constants.js';

function buildReportWhere({ from, to }) {
  const clauses = ['1=1'];
  const args = [];
  if (from) { clauses.push('t.start_date>=?'); args.push(from); }
  if (to) { clauses.push('t.start_date<=?'); args.push(to); }
  return { where: clauses.join(' AND '), args };
}

export async function findConsolidatedReport(db, { from, to, page, pageSize }) {
  const { where, args } = buildReportWhere({ from, to });
  const totalRow = await db.prepare(
    `SELECT COUNT(DISTINCT t.status) AS total FROM trainings t WHERE ${where}`,
  ).get(...args);
  const total = Number(totalRow?.total ?? 0);
  const rows = await db.prepare(
    `SELECT t.status,
      COUNT(DISTINCT t.id) AS trainings,
      COUNT(DISTINCT e.id) AS enrollments,
      COUNT(DISTINCT v.enrollment_id) AS evaluated,
      COUNT(DISTINCT c.id) AS certificates
    FROM trainings t
    LEFT JOIN enrollments e ON e.training_id=t.id AND e.status='inscrito'
    LEFT JOIN evaluations v ON v.enrollment_id=e.id
    LEFT JOIN certificates c ON c.enrollment_id=e.id AND c.status='vigente'
    WHERE ${where}
    GROUP BY t.status
    ORDER BY t.status
    LIMIT ? OFFSET ?`,
  ).all(...args, pageSize, (page - 1) * pageSize);
  return { rows, total };
}

export async function trainingExistsForReport(db, trainingId) {
  return Boolean(await db.prepare('SELECT 1 FROM trainings WHERE id = ?').get(trainingId));
}

// Reglas provisionales HU-23: trabajadores activos, obligatoriedad por sede/área,
// período por fecha de finalización (t.end_date) y aprobación por asistencia + nota.
export async function findPendingWorkers(db, { training_id, from, to, page, pageSize }) {
  const sessionCountSql = '(SELECT COUNT(*) FROM training_sessions ts WHERE ts.training_id = t.id)';
  const markedCountSql = '(SELECT COUNT(*) FROM attendance att WHERE att.enrollment_id = e.id)';
  const presentCountSql = "(SELECT COUNT(*) FROM attendance att WHERE att.enrollment_id = e.id AND att.status IN ('presente', 'tardanza'))";
  const evalGradeSql = '(SELECT v.grade FROM evaluations v WHERE v.enrollment_id = e.id)';

  const fromWhereSql = `
    FROM training_mandatory_targets mt
    JOIN trainings t ON t.id = mt.training_id
    JOIN workers w ON w.site_id = mt.site_id AND w.area_id = mt.area_id AND w.active = 1
    JOIN users u ON u.id = w.user_id AND u.active = 1
    JOIN sites s ON s.id = w.site_id AND s.active = 1
    JOIN areas a ON a.id = w.area_id AND a.site_id = w.site_id AND a.active = 1
    LEFT JOIN enrollments e ON e.training_id = t.id AND e.participant_id = u.id AND e.status = 'inscrito'
    WHERE mt.training_id = ?
      AND t.status <> 'cancelada'
      AND t.end_date >= ?
      AND t.end_date <= ?
      AND NOT (
        e.id IS NOT NULL
        AND ${sessionCountSql} > 0
        AND ${markedCountSql} = ${sessionCountSql}
        AND (100.0 * ${presentCountSql} / NULLIF(${sessionCountSql}, 0)) >= ?
        AND ${evalGradeSql} IS NOT NULL
        AND ${evalGradeSql} >= ?
      )`;

  const args = [training_id, from, to, MIN_ATTENDANCE, PASSING_GRADE];
  const totalRow = await db.prepare(`SELECT COUNT(*) AS total ${fromWhereSql}`).get(...args);
  const total = Number(totalRow?.total ?? 0);

  const rows = await db.prepare(
    `SELECT w.id,
      t.id AS training_id,
      u.first_name,
      u.last_name,
      s.name AS site_name,
      a.name AS area_name,
      CASE
        WHEN e.id IS NULL THEN 'Sin inscripción activa'
        WHEN ${sessionCountSql} = 0 OR ${markedCountSql} < ${sessionCountSql} THEN 'Asistencia incompleta'
        WHEN (100.0 * ${presentCountSql} / NULLIF(${sessionCountSql}, 0)) < ? THEN 'Asistencia insuficiente (< 80 %)'
        WHEN ${evalGradeSql} IS NULL THEN 'Evaluación pendiente'
        ELSE 'Nota aprobatoria pendiente (< 14)'
      END AS reason
    ${fromWhereSql}
    ORDER BY u.last_name ASC, u.first_name ASC, w.id ASC
    LIMIT ? OFFSET ?`,
  ).all(MIN_ATTENDANCE, ...args, pageSize, (page - 1) * pageSize);

  return { rows, total };
}
