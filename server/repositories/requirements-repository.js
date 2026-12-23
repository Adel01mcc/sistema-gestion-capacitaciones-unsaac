import { searchPattern } from '../errors.js';
import { MIN_ATTENDANCE, PASSING_GRADE } from '../constants.js';

const select = `SELECT r.id,r.name,r.description,r.site_id,s.name AS site_name,r.area_id,a.name AS area_name,
  r.compliance,r.period_start,r.period_end,r.active,r.created_by,r.created_at,r.updated_at,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id',t.id,'code',t.code,'title',t.title,'status',t.status,'start_date',t.start_date,'end_date',t.end_date)
    ORDER BY t.start_date DESC,t.id DESC)
    FROM requirement_trainings rt JOIN trainings t ON t.id=rt.training_id WHERE rt.requirement_id=r.id),'[]'::jsonb) AS trainings
  FROM training_requirements r
  LEFT JOIN sites s ON s.id=r.site_id
  LEFT JOIN areas a ON a.id=r.area_id`;

function hydrateRequirement(row) {
  if (!row) return null;
  const trainings = row.trainings || [];
  return { ...row, active: Boolean(row.active), training_ids: trainings.map(item => item.id), trainings };
}

export function createRequirementsRepository(db) {
  return {
    findRequirement: async (id, lock = false) => hydrateRequirement(
      await db.prepare(`${select} WHERE r.id=?${lock ? ' FOR UPDATE OF r' : ''}`).get(id),
    ),
    async searchRequirements({ active, site_id: siteId, page, pageSize }) {
      const clauses = ['1=1'], args = [];
      if (active !== undefined) { clauses.push('r.active=?'); args.push(Number(active)); }
      if (siteId !== undefined) { clauses.push('r.site_id=?'); args.push(siteId); }
      const where = clauses.join(' AND ');
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM training_requirements r WHERE ${where}`).get(...args)).n,
        rows: (await db.prepare(`${select} WHERE ${where} ORDER BY r.id DESC LIMIT ? OFFSET ?`)
          .all(...args, pageSize, (page - 1) * pageSize)).map(hydrateRequirement),
      };
    },
    async existingTrainingIds(ids) {
      if (!ids.length) return new Set();
      const rows = await db.prepare(`SELECT id FROM trainings WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
      return new Set(rows.map(row => row.id));
    },
    async insertRequirement(value, actorId, timestamp) {
      const id = Number((await db.prepare(`INSERT INTO training_requirements
        (name,description,site_id,area_id,compliance,period_start,period_end,active,created_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(value.name, value.description, value.site_id, value.area_id, value.compliance,
          value.period_start, value.period_end, Number(value.active), actorId, timestamp, timestamp)).lastInsertRowid);
      for (const trainingId of value.training_ids) {
        await db.prepare('INSERT INTO requirement_trainings (requirement_id,training_id) VALUES (?,?)').run(id, trainingId);
      }
      return id;
    },
    async updateRequirement(id, value, timestamp) {
      await db.prepare(`UPDATE training_requirements
        SET name=?,description=?,site_id=?,area_id=?,compliance=?,period_start=?,period_end=?,active=?,updated_at=?
        WHERE id=?`)
        .run(value.name, value.description, value.site_id, value.area_id, value.compliance,
          value.period_start, value.period_end, Number(value.active), timestamp, id);
      await db.prepare('DELETE FROM requirement_trainings WHERE requirement_id=?').run(id);
      for (const trainingId of value.training_ids) {
        await db.prepare('INSERT INTO requirement_trainings (requirement_id,training_id) VALUES (?,?)').run(id, trainingId);
      }
    },
    findExemption: (requirementId, workerId) => db.prepare(
      'SELECT requirement_id,worker_id,reason,granted_by,created_at,updated_at FROM requirement_exemptions WHERE requirement_id=? AND worker_id=?',
    ).get(requirementId, workerId),
    upsertExemption: (requirementId, workerId, reason, actorId, timestamp) => db.prepare(`INSERT INTO requirement_exemptions
      (requirement_id,worker_id,reason,granted_by,created_at,updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(requirement_id,worker_id) DO UPDATE SET reason=EXCLUDED.reason,granted_by=EXCLUDED.granted_by,updated_at=EXCLUDED.updated_at
      RETURNING requirement_id,worker_id,reason,granted_by,created_at,updated_at`)
      .get(requirementId, workerId, reason, actorId, timestamp, timestamp),
    deleteExemption: async (requirementId, workerId) => (
      await db.prepare('DELETE FROM requirement_exemptions WHERE requirement_id=? AND worker_id=?').run(requirementId, workerId)
    ).changes > 0,

    // Una sola sentencia SQL calcula población elegible, cumplimiento, exenciones y página en el mismo snapshot.
    async readPendingWorkers(requirement, filters) {
      const clauses = ['u.active=1'];
      const filterArgs = [];
      if (requirement.site_id !== null) { clauses.push('w.site_id=?'); filterArgs.push(requirement.site_id); }
      if (requirement.area_id !== null) { clauses.push('w.area_id=?'); filterArgs.push(requirement.area_id); }
      if (filters.site_id !== undefined) { clauses.push('w.site_id=?'); filterArgs.push(filters.site_id); }
      if (filters.area_id !== undefined) { clauses.push('w.area_id=?'); filterArgs.push(filters.area_id); }
      if (filters.search) {
        const pattern = searchPattern(filters.search);
        clauses.push("(LOWER(u.first_name) LIKE LOWER(?) ESCAPE '!' OR LOWER(u.last_name) LIKE LOWER(?) ESCAPE '!' OR LOWER(CONCAT(u.first_name,' ',u.last_name)) LIKE LOWER(?) ESCAPE '!')");
        filterArgs.push(pattern, pattern, pattern);
      }
      const where = clauses.join(' AND ');
      const offset = (filters.page - 1) * filters.pageSize;
      return db.prepare(`WITH eligible_workers AS MATERIALIZED (
          SELECT w.id,w.user_id,u.first_name,u.last_name,(u.active=1) AS active,
            w.site_id,s.name AS site_name,w.area_id,a.name AS area_name
          FROM workers w
          JOIN users u ON u.id=w.user_id
          JOIN sites s ON s.id=w.site_id
          JOIN areas a ON a.id=w.area_id
          WHERE ${where}
        ),
        eligible_enrollments AS (
          SELECT ew.id AS worker_id,e.id AS enrollment_id,t.id AS training_id,t.code AS training_code,
            t.title AS training_title,t.start_date,t.end_date,t.status AS training_status,
            (SELECT COUNT(*) FROM training_sessions ts WHERE ts.training_id=t.id) AS session_count,
            (SELECT COUNT(*) FROM attendance att WHERE att.enrollment_id=e.id) AS attendance_recorded,
            (SELECT COUNT(*) FROM attendance att WHERE att.enrollment_id=e.id AND att.status IN ('presente','tardanza')) AS present_count,
            ev.grade
          FROM eligible_workers ew
          JOIN enrollments e ON e.participant_id=ew.user_id AND e.status='inscrito'
          JOIN requirement_trainings rt ON rt.requirement_id=? AND rt.training_id=e.training_id
          JOIN trainings t ON t.id=rt.training_id
          LEFT JOIN evaluations ev ON ev.enrollment_id=e.id
          WHERE t.status<>'cancelada' AND t.end_date>=? AND t.start_date<=?
        ),
        compliant_enrollments AS (
          SELECT DISTINCT ON (ee.worker_id)
            ee.worker_id,ee.enrollment_id,ee.training_id,ee.training_code,ee.training_title,ee.start_date,ee.end_date,
            CASE WHEN ee.attendance_recorded=0 OR ee.session_count=0 THEN NULL
              ELSE ROUND((100.0*ee.present_count/ee.session_count)::numeric,2)::double precision END AS attendance_percentage,
            ee.grade
          FROM eligible_enrollments ee
          WHERE (
            ?='inscripcion'
            OR (?='asistencia' AND ee.training_status='finalizada' AND ee.session_count>0
              AND ee.attendance_recorded=ee.session_count AND (100*ee.present_count)>=(?*ee.session_count))
            OR (?='aprobacion' AND ee.training_status='finalizada' AND ee.session_count>0
              AND ee.attendance_recorded=ee.session_count AND (100*ee.present_count)>=(?*ee.session_count)
              AND ee.grade IS NOT NULL AND ee.grade>=?)
          )
          ORDER BY ee.worker_id,ee.end_date DESC,ee.enrollment_id DESC
        ),
        classified AS MATERIALIZED (
          SELECT ew.*,
            CASE WHEN ex.worker_id IS NOT NULL THEN 'exento'
              WHEN ce.worker_id IS NOT NULL THEN 'cumple'
              ELSE 'pendiente' END AS compliance_status,
            CASE WHEN ce.worker_id IS NULL THEN NULL ELSE jsonb_build_object(
              'enrollment_id',ce.enrollment_id,'training_id',ce.training_id,'training_code',ce.training_code,
              'training_title',ce.training_title,'start_date',ce.start_date,'end_date',ce.end_date,
              'attendance_percentage',ce.attendance_percentage,'grade',ce.grade) END AS fulfilled_by,
            CASE WHEN ex.worker_id IS NULL THEN NULL ELSE jsonb_build_object(
              'reason',ex.reason,'granted_by',ex.granted_by,'created_at',ex.created_at,'updated_at',ex.updated_at) END AS exemption
          FROM eligible_workers ew
          LEFT JOIN requirement_exemptions ex ON ex.requirement_id=? AND ex.worker_id=ew.id
          LEFT JOIN compliant_enrollments ce ON ce.worker_id=ew.id
        ),
        summary AS (
          SELECT COUNT(*) AS eligible,
            COUNT(*) FILTER (WHERE compliance_status='cumple') AS compliant,
            COUNT(*) FILTER (WHERE compliance_status='exento') AS exempt,
            COUNT(*) FILTER (WHERE compliance_status='pendiente') AS pending
          FROM classified
        ),
        filtered AS (
          SELECT * FROM classified WHERE (?='todos' OR compliance_status=?)
        ),
        filtered_total AS (
          SELECT COUNT(*) AS total FROM filtered
        )
        SELECT summary.*,filtered_total.total,page.*
        FROM summary
        CROSS JOIN filtered_total
        LEFT JOIN LATERAL (
          SELECT * FROM filtered ORDER BY last_name,first_name,id LIMIT ? OFFSET ?
        ) page ON TRUE`).all(
        ...filterArgs,
        requirement.id, requirement.period_start, requirement.period_end,
        requirement.compliance,
        requirement.compliance, MIN_ATTENDANCE,
        requirement.compliance, MIN_ATTENDANCE, PASSING_GRADE,
        requirement.id,
        filters.status, filters.status,
        filters.pageSize, offset,
      );
    },
  };
}
