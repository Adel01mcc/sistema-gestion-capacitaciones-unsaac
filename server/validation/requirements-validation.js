import { z } from 'zod';
import { paginationSchema, validate } from '../errors.js';
import { COMPLIANCE_RULES } from '../constants.js';
import { dateSchema } from './training-validation.js';
import { bodyId, optionalFilter, queryId } from './organization-validation.js';

const activeFilter = z.enum(['true', 'false']).transform(value => value === 'true');
const trainingIds = z.array(bodyId)
  .min(1, 'Seleccione al menos una capacitación equivalente.')
  .max(50, 'Seleccione hasta 50 capacitaciones.')
  .refine(ids => new Set(ids).size === ids.length, 'No repita capacitaciones.');

const requirementSchema = z.object({
  name: z.string().trim().min(1, 'Ingrese el nombre del requisito.').max(160),
  description: z.string().trim().max(2000).default(''),
  site_id: bodyId.nullable().default(null),
  area_id: bodyId.nullable().default(null),
  compliance: z.enum(COMPLIANCE_RULES),
  period_start: dateSchema,
  period_end: dateSchema,
  training_ids: trainingIds,
  active: z.boolean().default(true),
}).strict().superRefine((value, context) => {
  if (value.period_end < value.period_start) {
    context.addIssue({ code: 'custom', path: ['period_end'], message: 'La fecha final debe ser igual o posterior al inicio.' });
  }
  if (value.area_id !== null && value.site_id === null) {
    context.addIssue({ code: 'custom', path: ['area_id'], message: 'Seleccione una sede para restringir por área.' });
  }
});

const exemptionSchema = z.object({
  reason: z.string().trim().min(1, 'Indique el motivo de la exención.').max(500),
}).strict();

const pendingBase = {
  ...paginationSchema,
  site_id: optionalFilter(queryId),
  area_id: optionalFilter(queryId),
  search: z.string().trim().max(160).default(''),
  status: optionalFilter(z.enum(['pendiente', 'cumple', 'exento', 'todos'])).transform(value => value ?? 'pendiente'),
};

export const parseRequirementInput = input => validate(requirementSchema, input);
export const parseRequirementQuery = query => validate(z.object({
  ...paginationSchema,
  active: optionalFilter(activeFilter),
  site_id: optionalFilter(queryId),
}).strict(), query);
export const parseExemptionInput = input => validate(exemptionSchema, input);
export const parseEmptyBody = input => validate(z.object({}).strict(), input ?? {});
export const parsePendingWorkersQuery = query => validate(z.object({
  requirement_id: queryId,
  ...pendingBase,
}).strict(), query);
export const parseRequirementPendingQuery = query => validate(z.object(pendingBase).strict(), query);
