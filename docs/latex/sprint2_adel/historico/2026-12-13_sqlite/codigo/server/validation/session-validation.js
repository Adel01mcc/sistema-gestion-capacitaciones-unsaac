import { z } from 'zod';
import { validate, HttpError } from '../errors.js';
import { dateSchema, timeSchema } from './training-validation.js';

const schema = z.object({
  date: dateSchema,
  title: z.string().trim().min(1, 'Ingrese el título de la sesión.').max(160),
  start_time: timeSchema.optional(),
  end_time: timeSchema.optional(),
}).strict().refine(value => (value.start_time === undefined) === (value.end_time === undefined), {
  path: ['end_time'], message: 'Informe ambas horas o ninguna para heredar el horario de la capacitación.',
});

export function parseSessionInput(input, training) {
  const parsed = validate(schema, input);
  const value = { ...parsed, start_time: parsed.start_time ?? training.start_time, end_time: parsed.end_time ?? training.end_time };
  if (value.date < training.start_date || value.date > training.end_date) {
    throw new HttpError(422, 'La fecha de la sesión debe estar dentro del período de la capacitación.', { date: 'Revise las fechas de la capacitación.' });
  }
  if (value.start_time >= value.end_time || value.start_time < training.start_time || value.end_time > training.end_time) {
    throw new HttpError(422, 'El horario de la sesión debe ser válido y estar dentro del horario diario de la capacitación.', { end_time: 'Revise el intervalo horario.' });
  }
  return value;
}
