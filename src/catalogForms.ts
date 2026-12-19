import { validCalendarDate } from './formDates.ts';

export const catalogNameLimit = 160;

export function prepareCatalogEntry(name: string) {
  const value = name.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!value || value.length > catalogNameLimit) {
    throw new Error(`Ingresa un nombre de 1 a ${catalogNameLimit} caracteres.`);
  }
  return { name: value };
}

export function prepareCampaign(name: string, start_date: string, end_date: string) {
  const entry = prepareCatalogEntry(name);
  if (!validCalendarDate(start_date) || !validCalendarDate(end_date)) {
    throw new Error('Ingresa fechas de inicio y fin válidas.');
  }
  if (end_date < start_date) throw new Error('La fecha de fin debe ser igual o posterior al inicio.');
  return { ...entry, start_date, end_date };
}
