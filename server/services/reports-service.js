import { HttpError } from '../errors.js';
import { assertPermission } from '../authorization/user-policy.js';
import { TRAINING_STATUSES } from '../constants.js';
import { parseReportsQuery } from '../validation/reports-validation.js';
import { readReports, reportReferenceExists } from '../repositories/reports-repository.js';

export const REPORT_EXPORT_LIMIT = 5000;
const rounded = value => Math.round((value + Number.EPSILON) * 100) / 100;
function metrics(row, prefix = '') {
  const field = name => row[`${prefix}${name}`];
  return {
    trainings: field('trainings'), participants: field('participants'), enrollments: field('enrollments'),
    capacity: field('capacity'), available_seats: field('available_seats'),
    attendance_percentage: field('expected_attendance') ? rounded(100 * field('attended') / field('expected_attendance')) : null,
    average_grade: field('grade_count') ? rounded(field('grade_sum') / field('grade_count')) : null,
    certificates: field('certificates'),
  };
}
function projection(rows) {
  const head = rows[0];
  return {
    summary: metrics(head, 'total_'),
    by_status: TRAINING_STATUSES.map(status => ({ status, count: head[`count_${status}`] })),
    trainings: rows.filter(row => row.id !== null).map(row => ({
      id: row.id, code: row.code, title: row.title, start_date: row.start_date, end_date: row.end_date, status: row.status,
      ...metrics(row),
    })),
  };
}
async function authorizedFilters(db, query, user) {
  assertPermission(user, 'reports.view');
  const filters = parseReportsQuery(query);
  for (const [field, kind, label] of [['training_id', 'training', 'La capacitación'], ['instructor_id', 'instructor', 'El instructor'], ['site_id', 'site', 'La sede']]) {
    if (filters[field] !== undefined && !await reportReferenceExists(db, kind, filters[field])) {
      throw new HttpError(404, `${label} no existe.`);
    }
  }
  return filters;
}

export async function getReports(db, query, user) {
  const filters = await authorizedFilters(db, query, user);
  const data = projection(await readReports(db, filters));
  return { data, meta: { page: filters.page, pageSize: filters.pageSize, total: data.summary.trainings,
    totalPages: Math.ceil(data.summary.trainings / filters.pageSize) } };
}

export async function getReportsOverview(db, query, user) {
  const filters = await authorizedFilters(db, query, user);
  const { summary, by_status } = projection(await readReports(db, filters, { limit: 0, offset: 0 }));
  return { summary, by_status };
}

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Se neutralizan sólo textos; los números calculados no son entrada del usuario.
  // NFKC se usa para detectar variantes de ancho completo, sin cambiar el dato.
  if (typeof value === 'string' && /^[=+\-@]/u.test(text.normalize('NFKC').trimStart())) text = `\t'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export async function exportReportsCsv(db, query, user) {
  const filters = await authorizedFilters(db, query, user);
  const report = projection(await readReports(db, filters, { limit: REPORT_EXPORT_LIMIT + 1, offset: 0 }));
  if (report.summary.trainings > REPORT_EXPORT_LIMIT) {
    throw new HttpError(422, `La exportación admite hasta ${REPORT_EXPORT_LIMIT} capacitaciones. Reduzca el rango o los filtros.`);
  }
  const columns = ['id', 'code', 'title', 'start_date', 'end_date', 'status', 'trainings', 'participants', 'enrollments', 'capacity', 'available_seats', 'attendance_percentage', 'average_grade', 'certificates'];
  const total = { code: 'TOTAL', title: 'Total del filtro', ...report.summary };
  return [columns, ...[...report.trainings, total].map(row => columns.map(column => row[column]))]
    .map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
