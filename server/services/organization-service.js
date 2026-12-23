import { HttpError, paginated } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { currentActor } from '../authorization/actor.js';
import { createOrganizationRepository } from '../repositories/organization-repository.js';
import {
  catalogNameKey, parseAreaInput, parseAreaQuery, parseAreaUpdate, parseHistoryPage, parseSiteInput,
  parseSiteQuery, parseWorkerInput, parseWorkerQuery, parseWorkerUpdate,
} from '../validation/organization-validation.js';

// Soporte técnico de HU-22 requerido por HU-23 (población) y HU-25 (sedes).
// Los catálogos no contienen datos personales: cualquier sesión activa los lee.
// Las fichas de trabajadores sí: requieren workers.manage o history.view.
export function createOrganizationService(db) {
  const repository = createOrganizationRepository(db);
  const pageOf = ({ rows, total }, filters) => paginated(rows, total, filters.page, filters.pageSize);
  const invalid = (field, message) => new HttpError(422, 'Revise los campos indicados.', { [field]: message });

  async function site(id, lock = false) {
    const row = await repository.findSite(id, lock);
    if (!row) throw new HttpError(404, 'La sede no existe.');
    return row;
  }
  async function area(id, lock = false) {
    const row = await repository.findArea(id, lock);
    if (!row) throw new HttpError(404, 'El área no existe.');
    return row;
  }
  async function worker(id) {
    const row = await repository.findWorker(id);
    if (!row) throw new HttpError(404, 'El trabajador no existe.');
    return row;
  }
  // Una asignación nueva exige sede y área activas, y el área debe pertenecer a la sede.
  async function assertPlacement({ site_id: siteId, area_id: areaId }) {
    const target = await repository.findSite(siteId);
    if (!target?.active) throw invalid('site_id', 'Seleccione una sede activa.');
    const place = await repository.findArea(areaId);
    if (!place?.active || place.site_id !== siteId) throw invalid('area_id', 'Seleccione un área activa de la sede indicada.');
  }

  return {
    async listSites(query) { const filters = parseSiteQuery(query); return pageOf(await repository.searchSites(filters), filters); },
    getSite: id => site(id),
    async createSite(input, user) {
      const value = parseSiteInput(input), key = catalogNameKey(value.name);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        if (await repository.siteNameExists(key)) throw new HttpError(409, 'Ya existe una sede con ese nombre.', { name: 'Use otro nombre.' });
        const id = await repository.insertSite(value, key, now());
        await audit(db, actor.id, 'create', 'site', id);
        return site(id);
      });
    },
    async updateSite(id, input, user) {
      const value = parseSiteInput(input), key = catalogNameKey(value.name);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        await site(id, true);
        if (await repository.siteNameExists(key, id)) throw new HttpError(409, 'Ya existe una sede con ese nombre.', { name: 'Use otro nombre.' });
        // Desactivar no borra relaciones: capacitaciones, trabajadores e historial conservan la referencia.
        await repository.updateSite(id, value, key, now());
        await audit(db, actor.id, 'update', 'site', id);
        return site(id);
      });
    },

    async listAreas(query) {
      const filters = parseAreaQuery(query);
      if (filters.site_id !== undefined) await site(filters.site_id);
      return pageOf(await repository.searchAreas(filters), filters);
    },
    async createArea(input, user) {
      const value = parseAreaInput(input), key = catalogNameKey(value.name);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        const parent = await repository.findSite(value.site_id, true);
        if (!parent?.active) throw invalid('site_id', 'Seleccione una sede activa.');
        if (await repository.areaNameExists(value.site_id, key)) throw new HttpError(409, 'Ya existe un área con ese nombre en la sede.', { name: 'Use otro nombre.' });
        const id = await repository.insertArea(value, key, now());
        await audit(db, actor.id, 'create', 'area', id);
        return area(id);
      });
    },
    async updateArea(id, input, user) {
      const value = parseAreaUpdate(input), key = catalogNameKey(value.name);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        const current = await area(id, true);
        if (await repository.areaNameExists(current.site_id, key, id)) throw new HttpError(409, 'Ya existe un área con ese nombre en la sede.', { name: 'Use otro nombre.' });
        await repository.updateArea(id, value, key, now());
        await audit(db, actor.id, 'update', 'area', id);
        return area(id);
      });
    },

    async listWorkers(query, user) {
      assertPermission(user, 'workers.manage', 'history.view');
      const filters = parseWorkerQuery(query);
      if (filters.site_id !== undefined) await site(filters.site_id);
      if (filters.area_id !== undefined) await area(filters.area_id);
      return pageOf(await repository.searchWorkers(filters), filters);
    },
    async getWorker(id, user) { assertPermission(user, 'workers.manage', 'history.view'); return worker(id); },
    async createWorker(input, user) {
      const value = parseWorkerInput(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        const identity = await repository.findUserForWorker(value.user_id);
        if (!identity?.active) throw invalid('user_id', 'Seleccione una identidad activa.');
        if (await repository.workerForUser(value.user_id)) throw new HttpError(409, 'La persona ya tiene una ficha de trabajador; use el traslado.', { user_id: 'Ficha existente.' });
        await assertPlacement(value);
        const timestamp = now();
        const id = await repository.insertWorker(value, timestamp);
        await repository.insertAssignment(id, value, actor.id, timestamp);
        await audit(db, actor.id, 'create', 'worker', id);
        return worker(id);
      });
    },
    async updateWorker(id, input, user) {
      const value = parseWorkerUpdate(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'workers.manage');
        const current = await repository.lockWorker(id);
        if (!current) throw new HttpError(404, 'El trabajador no existe.');
        // Repetir la misma asignación es idempotente y no fabrica un traslado.
        if (current.site_id === value.site_id && current.area_id === value.area_id) return worker(id);
        await assertPlacement(value);
        const timestamp = now();
        await repository.updateWorker(id, value, timestamp);
        await repository.insertAssignment(id, value, actor.id, timestamp);
        await audit(db, actor.id, 'transfer', 'worker', id);
        return worker(id);
      });
    },
    async listAssignments(id, query, user) {
      assertPermission(user, 'workers.manage', 'history.view');
      const filters = parseHistoryPage(query);
      await worker(id);
      return pageOf(await repository.listAssignments(id, filters), filters);
    },
  };
}
