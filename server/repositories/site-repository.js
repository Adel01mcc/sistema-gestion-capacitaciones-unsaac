import { searchPattern } from '../errors.js';
import { activeEnrollmentCountSql } from './capacity-repository.js';

const hydrateSite = row => row ? { ...row, active: Boolean(row.active) } : null;

const trainingSitesJsonSql = `COALESCE((SELECT jsonb_agg(jsonb_build_object('id', st_s.id, 'name', st_s.name, 'active', (st_s.active = 1)) ORDER BY st_s.normalized_name, st_s.id)
  FROM training_sites st_link JOIN sites st_s ON st_s.id = st_link.site_id
  WHERE st_link.training_id = t.id), '[]'::jsonb)`;

export async function listSites(db, { search, active, page, pageSize }) {
  const clauses = [`normalized_name LIKE ? ESCAPE '!'`];
  const args = [searchPattern(search)];
  if (active !== undefined) {
    clauses.push('active = ?');
    args.push(Number(active));
  }
  const where = clauses.join(' AND ');
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM sites WHERE ${where}`).get(...args)).n;
  const rows = (await db.prepare(
    `SELECT id, name, active FROM sites WHERE ${where} ORDER BY normalized_name ASC, id ASC LIMIT ? OFFSET ?`,
  ).all(...args, pageSize, (page - 1) * pageSize)).map(hydrateSite);
  return { rows, total };
}

export async function findSiteById(db, id) {
  return hydrateSite(await db.prepare('SELECT id, name, active FROM sites WHERE id = ?').get(id));
}

export async function findSitesByIds(db, ids) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  return (await db.prepare(`SELECT id, name, active FROM sites WHERE id IN (${placeholders})`).all(...ids)).map(hydrateSite);
}

export async function insertSite(db, name, normalizedName, active, timestamp) {
  return hydrateSite(await db.prepare(
    `INSERT INTO sites (name, normalized_name, active, created_at, updated_at)
     VALUES (?,?,?,?,?)
     RETURNING id, name, active`,
  ).get(name, normalizedName, Number(active), timestamp, timestamp));
}

export async function replaceTrainingSites(db, trainingId, siteIds) {
  await db.prepare('DELETE FROM training_sites WHERE training_id = ?').run(trainingId);
  for (const siteId of siteIds) {
    await db.prepare('INSERT INTO training_sites (training_id, site_id) VALUES (?,?)').run(trainingId, siteId);
  }
}

export async function attachSitesToTrainings(db, rows) {
  if (!rows.length) return rows;
  const exists = await db.prepare("SELECT to_regclass('training_sites') AS rel").get();
  if (!exists?.rel) {
    return rows.map(row => ({ ...row, sites: [] }));
  }
  const ids = [...new Set(rows.map(row => row.id))];
  const placeholders = ids.map(() => '?').join(',');
  const links = await db.prepare(
    `SELECT ts.training_id, s.id, s.name, (s.active = 1) AS active
     FROM training_sites ts
     JOIN sites s ON s.id = ts.site_id
     WHERE ts.training_id IN (${placeholders})
     ORDER BY s.normalized_name ASC, s.id ASC`,
  ).all(...ids);
  const byTraining = new Map();
  for (const link of links) {
    const list = byTraining.get(link.training_id) ?? [];
    list.push({ id: link.id, name: link.name, active: Boolean(link.active) });
    byTraining.set(link.training_id, list);
  }
  return rows.map(row => ({ ...row, sites: byTraining.get(row.id) ?? [] }));
}

export async function searchTrainingsBySite(db, { site_id, status, from, to, page, pageSize }, scope) {
  const clauses = [`ts.site_id = ?`, `(${scope.where})`];
  const args = [site_id, ...scope.args];
  if (status) { clauses.push('t.status = ?'); args.push(status); }
  if (from) { clauses.push('t.start_date >= ?'); args.push(from); }
  if (to) { clauses.push('t.start_date <= ?'); args.push(to); }
  const where = clauses.join(' AND ');
  const total = (await db.prepare(
    `SELECT COUNT(*) AS total
     FROM trainings t
     JOIN training_sites ts ON ts.training_id = t.id
     WHERE ${where}`,
  ).get(...args)).total;
  const rows = await db.prepare(
    `SELECT t.*,
      s.id AS site_id,
      s.name AS site_name,
      ${trainingSitesJsonSql} AS sites,
      CASE WHEN i.id IS NULL THEN NULL ELSE TRIM(CONCAT(i.first_name, ' ', i.last_name)) END AS instructor_name,
      ${activeEnrollmentCountSql} AS enrolled_count,
      t.capacity - ${activeEnrollmentCountSql} AS available_seats
     FROM trainings t
     JOIN training_sites ts ON ts.training_id = t.id
     JOIN sites s ON s.id = ts.site_id
     LEFT JOIN users i ON i.id = t.instructor_id
     WHERE ${where}
     ORDER BY t.start_date DESC, t.id DESC
     LIMIT ? OFFSET ?`,
  ).all(...args, pageSize, (page - 1) * pageSize);
  return { rows, total };
}
