import { dateSchema } from './training-validation.js';
import { z } from 'zod';
import { validate, paginationSchema } from '../errors.js';
import { GRADE_MIN, GRADE_MAX } from '../constants.js';

export const parseLearningQuery = query => validate(z.object({ ...paginationSchema }).strict(), query);
export const parseHistoryQuery = query => validate(z.object({ ...paginationSchema, participant_id: z.coerce.number().int().positive().safe().optional(), from: dateSchema.optional(), to: dateSchema.optional() }).strict().refine(v => !v.from || !v.to || v.from <= v.to, {path:['to'],message:'Rango invertido.'}), query);
export const parseEvaluation = input => validate(z.object({
  grade: z.union([z.number(), z.string().trim().regex(/^\d+(?:[.,]\d+)?$/, 'Ingrese una nota decimal.')
    .transform(value => Number(value.replace(',', '.')))])
    .pipe(z.number().min(GRADE_MIN).max(GRADE_MAX)),
  observation: z.string().trim().max(2000).default(''),
}).strict(), input);
export const parseDocument = input => validate(z.object({
  type: z.enum(['certificado','constancia']).default('certificado'),
}).strict(), input === undefined ? {} : input);
