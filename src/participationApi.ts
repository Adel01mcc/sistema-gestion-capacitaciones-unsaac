import { request } from './api.ts';
import type { ListResponse, Training, TrainingDetail } from './types';
import type { Member, OwnEnrollment, Worker } from './participationTypes';
import { attendanceBody, enrollmentBody, confirmedMarks, type Mark } from './participation.ts';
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
  const body = enrollmentBody(participant, people.filter(p => p.status === 'inscrito').map(p => p.participant_id), training.available_seats);
  const { data } = await request<{ data: Member }>('/trainings/' + training.id + '/enrollments', {
    method: 'POST', body: JSON.stringify(body),
  });
  const prior = people.find(row => row.participant_id === participant);
  if ((prior && prior.id !== data?.id) || !Number.isSafeInteger(data?.id) || data.id <= 0 || data.training_id !== training.id || data.participant_id !== participant || data.status !== 'inscrito')
    throw new Error('El servidor no confirmó la inscripción.');
}

export async function changeEnrollment(row: Member) {
  const status = row.status === 'inscrito' ? 'cancelado' : 'inscrito';
  const { data } = await request<{ data: Member }>('/enrollments/' + row.id, {
    method: 'PATCH', body: JSON.stringify({ status }),
  });
  if (data.id !== row.id || data.training_id !== row.training_id ||
      data.participant_id !== row.participant_id || data.status !== status)
    throw new Error('El servidor no confirmó el cambio de inscripción.');
}

export async function trainingDetail(id: number, signal?: AbortSignal) {
  const { data } = await request<{ data: TrainingDetail }>('/trainings/' + id, { signal });
  if (data.id !== id || !Array.isArray(data.enrollments) || !Array.isArray(data.sessions) ||
      data.enrollments.some(row => row.training_id !== id) || data.sessions.some(row => row.training_id !== id))
    throw new Error('La nómina o las sesiones no corresponden a la capacitación.');
  return data;
}

export async function ownEnrollments(path: string, userId: number, signal: AbortSignal): Promise<ListResponse<OwnEnrollment>> {
  const { data, meta } = await request<ListResponse<Training>>(path, { signal });
  const details = await Promise.all(data.map(t => trainingDetail(t.id, signal)));
  const rows = details.flatMap(({ enrollments, sessions, ...training }) =>
    enrollments.filter(row => row.participant_id === userId).map(row => ({ ...row, training })));
  return { data: rows, meta };
}

export function readMarks(session: number, signal?: AbortSignal) {
  return request<{ data: Mark[] }>('/sessions/' + session + '/attendance', { signal })
    .then(r => confirmedMarks(session, r.data));
}

export async function saveMarks(session: number, existing: Mark[], members: Member[], draft: Record<number, string>) {
  const marks = members.filter(m => draft[m.id]).map(m => ({ enrollment_id: m.id, status: draft[m.id] }));
  const body = attendanceBody(marks, members.map(m => m.id));
  const { data } = await request<{ data: Mark[] }>('/sessions/' + session + '/attendance', {
    method: 'PUT', body: JSON.stringify(body),
  });
  return confirmedMarks(session, data, existing, body.records);
}
