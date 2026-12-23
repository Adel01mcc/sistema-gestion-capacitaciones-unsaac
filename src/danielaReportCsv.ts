import { statusLabels, type TrainingStatus } from './types.ts';

export type ReportRow = {
  status: TrainingStatus;
  trainings: number;
  enrollments: number;
  evaluated: number;
  certificates: number;
};
export type ReportRange = { from: string; to: string };

// Los datos ya están agregados y autorizados por el servidor.
// El CSV utiliza los mismos rótulos, filtros y valores de la tabla.
export function reportCsv(rows: readonly ReportRow[], range: ReportRange): string {
  const date = (value: string) => {
    if (value !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Fecha de reporte inválida.');
    return value;
  };
  const header = ['Desde','Hasta','Estado','Capacitaciones','Inscripciones activas','Evaluaciones','Certificados vigentes'];
  const records = rows.map(row => {
    if (!Object.hasOwn(statusLabels, row.status)) throw new Error('Estado de reporte desconocido.');
    const counts = [row.trainings, row.enrollments, row.evaluated, row.certificates];
    if (counts.some(value => !Number.isSafeInteger(value) || value < 0)) {
      throw new Error('El servidor devolvió un conteo inválido.');
    }
    return [date(range.from), date(range.to), statusLabels[row.status], ...counts];
  });
  return [header, ...records].map(row => row.join(';')).join('\r\n') + '\r\n';
}
