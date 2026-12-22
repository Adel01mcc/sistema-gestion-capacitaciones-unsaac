import { z } from 'zod';
import { validate } from '../errors.js';
import { ATTENDANCE_STATUSES } from '../constants.js';

const identifier = z.number().int().positive().safe();
export const parseEnrollmentInput = input => validate(z.object({ participant_id: identifier }).strict(), input);
export const parseEnrollmentStatus = input => validate(z.object({ status: z.enum(['inscrito', 'cancelado']) }).strict(), input);
export const parseAttendanceInput = input => validate(z.object({ records: z.array(z.object({
  enrollment_id: identifier, status: z.enum(ATTENDANCE_STATUSES),
}).strict()).min(1, 'Incluya al menos una inscripción.').max(500, 'Guarde como máximo 500 inscripciones por lote.')
  .refine(records => new Set(records.map(record => record.enrollment_id)).size === records.length, 'No repita una inscripción en el lote.') }).strict(), input);
