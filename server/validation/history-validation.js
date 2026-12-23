import { z } from 'zod';
import { validate, paginationSchema } from '../errors.js';
import { TRAINING_STATUSES } from '../constants.js';
import { dateSchema } from './training-validation.js';

const optional = schema => z.preprocess(value => value === '' ? undefined : value, schema.optional());
const participantId = z.union([z.string(), z.number()]).pipe(z.coerce.number().int().positive().safe());
export const parseHistoryQuery = query => validate(z.object({
  ...paginationSchema,
  participant_id: optional(participantId),
  from: optional(dateSchema),
  to: optional(dateSchema),
  status: optional(z.enum(TRAINING_STATUSES)),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, {
  path: ['to'], message: 'El rango de fechas está invertido.',
}), query);
