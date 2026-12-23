import { assertPermission } from '../authorization/user-policy.js';
import { HttpError, paginated } from '../errors.js';
import { findConsolidatedReport, findPendingWorkers, trainingExistsForReport } from '../repositories/report-repository.js';
import { parsePendingWorkersQuery, parseReportQuery } from '../validation/report-validation.js';

function toReportRow(row) {
  return {
    ...row,
    trainings: Number(row.trainings),
    enrollments: Number(row.enrollments),
    evaluated: Number(row.evaluated),
    certificates: Number(row.certificates),
  };
}

export async function getConsolidatedReports(db, query) {
  const filters = parseReportQuery(query);
  const { rows, total } = await findConsolidatedReport(db, filters);
  return paginated(rows.map(toReportRow), total, filters.page, filters.pageSize);
}

export async function getPendingWorkers(db, query, user) {
  assertPermission(user, 'history.view');
  const filters = parsePendingWorkersQuery(query);
  if (!await trainingExistsForReport(db, filters.training_id)) {
    throw new HttpError(404, 'La capacitación solicitada no existe.');
  }
  const { rows, total } = await findPendingWorkers(db, filters);
  return paginated(rows, total, filters.page, filters.pageSize);
}
