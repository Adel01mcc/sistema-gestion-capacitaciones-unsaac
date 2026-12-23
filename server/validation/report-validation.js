import { z } from 'zod';
import { validate, paginationSchema } from '../errors.js';
import { dateSchema } from './training-validation.js';

const reportQuerySchema = z.object({
  ...paginationSchema,
  from: dateSchema.optional(),
  to: dateSchema.optional(),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, {
  path: ['to'],
  message: 'Rango invertido.',
});

const pendingWorkersQuerySchema = z.object({
  ...paginationSchema,
  training_id: z.coerce.number().int().positive().safe(),
  from: dateSchema,
  to: dateSchema,
}).strict().refine(value => value.from <= value.to, {
  path: ['to'],
  message: 'Rango invertido.',
});

export const parseReportQuery = query => validate(reportQuerySchema, query);
export const parsePendingWorkersQuery = query => validate(pendingWorkersQuerySchema, query);
