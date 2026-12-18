import { now, transaction } from '../db.js';
import { HttpError, paginated } from '../errors.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createCommercialRepository } from '../repositories/commercial-repository.js';
import { brandNameKey, parseAssociationInput, parseBrandInput, parseBrandQuery, parseCampaignInput, parseCommercialQuery } from '../validation/commercial-validation.js';
import { getTraining } from './training-service.js';

export function createCommercialService(db) {
  const repository = createCommercialRepository(db);
  const assertRead = user => assertPermission(user, 'trainings.manage', 'trainings.view_all');
  const assertWrite = user => assertPermission(user, 'trainings.manage');
  function getCatalog(kind, id) {
    const row = kind === 'brand' ? repository.findBrand(id) : repository.findCampaign(id);
    if (!row) throw new HttpError(404, kind === 'brand' ? 'La marca no existe.' : 'La campaña no existe.');
    return row;
  }
  function assertUniqueBrand(name, excludingId = 0) {
    const key = brandNameKey(name);
    if (repository.brandNameExists(key, excludingId)) throw new HttpError(409, 'Ya existe una marca con ese nombre.', { name: 'Use otro nombre.' });
    return key;
  }
  return {
    listBrands(query, user) {
      assertRead(user);
      const filters = parseBrandQuery(query);
      const result = repository.searchBrands({ ...filters, search: brandNameKey(filters.search) });
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    createBrand(input, user) {
      assertWrite(user);
      const value = parseBrandInput(input);
      return transaction(db, () => {
        const key = assertUniqueBrand(value.name);
        const id = repository.insertBrand(value, key, now());
        audit(db, user.id, 'create', 'brand', id);
        return getCatalog('brand', id);
      });
    },
    updateBrand(id, input, user) {
      assertWrite(user);
      const value = parseBrandInput(input);
      return transaction(db, () => {
        getCatalog('brand', id);
        const key = assertUniqueBrand(value.name, id);
        repository.updateBrand(id, value, key, now());
        audit(db, user.id, 'update', 'brand', id);
        return getCatalog('brand', id);
      });
    },
    listCampaigns(query, user) {
      assertRead(user);
      const filters = parseCommercialQuery(query);
      const result = repository.searchCampaigns(filters);
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    createCampaign(input, user) {
      assertWrite(user);
      const value = parseCampaignInput(input);
      return transaction(db, () => {
        const id = repository.insertCampaign(value, now());
        audit(db, user.id, 'create', 'campaign', id);
        return getCatalog('campaign', id);
      });
    },
    relatedTrainings(kind, id, query, user) {
      assertRead(user);
      getCatalog(kind, id);
      const filters = parseCommercialQuery(query);
      const result = repository.relatedTrainings(kind, id, filters);
      return paginated(result.rows, result.total, filters.page, filters.pageSize);
    },
    associate(kind, id, trainingId, input, user) {
      assertWrite(user);
      parseAssociationInput(input);
      return transaction(db, () => {
        const catalog = getCatalog(kind, id);
        const training = getTraining(db, trainingId, user);
        if (['finalizada', 'cancelada'].includes(training.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite cambios.');
        if (kind === 'brand' && !catalog.active) throw new HttpError(422, 'Seleccione una marca activa.', { brand_id: 'La marca está inactiva.' });
        if (repository.associate(kind, id, trainingId)) audit(db, user.id, 'associate', kind === 'brand' ? 'training_brand' : 'training_campaign', trainingId);
        return { [`${kind}_id`]: id, training_id: trainingId };
      });
    },
  };
}
