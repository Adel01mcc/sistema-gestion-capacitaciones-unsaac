import { z } from 'zod';
import { paginationSchema, validate } from '../errors.js';

// Misma normalización que el catálogo de marcas: espacios internos colapsados
// y comparación en minúsculas según la configuración regional española.
const cleanName = value => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
export const catalogNameKey = name => cleanName(name).toLocaleLowerCase('es');
export const nameSchema = z.string().transform(cleanName).pipe(z.string().min(1, 'Ingrese el nombre.').max(160));
// Cuerpo JSON: identificadores numéricos, como instructor_id de capacitaciones.
export const bodyId = z.number().int().positive().safe();
// Query string: texto decimal sin signos, ceros a la izquierda ni notación científica.
export const queryId = z.union([z.number(), z.string().regex(/^[1-9]\d*$/, 'Use un identificador entero positivo.')])
  .pipe(z.coerce.number().int().positive().safe());
export const optionalFilter = schema => z.preprocess(value => value === '' ? undefined : value, schema.optional());
const activeFilter = z.enum(['true', 'false']).transform(value => value === 'true');
// Los catálogos pequeños se consultan completos por defecto para los selectores.
const catalogPagination = { ...paginationSchema, pageSize: z.coerce.number().int().min(1).max(100).default(100) };

const siteSchema = z.object({ name: nameSchema, active: z.boolean().default(true) }).strict();
const areaSchema = z.object({ site_id: bodyId, name: nameSchema, active: z.boolean().default(true) }).strict();
// La sede de un área es inmutable: cambiarla reescribiría la ubicación histórica.
const areaUpdateSchema = z.object({ name: nameSchema, active: z.boolean().default(true) }).strict();
const workerSchema = z.object({ user_id: bodyId, site_id: bodyId, area_id: bodyId }).strict();
// Un traslado no admite cambiar la identidad de la ficha.
const workerUpdateSchema = z.object({ site_id: bodyId, area_id: bodyId }).strict();

export const parseSiteInput = input => validate(siteSchema, input);
export const parseAreaInput = input => validate(areaSchema, input);
export const parseAreaUpdate = input => validate(areaUpdateSchema, input);
export const parseWorkerInput = input => validate(workerSchema, input);
export const parseWorkerUpdate = input => validate(workerUpdateSchema, input);
export const parseSiteQuery = query => validate(z.object({
  ...catalogPagination,
  search: z.string().trim().max(160).default(''),
  active: optionalFilter(activeFilter),
}).strict(), query);
export const parseAreaQuery = query => validate(z.object({
  ...catalogPagination,
  site_id: optionalFilter(queryId),
  active: optionalFilter(activeFilter),
}).strict(), query);
export const parseWorkerQuery = query => validate(z.object({
  ...paginationSchema,
  search: z.string().trim().max(160).default(''),
  site_id: optionalFilter(queryId),
  area_id: optionalFilter(queryId),
}).strict(), query);
export const parseHistoryPage = query => validate(z.object(paginationSchema).strict(), query);
