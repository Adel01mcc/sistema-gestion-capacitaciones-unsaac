import { z } from 'zod';
import { paginationSchema, validate } from '../errors.js';
import { TRAINING_STATUSES } from '../constants.js';
import { dateSchema } from './training-validation.js';

const optionalFilter = schema => z.preprocess(value => value === '' ? undefined : value, schema.optional());
const referenceId = z.union([z.number(), z.string().regex(/^[1-9]\d*$/, 'Use un identificador entero positivo.')])
  .pipe(z.coerce.number().int().positive().safe());
const reportsQuery = z.object({
  ...paginationSchema,
  from: optionalFilter(dateSchema),
  to: optionalFilter(dateSchema),
  status: optionalFilter(z.enum(TRAINING_STATUSES)),
  training_id: optionalFilter(referenceId),
  instructor_id: optionalFilter(referenceId),
  site_id: optionalFilter(referenceId),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, {
  path: ['to'], message: 'El rango de fechas está invertido.',
});

export const parseReportsQuery = query => validate(reportsQuery, query);
