import { searchPattern } from '../errors.js';

const siteColumns = 'id,name,active,created_at,updated_at';
const areaColumns = 'a.id,a.site_id,a.name,a.active,a.created_at,a.updated_at,s.name AS site_name';
// Proyección mínima de la identidad: el correo y el documento no son necesarios.
const workerSelect = `SELECT w.id,w.user_id,u.first_name,u.last_name,u.active,w.site_id,s.name AS site_name,
  w.area_id,a.name AS area_name,w.created_at,w.updated_at
  FROM workers w JOIN users u ON u.id=w.user_id JOIN sites s ON s.id=w.site_id JOIN areas a ON a.id=w.area_id`;
const flag = row => row ? { ...row, active: Boolean(row.active) } : null;
const page = ({ page, pageSize }) => [pageSize, (page - 1) * pageSize];

export function createOrganizationRepository(db) {
  return {
    findSite: async (id, lock = false) => flag(await db.prepare(`SELECT ${siteColumns} FROM sites WHERE id=?${lock ? ' FOR UPDATE' : ''}`).get(id)),
    siteNameExists: async (key, excludingId = 0) => Boolean(await db.prepare('SELECT 1 FROM sites WHERE normalized_name=? AND id<>?').get(key, excludingId)),
    async insertSite(value, key, timestamp) {
      return Number((await db.prepare('INSERT INTO sites (name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.name, key, Number(value.active), timestamp, timestamp)).lastInsertRowid);
    },
    updateSite: (id, value, key, timestamp) => db.prepare('UPDATE sites SET name=?,normalized_name=?,active=?,updated_at=? WHERE id=?')
      .run(value.name, key, Number(value.active), timestamp, id),
    async searchSites({ search, active, ...pagination }) {
      const where = `normalized_name LIKE ? ESCAPE '!'${active === undefined ? '' : ' AND active=?'}`;
      const args = [searchPattern(search.toLocaleLowerCase('es')), ...(active === undefined ? [] : [Number(active)])];
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM sites WHERE ${where}`).get(...args)).n,
        rows: (await db.prepare(`SELECT ${siteColumns} FROM sites WHERE ${where} ORDER BY normalized_name,id LIMIT ? OFFSET ?`).all(...args, ...page(pagination))).map(flag),
      };
    },

    findArea: async (id, lock = false) => flag(await db.prepare(`SELECT ${areaColumns} FROM areas a JOIN sites s ON s.id=a.site_id WHERE a.id=?${lock ? ' FOR UPDATE OF a' : ''}`).get(id)),
    areaNameExists: async (siteId, key, excludingId = 0) => Boolean(await db.prepare('SELECT 1 FROM areas WHERE site_id=? AND normalized_name=? AND id<>?').get(siteId, key, excludingId)),
    async insertArea(value, key, timestamp) {
      return Number((await db.prepare('INSERT INTO areas (site_id,name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?,?)')
        .run(value.site_id, value.name, key, Number(value.active), timestamp, timestamp)).lastInsertRowid);
    },
    updateArea: (id, value, key, timestamp) => db.prepare('UPDATE areas SET name=?,normalized_name=?,active=?,updated_at=? WHERE id=?')
      .run(value.name, key, Number(value.active), timestamp, id),
    async searchAreas({ site_id: siteId, active, ...pagination }) {
      const clauses = ['1=1'], args = [];
      if (siteId !== undefined) { clauses.push('a.site_id=?'); args.push(siteId); }
      if (active !== undefined) { clauses.push('a.active=?'); args.push(Number(active)); }
      const where = clauses.join(' AND ');
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM areas a WHERE ${where}`).get(...args)).n,
        rows: (await db.prepare(`SELECT ${areaColumns} FROM areas a JOIN sites s ON s.id=a.site_id WHERE ${where} ORDER BY s.normalized_name,a.normalized_name,a.id LIMIT ? OFFSET ?`)
          .all(...args, ...page(pagination))).map(flag),
      };
    },

    // Bloquea la identidad mientras se valida que esté activa y sin ficha previa.
    findUserForWorker: id => db.prepare('SELECT id,active FROM users WHERE id=? FOR UPDATE').get(id),
    findWorker: async id => flag(await db.prepare(`${workerSelect} WHERE w.id=?`).get(id)),
    lockWorker: id => db.prepare('SELECT id,user_id,site_id,area_id FROM workers WHERE id=? FOR UPDATE').get(id),
    workerForUser: userId => db.prepare('SELECT id FROM workers WHERE user_id=?').get(userId),
    async insertWorker(value, timestamp) {
      return Number((await db.prepare('INSERT INTO workers (user_id,site_id,area_id,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.user_id, value.site_id, value.area_id, timestamp, timestamp)).lastInsertRowid);
    },
    updateWorker: (id, value, timestamp) => db.prepare('UPDATE workers SET site_id=?,area_id=?,updated_at=? WHERE id=?')
      .run(value.site_id, value.area_id, timestamp, id),
    insertAssignment: (workerId, value, actorId, timestamp) => db.prepare('INSERT INTO worker_assignments (worker_id,site_id,area_id,changed_by,created_at) VALUES (?,?,?,?,?)')
      .run(workerId, value.site_id, value.area_id, actorId, timestamp),
    async searchWorkers({ search, site_id: siteId, area_id: areaId, ...pagination }) {
      const pattern = searchPattern(search);
      const clauses = ["(LOWER(u.first_name) LIKE LOWER(?) ESCAPE '!' OR LOWER(u.last_name) LIKE LOWER(?) ESCAPE '!' OR LOWER(CONCAT(u.first_name,' ',u.last_name)) LIKE LOWER(?) ESCAPE '!')"];
      const args = [pattern, pattern, pattern];
      if (siteId !== undefined) { clauses.push('w.site_id=?'); args.push(siteId); }
      if (areaId !== undefined) { clauses.push('w.area_id=?'); args.push(areaId); }
      const where = clauses.join(' AND ');
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM workers w JOIN users u ON u.id=w.user_id WHERE ${where}`).get(...args)).n,
        rows: (await db.prepare(`${workerSelect} WHERE ${where} ORDER BY u.last_name,u.first_name,w.id LIMIT ? OFFSET ?`).all(...args, ...page(pagination))).map(flag),
      };
    },
    async listAssignments(workerId, pagination) {
      return {
        total: (await db.prepare('SELECT COUNT(*) AS n FROM worker_assignments WHERE worker_id=?').get(workerId)).n,
        rows: await db.prepare(`SELECT h.id,h.worker_id,h.site_id,s.name AS site_name,h.area_id,a.name AS area_name,h.changed_by,h.created_at
          FROM worker_assignments h JOIN sites s ON s.id=h.site_id JOIN areas a ON a.id=h.area_id
          WHERE h.worker_id=? ORDER BY h.created_at DESC,h.id DESC LIMIT ? OFFSET ?`).all(workerId, ...page(pagination)),
      };
    },
  };
}
