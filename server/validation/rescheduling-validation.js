import { z } from 'zod';
import { paginationSchema, validate } from '../errors.js';
import { dateSchema, timeSchema } from './training-validation.js';

const schema = z.object({
  start_date: dateSchema,
  end_date: dateSchema,
  start_time: timeSchema,
  end_time: timeSchema,
  reason: z.string().trim().min(1, 'Indique el motivo de la reprogramación.').max(500),
}).strict().superRefine((value, context) => {
  if (value.end_date < value.start_date) context.addIssue({ code: 'custom', path: ['end_date'], message: 'La fecha final debe ser igual o posterior al inicio.' });
  if (value.end_time <= value.start_time) context.addIssue({ code: 'custom', path: ['end_time'], message: 'La hora final debe ser posterior a la inicial (horario diario).' });
});

export const parseReschedulingInput = input => validate(schema, input);
export const parseReschedulingQuery = query => validate(z.object(paginationSchema).strict(), query);
