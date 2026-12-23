import { statusLabels } from './types.ts';
import type { Summary, OwnEnrollment } from './participationTypes.ts';

export function formatDate(value: string) {
  const date = new Date(value + 'T12:00:00');
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function trainingRow<T extends Summary>(t: T) {
  const date = formatDate(t.start_date);
  return {
    ...t, dates: t.start_date === t.end_date ? date : date + ' – ' + formatDate(t.end_date),
    hours: t.start_time + ' – ' + t.end_time,
    instructor: t.instructor_name || 'Sin asignar',
    state: statusLabels[t.status],
  };
}

export function enrollmentRows(data: OwnEnrollment[]) {
  return data.map(row => ({
    id: row.id, training: trainingRow(row.training),
    label: row.status === 'inscrito' ? 'Inscrito' : 'Inscripción cancelada',
    canOpen: row.status === 'inscrito' && row.training_id === row.training.id,
  }));
}

export function trainingsPath(page: number, search: string, status: string, from: string, to: string) {
  return '/trainings?' + new URLSearchParams({ page: String(page), pageSize: '10', search, status, from, to });
}

export function ownPath(page: number) {
  return '/enrollments?page=' + page + '&pageSize=20';
}

export function listState(loading: boolean, error: string, count: number) {
  if (loading) return 'loading';
  if (error) return 'error';
  return count ? 'ready' : 'empty';
}
