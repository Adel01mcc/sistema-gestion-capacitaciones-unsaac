import { ApiError, request } from './api';
import { confirmed, documentBody, evaluation, type Result } from './results';

async function result(id: number, resource: string, options?: RequestInit) {
  const { data } = await request<{ data: Result }>(`/enrollments/${id}/${resource}`, options);
  return confirmed(id, data);
}

export const readResult = (id: number) => result(id, 'results');

export async function saveEvaluation(id: number, grade: string, observation: string) {
  const data = await result(id, 'evaluation', {
    method: 'PUT', body: JSON.stringify(evaluation(grade, observation)),
  });
  if (!data.evaluation) throw new Error('No se confirmó la evaluación.');
  return data;
}

export async function issueCertificate(id: number, type: string) {
  const data = await result(id, 'certificate', {
    method: 'POST', body: JSON.stringify(documentBody(type)),
  });
  if (data.certificate?.type !== type) throw new Error('No se confirmó la emisión.');
  return data;
}

export async function downloadCertificate(doc: NonNullable<Result['certificate']>) {
  if (!doc.downloadable) throw new Error('Sin archivo disponible.');
  const response = await fetch(`/api/certificates/${doc.id}/download`, {
    credentials: 'same-origin', redirect: 'error', cache: 'no-store',
  });
  if (response.status === 401) window.dispatchEvent(new Event('session-expired'));
  if (!response.ok) throw new ApiError(response.status,
    [401, 403].includes(response.status) ? 'Acceso denegado al documento.' : 'No se pudo descargar el documento.');
  const pdf = await response.blob();
  if (response.status !== 200 || pdf.type.split(';')[0] !== 'application/pdf' || await pdf.slice(0, 5).text() !== '%PDF-')
    throw new Error('La respuesta no es un PDF válido.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(pdf);
  link.download = `${doc.type}-${doc.id}.pdf`;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(link.href), 30000); }
}
