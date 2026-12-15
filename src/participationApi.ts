import { request } from './api.ts';
import type { ListResponse, Training } from './types';
import type { Attendance, Member, Session, Worker } from './participationTypes';
import { attendanceBody, enrollmentBody, checkMarks } from './participation.ts';
import type { workerBody } from './organization';

// Los selectores y la validación de duplicados necesitan también las páginas siguientes.
export async function catalog<T>(path: string, signal: AbortSignal) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const url = path + (path.includes('?') ? '&' : '?') + 'pageSize=100&page=' + page;
    const { data, meta } = await request<ListResponse<T>>(url, { signal });
    if (!Array.isArray(data) || meta?.page !== page || !Number.isSafeInteger(meta.totalPages))
      throw new Error('El catálogo no tiene una paginación válida.');
    rows.push(...data);
    if (page >= meta.totalPages) return rows;
    if (!data.length) throw new Error('Catálogo incompleto. Vuelve a consultar.');
  }
}

export async function saveWorker(body: ReturnType<typeof workerBody>, id?: number) {
  const { data } = await request<{ data: Worker }>(id ? '/workers/' + id : '/workers', {
    method: id ? 'PUT' : 'POST', body: JSON.stringify(body),
  });
  if (!Number.isSafeInteger(data?.id) || data.id <= 0 || (id && data.id !== id) || data.site_id !== body.site_id || data.area_id !== body.area_id)
    throw new Error('El servidor no confirmó la asignación.');
}

export async function enroll(training: Training, people: Member[], participant: number) {
  const body = enrollmentBody(participant, people.map(p => p.participant_id), training.available_seats);
  const { data } = await request<{ data: Member }>('/trainings/' + training.id + '/enrollments', {
    method: 'POST', body: JSON.stringify(body),
  });
  if (!Number.isSafeInteger(data?.id) || data.id <= 0 || data.training_id !== training.id || data.participant_id !== participant || data.status !== 'inscrito')
    throw new Error('El servidor no confirmó la inscripción.');
}

export function sessions(id: number, signal: AbortSignal) {
  return request<{ data: { sessions: Session[] } }>('/trainings/' + id, { signal })
    .then(r => r.data.sessions.filter(s => s.training_id === id));
}

export function readMarks(session: number, signal: AbortSignal) {
  return request<{ data: Attendance[] }>('/sessions/' + session + '/attendance', { signal })
    .then(r => checkMarks(session, r.data));
}

export async function saveMarks(session: number, existing: Attendance[], members: Member[], draft: Record<number, string>) {
  const marks = members.filter(m => draft[m.id]).map(m => ({ enrollment_id: m.id, status: draft[m.id] }));
  const body = attendanceBody(marks, members.map(m => m.id));
  const { data } = await request<{ data: Attendance[] }>('/sessions/' + session + '/attendance', {
    method: 'PUT', body: JSON.stringify(body),
  });
  return checkMarks(session, data, existing, body.records);
}
