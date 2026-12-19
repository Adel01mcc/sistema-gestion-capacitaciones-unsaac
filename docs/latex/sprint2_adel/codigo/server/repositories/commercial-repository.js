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
    findBrand: id => hydrateBrand(db.prepare(`SELECT ${brandColumns} FROM brands WHERE id=?`).get(id)),
    brandNameExists: (key, excludingId = 0) => Boolean(db.prepare('SELECT 1 FROM brands WHERE normalized_name=? AND id<>?').get(key, excludingId)),
    insertBrand(value, key, timestamp) {
      return Number(db.prepare('INSERT INTO brands (name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.name, key, Number(value.active), timestamp, timestamp).lastInsertRowid);
    },
    updateBrand(id, value, key, timestamp) {
      db.prepare('UPDATE brands SET name=?,normalized_name=?,active=?,updated_at=? WHERE id=?')
        .run(value.name, key, Number(value.active), timestamp, id);
    },
    searchBrands({ search, active, page, pageSize }) {
      const where = `normalized_name LIKE ? ESCAPE '\\'${active === undefined ? '' : ' AND active=?'}`;
      const args = [searchPattern(search), ...(active === undefined ? [] : [Number(active)])];
      return {
        total: db.prepare(`SELECT COUNT(*) AS n FROM brands WHERE ${where}`).get(...args).n,
        rows: db.prepare(`SELECT ${brandColumns} FROM brands WHERE ${where} ORDER BY normalized_name,id LIMIT ? OFFSET ?`)
          .all(...args, pageSize, (page - 1) * pageSize).map(hydrateBrand),
      };
    },
    findCampaign: id => db.prepare('SELECT * FROM campaigns WHERE id=?').get(id) || null,
    insertCampaign(value, timestamp) {
      return Number(db.prepare('INSERT INTO campaigns (name,start_date,end_date,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(value.name, value.start_date, value.end_date, timestamp, timestamp).lastInsertRowid);
    },
    searchCampaigns({ search, page, pageSize }) {
      const args = [searchPattern(search)];
      return {
        total: db.prepare("SELECT COUNT(*) AS n FROM campaigns WHERE name LIKE ? ESCAPE '\\'").get(...args).n,
        rows: db.prepare("SELECT * FROM campaigns WHERE name LIKE ? ESCAPE '\\' ORDER BY start_date DESC,id DESC LIMIT ? OFFSET ?")
          .all(...args, pageSize, (page - 1) * pageSize),
      };
    },
    associate(kind, id, trainingId) {
      const { table, key } = relations[kind];
      return db.prepare(`INSERT INTO ${table} (${key},training_id) VALUES (?,?) ON CONFLICT DO NOTHING`).run(id, trainingId).changes > 0;
    },
    relatedTrainings(kind, id, { page, pageSize }) {
      const { table, key } = relations[kind];
      return {
        total: db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${key}=?`).get(id).n,
        rows: db.prepare(`SELECT t.id,t.code,t.title,t.start_date,t.end_date,t.status FROM trainings t JOIN ${table} link ON link.training_id=t.id WHERE link.${key}=? ORDER BY t.start_date DESC,t.id DESC LIMIT ? OFFSET ?`)
          .all(id, pageSize, (page - 1) * pageSize),
      };
    },
  };
}
