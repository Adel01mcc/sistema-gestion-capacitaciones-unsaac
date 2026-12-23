import { assertPermission } from '../authorization/user-policy.js';
import { trainingScope } from '../authorization/learning-policy.js';
import { HttpError, paginated } from '../errors.js';
import * as repo from '../repositories/site-repository.js';
import { parseSiteQuery, parseTrainingsBySiteQuery, siteNameKey } from '../validation/site-validation.js';

export async function listSites(db, query, user) {
  assertPermission(user, 'trainings.manage', 'trainings.view_all', 'reports.view');
  const filters = parseSiteQuery(query);
  const { rows, total } = await repo.listSites(db, { ...filters, search: siteNameKey(filters.search) });
  return paginated(rows, total, filters.page, filters.pageSize);
}

export async function listTrainingsBySite(db, query, user) {
  assertPermission(user, 'trainings.view_all', 'reports.view');
  const filters = parseTrainingsBySiteQuery(query);
  const site = await repo.findSiteById(db, filters.site_id);
  if (!site) throw new HttpError(404, 'La sede solicitada no existe.');
  const { rows, total } = await repo.searchTrainingsBySite(db, filters, trainingScope(user));
  return paginated(rows, total, filters.page, filters.pageSize);
}
