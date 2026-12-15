import type { Attendance } from './participationTypes.ts';
export function enrollmentBody(participantId: number, enrolled: readonly number[], seats: number) {
  if (!Number.isSafeInteger(participantId) || participantId <= 0) throw new Error('Selecciona un participante.');
  if (enrolled.includes(participantId)) throw new Error('La persona ya está inscrita.');
  if (!Number.isSafeInteger(seats) || seats <= 0) throw new Error('No quedan cupos.');
  return { participant_id: participantId };
}

type Mark = { enrollment_id: number; status: string };

export function attendanceBody(marks: readonly Mark[], activeIds: readonly number[]) {
  if (!marks.length) throw new Error('Agrega una marca.');
  const active = new Set(activeIds);
  const records = marks.map(({ enrollment_id, status }) => {
    if (!Number.isSafeInteger(enrollment_id) || enrollment_id <= 0 || !active.delete(enrollment_id)) {
      throw new Error('Inscripción inválida o repetida.');
    }
    if (!['presente', 'ausente', 'tardanza'].includes(status)) throw new Error('Selecciona la asistencia.');
    return { enrollment_id, status };
  });
  if (JSON.stringify({ records }).length > 65536) throw new Error('Divide el lote de asistencia.');
  return { records };
}

export function checkMarks(session: number, data: Attendance[], previous: Attendance[] = [], sent?: Mark[]) {
  const valid = Array.isArray(data) && data.every(row =>
    row.session_id === session && Number.isSafeInteger(row.id) && row.id > 0);
  if (!valid || new Set(data.map(r => r.id)).size !== data.length)
    throw new Error('Respuesta de asistencia inválida.');
  if (data.length) attendanceBody(data, data.map(r => r.enrollment_id));
  if (sent) {
    const ids = new Map(previous.map(row => [row.enrollment_id, row.id]));
    if (sent.length !== data.length || sent.some((mark, i) => {
      const old = ids.get(mark.enrollment_id);
      return data[i].enrollment_id !== mark.enrollment_id || data[i].status !== mark.status
        || (old !== undefined && old !== data[i].id);
    })) throw new Error('El servidor no confirmó el lote. Consulta las marcas de nuevo.');
  }
  return data;
}
