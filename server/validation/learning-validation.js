import { z } from 'zod';
import { validate, paginationSchema } from '../errors.js';
import { ATTENDANCE_STATUSES, GRADE_MIN, GRADE_MAX } from '../constants.js';

const id = z.number().int().positive().safe();
export const parseEnrollment = input => validate(z.object({ participant_id: id }).strict(), input);
export const parseEnrollmentStatus = input => validate(z.object({ status: z.enum(['inscrito','cancelado']) }).strict(), input);
export const parseLearningQuery = query => validate(z.object({ ...paginationSchema }).strict(), query);
export const parseHistoryQuery = query => validate(z.object({ ...paginationSchema, participant_id: z.coerce.number().int().positive().safe().optional() }).strict(), query);
export const parseEvaluation = input => validate(z.object({
  grade: z.number().min(GRADE_MIN).max(GRADE_MAX),
  observation: z.string().trim().max(2000).default(''),
}).strict(), input);
export const parseAttendance = input => validate(z.object({
  records: z.array(z.object({ enrollment_id: id, status: z.enum(ATTENDANCE_STATUSES) }).strict()).min(1).max(500)
    .refine(rows => new Set(rows.map(row => row.enrollment_id)).size === rows.length, 'No repita una inscripción en el lote.'),
}).strict(), input);
