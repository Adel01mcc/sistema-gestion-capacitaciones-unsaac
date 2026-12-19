import { searchPattern } from '../errors.js';

const brandColumns = 'id,name,active,created_at,updated_at';
const hydrateBrand = row => row ? { ...row, active: Boolean(row.active) } : null;

export function createCommercialRepository(db) {
  // Los nombres SQL vienen exclusivamente de este mapa cerrado del servidor.
  const relations = {
    brand: { table: 'training_brands', key: 'brand_id' },
    campaign: { table: 'training_campaigns', key: 'campaign_id' },
  };
  return {
    findBrand: async (id, forUpdate = false) => hydrateBrand(await db.prepare(`SELECT ${brandColumns} FROM brands WHERE id=?${forUpdate ? ' FOR UPDATE' : ''}`).get(id)),
    brandNameExists: async (key, excludingId = 0) => Boolean(await db.prepare('SELECT 1 FROM brands WHERE normalized_name=? AND id<>?').get(key, excludingId)),
    async insertBrand(value, key, timestamp) {
      const result = await db.prepare('INSERT INTO brands (name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.name, key, Number(value.active), timestamp, timestamp);
      return Number(result.lastInsertRowid);
    },
    async updateBrand(id, value, key, timestamp) {
      await db.prepare('UPDATE brands SET name=?,normalized_name=?,active=?,updated_at=? WHERE id=?')
        .run(value.name, key, Number(value.active), timestamp, id);
    },
    async searchBrands({ search, active, page, pageSize }) {
      const where = `normalized_name LIKE ? ESCAPE '!'${active === undefined ? '' : ' AND active=?'}`;
      const args = [searchPattern(search), ...(active === undefined ? [] : [Number(active)])];
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM brands WHERE ${where}`).get(...args)).n,
        rows: (await db.prepare(`SELECT ${brandColumns} FROM brands WHERE ${where} ORDER BY normalized_name,id LIMIT ? OFFSET ?`)
          .all(...args, pageSize, (page - 1) * pageSize)).map(hydrateBrand),
      };
    },
    findCampaign: async (id, forUpdate = false) => await db.prepare(`SELECT * FROM campaigns WHERE id=?${forUpdate ? ' FOR UPDATE' : ''}`).get(id) || null,
    async insertCampaign(value, timestamp) {
      const result = await db.prepare('INSERT INTO campaigns (name,start_date,end_date,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.name, value.start_date, value.end_date, timestamp, timestamp);
      return Number(result.lastInsertRowid);
    },
    async searchCampaigns({ search, page, pageSize }) {
      const args = [searchPattern(search)];
      return {
        total: (await db.prepare("SELECT COUNT(*) AS n FROM campaigns WHERE LOWER(name) LIKE LOWER(?) ESCAPE '!'").get(...args)).n,
        rows: await db.prepare("SELECT * FROM campaigns WHERE LOWER(name) LIKE LOWER(?) ESCAPE '!' ORDER BY start_date DESC,id DESC LIMIT ? OFFSET ?")
          .all(...args, pageSize, (page - 1) * pageSize),
      };
    },
    async associate(kind, id, trainingId) {
      const { table, key } = relations[kind];
      // El servicio bloquea capacitación y catálogo antes de consultar el par.
      // INSERT normal conserva errores de FK/CHECK; no se silencian conflictos.
      if (await db.prepare(`SELECT 1 FROM ${table} WHERE ${key}=? AND training_id=?`).get(id, trainingId)) return false;
      await db.prepare(`INSERT INTO ${table} (${key},training_id) VALUES (?,?)`).run(id, trainingId);
      return true;
    },
    async relatedTrainings(kind, id, { page, pageSize }) {
      const { table, key } = relations[kind];
      return {
        total: (await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${key}=?`).get(id)).n,
        rows: await db.prepare(`SELECT t.id,t.code,t.title,t.start_date,t.end_date,t.status FROM trainings t JOIN ${table} link ON link.training_id=t.id WHERE link.${key}=? ORDER BY t.start_date DESC,t.id DESC LIMIT ? OFFSET ?`)
          .all(id, pageSize, (page - 1) * pageSize),
      };
    },
  };
}
