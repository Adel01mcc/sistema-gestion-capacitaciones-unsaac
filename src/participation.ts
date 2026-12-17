import type { Attendance } from './participationTypes.ts';
function isPositiveId(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

export function enrollmentBody(participantId: number, enrolled: readonly number[], seats: number) {
  if (!isPositiveId(participantId)) throw new Error('Selecciona un participante.');
  if (enrolled.includes(participantId)) throw new Error('La persona ya está inscrita.');
  if (!Number.isSafeInteger(seats) || seats <= 0) throw new Error('No quedan cupos.');
  return { participant_id: participantId };
}

type Mark = { enrollment_id: number; status: string };

export function attendanceBody(marks: readonly Mark[], activeIds: readonly number[]) {
  if (!marks.length) throw new Error('Agrega una marca.');
  const remainingIds = new Set(activeIds);
  const records = marks.map(({ enrollment_id, status }) => {
    if (!isPositiveId(enrollment_id) || !remainingIds.delete(enrollment_id)) {
      throw new Error('Inscripción inválida o repetida.');
    }
    if (!['presente', 'ausente', 'tardanza'].includes(status)) throw new Error('Selecciona la asistencia.');
    return { enrollment_id, status };
  });
  if (JSON.stringify({ records }).length > 65536) throw new Error('Divide el lote de asistencia.');
  return { records };
}

function validateSessionMarks(sessionId: number, received: Attendance[]) {
  const valid = Array.isArray(received) && received.every(mark =>
    mark.session_id === sessionId && isPositiveId(mark.id));
  if (!valid || new Set(received.map(mark => mark.id)).size !== received.length) {
    throw new Error('Respuesta de asistencia inválida.');
  }
  if (received.length) attendanceBody(received, received.map(mark => mark.enrollment_id));
}

function confirmsBatch(received: Attendance[], previous: Attendance[], sent: Mark[]) {
  if (sent.length !== received.length) return false;
  const previousIds = new Map(previous.map(mark => [mark.enrollment_id, mark.id]));
  // El contrato conserva el orden del lote y el ID de cada marca corregida.
  return sent.every((mark, index) => {
    const confirmed = received[index];
    const previousId = previousIds.get(mark.enrollment_id);
    return confirmed.enrollment_id === mark.enrollment_id && confirmed.status === mark.status
      && (previousId === undefined || previousId === confirmed.id);
  });
}

export function checkMarks(sessionId: number, received: Attendance[], previous: Attendance[] = [], sent?: Mark[]) {
  validateSessionMarks(sessionId, received);
  if (sent && !confirmsBatch(received, previous, sent)) {
    throw new Error('El servidor no confirmó el lote. Consulta las marcas de nuevo.');
  }
  return received;
}
