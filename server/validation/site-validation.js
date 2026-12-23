import { z } from 'zod';
import { TRAINING_STATUSES } from '../constants.js';
import { paginationSchema, validate } from '../errors.js';
import { dateSchema } from './training-validation.js';

const cleanName = value => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
export const siteNameKey = name => cleanName(name).toLocaleLowerCase('es');

const optionalFilter = schema => z.preprocess(value => value === '' ? undefined : value, schema.optional());

const siteQuerySchema = z.object({
  ...paginationSchema,
  search: z.string().trim().max(160).default(''),
  active: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
}).strict();

const trainingsBySiteQuerySchema = z.object({
  ...paginationSchema,
  site_id: z.coerce.number().int().positive().safe(),
  status: optionalFilter(z.enum(TRAINING_STATUSES)),
  from: optionalFilter(dateSchema),
  to: optionalFilter(dateSchema),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, {
  path: ['to'],
  message: 'El rango de fechas está invertido.',
});

export const parseSiteQuery = query => validate(siteQuerySchema, query);
export const parseTrainingsBySiteQuery = query => validate(trainingsBySiteQuerySchema, query);
