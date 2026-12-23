import { validCalendarDate } from './formDates.ts';
import type { Training } from './types';

export type SessionInput = { title: string; date: string; start_time: string; end_time: string };
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function prepareSession(draft: SessionInput, training: Training): SessionInput {
  const title = draft.title.trim();
  if (!title || title.length > 160) throw new Error('Ingresa un título de 1 a 160 caracteres.');
  if (!validCalendarDate(draft.date) || draft.date < training.start_date || draft.date > training.end_date) {
    throw new Error('La fecha de la sesión debe estar dentro del período de la capacitación.');
  }
  const { start_time, end_time } = draft;
  if (!timePattern.test(start_time) || !timePattern.test(end_time) || start_time >= end_time
    || start_time < training.start_time || end_time > training.end_time) {
    throw new Error('El horario de la sesión debe estar dentro del horario diario de la capacitación y terminar después de su inicio.');
  }
  return { ...draft, title };
}
