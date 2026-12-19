import { HttpError } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { lockTraining } from '../repositories/training-repository.js';
import { assertAvailableSeat, readCapacity } from './capacity-service.js';
import { parseEnrollmentInput, parseEnrollmentStatus } from '../validation/participation-validation.js';
import { findEnrollment, findParticipantEnrollment, insertEnrollment, isActiveParticipant, saveEnrollmentStatus } from '../repositories/enrollment-repository.js';

async function actor(db, user) { assertPermission(await createUserRepository(db).find(user.id), 'trainings.manage'); }
function editable(training) {
  if (['finalizada', 'cancelada'].includes(training.status)) throw new HttpError(409, 'La capacitación no admite cambios en sus inscripciones.');
}
export async function createEnrollment(db, trainingId, input, user) {
  const { participant_id } = parseEnrollmentInput(input);
  return transaction(db, async () => {
    await actor(db, user); await lockTraining(db, trainingId);
    editable(await readCapacity(db, trainingId));
    const previous = await findParticipantEnrollment(db, trainingId, participant_id);
    if (previous?.status === 'inscrito') throw new HttpError(409, 'El participante ya está inscrito en la capacitación.');
    if (!await isActiveParticipant(db, participant_id)) throw new HttpError(422, 'Seleccione un participante activo.', { participant_id: 'El usuario debe estar activo y tener rol participante.' });
    await assertAvailableSeat(db, trainingId);
    const id = previous ? previous.id : await insertEnrollment(db, trainingId, participant_id, now());
    if (previous) await saveEnrollmentStatus(db, id, 'inscrito', now());
    await audit(db, user.id, previous ? 'reactivate' : 'create', 'enrollment', id);
    return findEnrollment(db, id);
  });
}
export async function updateEnrollment(db, id, input, user) {
  const { status } = parseEnrollmentStatus(input);
  return transaction(db, async () => {
    await actor(db, user);
    const initial = await findEnrollment(db, id);
    if (!initial) throw new HttpError(404, 'La inscripción no existe.');
    await lockTraining(db, initial.training_id);
    const current = await findEnrollment(db, id, true);
    editable(await readCapacity(db, current.training_id));
    if (current.status === status) return current;
    if (status === 'inscrito') {
      if (!await isActiveParticipant(db, current.participant_id)) throw new HttpError(422, 'Seleccione un participante activo.');
      await assertAvailableSeat(db, current.training_id);
    }
    await saveEnrollmentStatus(db, id, status, now());
    await audit(db, user.id, status === 'inscrito' ? 'reactivate' : 'cancel', 'enrollment', id);
    return findEnrollment(db, id);
  });
}
