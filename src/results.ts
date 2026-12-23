import type { Training } from './types.ts';

export function evaluation(grade: string, observation: string) {
  if (!grade.trim()) throw new Error('Ingresa la nota.');
  return { grade: grade.trim(), observation: observation.trim() };
}

export function documentBody(type: string) {
  if (type !== 'certificado' && type !== 'constancia') throw new Error('Selecciona el documento.');
  return { type };
}

export function access(permissions: string[], assigned: boolean) {
  return {
    grade: assigned && permissions.includes('teaching.manage'),
    issue: permissions.includes('certificates.manage'),
  };
}

export function scheduled(rows: Training[]) {
  return rows.filter(row => row.status === 'programada');
}

export interface Result {
  enrollment_id: number;
  attendance: number | null;
  evaluation: ReturnType<typeof evaluation> | null;
  certificate: {
    id: number;
    type: 'certificado' | 'constancia';
    issued_at: string;
    downloadable: boolean;
  } | null;
}

function validDocument(doc: Result['certificate']) {
  return doc === null || (doc && Number.isSafeInteger(doc.id) && doc.id > 0 &&
    ['certificado', 'constancia'].includes(doc.type) && typeof doc.downloadable === 'boolean' &&
    typeof doc.issued_at === 'string' && Number.isFinite(Date.parse(doc.issued_at)));
}

function validEvaluation(score: Result['evaluation']) {
  return score === null || (score && typeof score.grade === 'string' && score.grade.trim() !== '' &&
    typeof score.observation === 'string');
}

export function confirmed(id: number, data: Result) {
  if (!Number.isSafeInteger(id) || id <= 0 || !data || data.enrollment_id !== id)
    throw new Error('El resultado no corresponde a esta inscripción.');
  const { certificate: doc, evaluation: score, attendance } = data;
  if ((attendance !== null && !Number.isFinite(attendance)) ||
      !validEvaluation(score) || !validDocument(doc)) {
    throw new Error('El servidor devolvió un resultado incompleto.');
  }
  return data;
}
