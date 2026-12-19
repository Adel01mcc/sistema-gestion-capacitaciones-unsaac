import { now, transaction } from '../db.js';
import { HttpError, paginated } from '../errors.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createCommercialRepository } from '../repositories/commercial-repository.js';
import { brandNameKey, parseAssociationInput, parseBrandInput, parseBrandQuery, parseCampaignInput, parseCommercialQuery } from '../validation/commercial-validation.js';
import { getTraining } from './training-service.js';
import { lockTraining } from '../repositories/training-repository.js';

export function createCommercialService(db) {
  const repository = createCommercialRepository(db);
  const assertRead = user => assertPermission(user, 'trainings.manage', 'trainings.view_all');
  const assertWrite = user => assertPermission(user, 'trainings.manage');
  async function getCatalog(kind, id, forUpdate = false) {
    const row = kind === 'brand' ? await repository.findBrand(id, forUpdate) : await repository.findCampaign(id, forUpdate);
    if (!row) throw new HttpError(404, kind === 'brand' ? 'La marca no existe.' : 'La campaña no existe.');
    return row;
  }
  async function assertUniqueBrand(name, excludingId = 0) {
    const key = brandNameKey(name);
    if (await repository.brandNameExists(key, excludingId)) throw new HttpError(409, 'Ya existe una marca con ese nombre.', { name: 'Use otro nombre.' });
    return key;
  }
  return {
    async listBrands(query, user) {
      assertRead(user);
      const filters = parseBrandQuery(query);
      const result = await repository.searchBrands({ ...filters, search: brandNameKey(filters.search) });
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    async createBrand(input, user) {
      assertWrite(user);
      const value = parseBrandInput(input);
      return transaction(db, async () => {
        const key = await assertUniqueBrand(value.name);
        const id = await repository.insertBrand(value, key, now());
        await audit(db, user.id, 'create', 'brand', id);
        return getCatalog('brand', id);
      });
    },
    async updateBrand(id, input, user) {
      assertWrite(user);
      const value = parseBrandInput(input);
      return transaction(db, async () => {
        await getCatalog('brand', id, true);
        const key = await assertUniqueBrand(value.name, id);
        await repository.updateBrand(id, value, key, now());
        await audit(db, user.id, 'update', 'brand', id);
        return getCatalog('brand', id);
      });
    },
    async listCampaigns(query, user) {
      assertRead(user);
      const filters = parseCommercialQuery(query);
      const result = await repository.searchCampaigns(filters);
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    async createCampaign(input, user) {
      assertWrite(user);
      const value = parseCampaignInput(input);
      return transaction(db, async () => {
        const id = await repository.insertCampaign(value, now());
        await audit(db, user.id, 'create', 'campaign', id);
        return getCatalog('campaign', id);
      });
    },
    async relatedTrainings(kind, id, query, user) {
      assertRead(user);
      await getCatalog(kind, id);
      const filters = parseCommercialQuery(query);
      const result = await repository.relatedTrainings(kind, id, filters);
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    async associate(kind, id, trainingId, input, user) {
      assertWrite(user);
      parseAssociationInput(input);
      return transaction(db, async () => {
        await lockTraining(db, trainingId);
        const catalog = await getCatalog(kind, id, true);
        const training = await getTraining(db, trainingId, user);
        if (['finalizada', 'cancelada'].includes(training.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
        if (kind === 'brand' && !catalog.active) throw new HttpError(422, 'Seleccione una marca activa.', { brand_id: 'La marca está inactiva.' });
        if (await repository.associate(kind, id, trainingId)) await audit(db, user.id, 'associate', kind === 'brand' ? 'training_brand' : 'training_campaign', trainingId);
        return { [`${kind}_id`]: id, training_id: trainingId };
      });
    },
  };
}
