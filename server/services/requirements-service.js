import { HttpError, paginated } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { currentActor } from '../authorization/actor.js';
import { createOrganizationRepository } from '../repositories/organization-repository.js';
import { createRequirementsRepository } from '../repositories/requirements-repository.js';
import {
  parseEmptyBody, parseExemptionInput, parsePendingWorkersQuery,
  parseRequirementInput, parseRequirementPendingQuery, parseRequirementQuery,
} from '../validation/requirements-validation.js';

// HU-23: identifica trabajadores pendientes según reglas explícitas de población,
// período, equivalencia, cumplimiento y exención.
export function createRequirementsService(db) {
  const repository = createRequirementsRepository(db);
  const organization = createOrganizationRepository(db);
  const invalid = (field, message) => new HttpError(422, 'Revise los campos indicados.', { [field]: message });

  async function requireRule(id, lock = false) {
    const row = await repository.findRequirement(id, lock);
    if (!row) throw new HttpError(404, 'El requisito de capacitación no existe.');
    return row;
  }

  async function assertValidReferences(value, current = null) {
    if (value.site_id !== null) {
      const site = await organization.findSite(value.site_id);
      if (!site || (!site.active && value.site_id !== current?.site_id)) {
        throw invalid('site_id', 'Seleccione una sede activa.');
      }
    }
    if (value.area_id !== null) {
      const area = await organization.findArea(value.area_id);
      if (!area || area.site_id !== value.site_id || (!area.active && value.area_id !== current?.area_id)) {
        throw invalid('area_id', 'Seleccione un área activa de la sede indicada.');
      }
    }
    const existing = await repository.existingTrainingIds(value.training_ids);
    const missing = value.training_ids.filter(id => !existing.has(id));
    if (missing.length) {
      throw invalid('training_ids', `Capacitaciones inexistentes: ${missing.join(', ')}.`);
    }
  }

  function workerInScope(requirement, worker) {
    if (requirement.site_id !== null && worker.site_id !== requirement.site_id) return false;
    if (requirement.area_id !== null && worker.area_id !== requirement.area_id) return false;
    return true;
  }

  async function evaluatePending(requirementId, filters) {
    const requirement = await requireRule(requirementId);
    if (!requirement.active) {
      throw new HttpError(409, 'El requisito está inactivo; actívelo o seleccione una regla vigente.');
    }
    if (filters.site_id !== undefined && !await organization.findSite(filters.site_id)) {
      throw new HttpError(404, 'La sede no existe.');
    }
    if (filters.area_id !== undefined && !await organization.findArea(filters.area_id)) {
      throw new HttpError(404, 'El área no existe.');
    }
    const rows = await repository.readPendingWorkers(requirement, filters);
    const head = rows[0];
    const items = rows.filter(row => row.id !== null).map(row => ({
      id: row.id, user_id: row.user_id, first_name: row.first_name, last_name: row.last_name, active: row.active,
      site_id: row.site_id, site_name: row.site_name, area_id: row.area_id, area_name: row.area_name,
      compliance_status: row.compliance_status, fulfilled_by: row.fulfilled_by, exemption: row.exemption,
    }));
    const page = paginated(items, head.total, filters.page, filters.pageSize);
    return {
      data: page.data,
      meta: {
        ...page.meta,
        requirement: {
          id: requirement.id, name: requirement.name, compliance: requirement.compliance,
          period_start: requirement.period_start, period_end: requirement.period_end,
          site_id: requirement.site_id, area_id: requirement.area_id, training_ids: requirement.training_ids,
        },
        summary: {
          eligible: head.eligible, compliant: head.compliant, exempt: head.exempt, pending: head.pending,
        },
      },
    };
  }

  return {
    async listRequirements(query) {
      const filters = parseRequirementQuery(query);
      if (filters.site_id !== undefined && !await organization.findSite(filters.site_id)) {
        throw new HttpError(404, 'La sede no existe.');
      }
      const { rows, total } = await repository.searchRequirements(filters);
      return paginated(rows, total, filters.page, filters.pageSize);
    },
    getRequirement: id => requireRule(id),
    async createRequirement(input, user) {
      const value = parseRequirementInput(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'requirements.manage');
        await assertValidReferences(value);
        const id = await repository.insertRequirement(value, actor.id, now());
        await audit(db, actor.id, 'create', 'training_requirement', id);
        return requireRule(id);
      });
    },
    async updateRequirement(id, input, user) {
      const value = parseRequirementInput(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'requirements.manage');
        const current = await requireRule(id, true);
        await assertValidReferences(value, current);
        await repository.updateRequirement(id, value, now());
        await audit(db, actor.id, 'update', 'training_requirement', id);
        return requireRule(id);
      });
    },
    async setExemption(requirementId, workerId, input, user) {
      const { reason } = parseExemptionInput(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'requirements.manage');
        const requirement = await requireRule(requirementId, true);
        const worker = await organization.findWorker(workerId);
        if (!worker) throw new HttpError(404, 'El trabajador no existe.');
        if (!worker.active) throw invalid('worker_id', 'El trabajador tiene la cuenta inactiva.');
        if (!workerInScope(requirement, worker)) {
          throw invalid('worker_id', 'El trabajador no pertenece a la sede o área del requisito.');
        }
        const exemption = await repository.upsertExemption(requirementId, workerId, reason, actor.id, now());
        await audit(db, actor.id, 'upsert_exemption', 'training_requirement', requirementId);
        return exemption;
      });
    },
    async removeExemption(requirementId, workerId, input, user) {
      parseEmptyBody(input);
      return transaction(db, async () => {
        const actor = await currentActor(db, user, 'requirements.manage');
        await requireRule(requirementId, true);
        if (!await organization.findWorker(workerId)) throw new HttpError(404, 'El trabajador no existe.');
        if (!await repository.deleteExemption(requirementId, workerId)) {
          throw new HttpError(404, 'La exención no existe.');
        }
        await audit(db, actor.id, 'delete_exemption', 'training_requirement', requirementId);
        return { message: 'Exención eliminada.' };
      });
    },
    async listPendingWorkers(query) {
      const { requirement_id: requirementId, ...filters } = parsePendingWorkersQuery(query);
      return evaluatePending(requirementId, filters);
    },
    async listPendingForRequirement(requirementId, query) {
      const filters = parseRequirementPendingQuery(query);
      return evaluatePending(requirementId, filters);
    },
  };
}
