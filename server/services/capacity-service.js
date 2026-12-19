import { HttpError } from '../errors.js';
import { findCapacity } from '../repositories/capacity-repository.js';
import { lockTraining } from '../repositories/training-repository.js';

export function calculateAvailableSeats(capacity, enrolledCount) {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) throw new HttpError(422, 'El cupo máximo debe ser un entero entre 1 y 10000.', { capacity: 'Ingrese un cupo válido.' });
  if (!Number.isInteger(enrolledCount) || enrolledCount < 0) throw new TypeError('El conteo de inscritos debe ser un entero no negativo.');
  if (capacity < enrolledCount) throw new HttpError(409, 'El cupo máximo no puede ser menor que la cantidad de inscritos.', { capacity: `Hay ${enrolledCount} participantes inscritos.` });
  return capacity - enrolledCount;
}
export async function readCapacity(db, trainingId) {
  const row = await findCapacity(db, trainingId);
  if (!row) throw new HttpError(404, 'La capacitación no existe.');
  return { ...row, available_seats: calculateAvailableSeats(row.capacity, row.enrolled_count) };
}
// Puerto compartido para HU-06: invocar DENTRO de transaction(db, ...).
// El bloqueo del padre se conserva hasta commit; el escritor usa la misma conexión.
export async function assertAvailableSeat(db, trainingId) {
  await lockTraining(db, trainingId);
  const capacity = await readCapacity(db, trainingId);
  if (['finalizada', 'cancelada'].includes(capacity.status)) throw new HttpError(409, 'La capacitación no admite nuevas inscripciones.');
  if (capacity.available_seats === 0) throw new HttpError(409, 'La capacitación no tiene cupos disponibles.');
  return capacity;
}
