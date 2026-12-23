import { HttpError } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { assertPermission } from '../authorization/user-policy.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { findTrainingForLearning } from '../repositories/learning-repository.js';
import { lockTraining } from '../repositories/training-repository.js';
import { assertAvailableSeat, readCapacity } from './capacity-service.js';
import { parseEnrollmentInput, parseEnrollmentStatus } from '../validation/participation-validation.js';
import { findEnrollment, findParticipantEnrollment, insertEnrollment, isActiveParticipant, saveEnrollmentStatus } from '../repositories/enrollment-repository.js';

async function actor(db, user) { assertPermission(await createUserRepository(db).find(user.id), 'trainings.manage'); }
function editable(training) {
  if (['finalizada', 'cancelada'].includes(training.status)) throw new HttpError(409, 'La capacitación no admite cambios en sus inscripciones.');
}
// El aviso se persiste junto con la inscripción. Se despacha después del commit.
async function saveEnrollment(db, events, operation) {
  const { row, eventId } = await transaction(db, async () => {
    const { row, notify } = await operation();
    if (!events || !notify) return { row };
    const training = await findTrainingForLearning(db, row.training_id);
    const eventId = training.status === 'programada'
      ? await events.record('training.scheduled', training, { recipientId: row.participant_id })
      : null;
    return { row, eventId };
  });
  if (eventId) await events.dispatch(eventId);
  return row;
}

export async function createEnrollment(db, trainingId, input, user, events) {
  const { participant_id } = parseEnrollmentInput(input);
  return saveEnrollment(db, events, async () => {
    await actor(db, user); await lockTraining(db, trainingId);
    editable(await readCapacity(db, trainingId));
    const previous = await findParticipantEnrollment(db, trainingId, participant_id);
    if (previous?.status === 'inscrito') throw new HttpError(409, 'El participante ya está inscrito en la capacitación.');
    if (!await isActiveParticipant(db, participant_id)) throw new HttpError(422, 'Seleccione un participante activo.', { participant_id: 'El usuario debe estar activo y tener rol participante.' });
    await assertAvailableSeat(db, trainingId);
    const id = previous ? previous.id : await insertEnrollment(db, trainingId, participant_id, now());
    if (previous) await saveEnrollmentStatus(db, id, 'inscrito', now());
    await audit(db, user.id, previous ? 'reactivate' : 'create', 'enrollment', id);
    return { row: await findEnrollment(db, id), notify: true };
  });
}
export async function updateEnrollment(db, id, input, user, events) {
  const { status } = parseEnrollmentStatus(input);
  return saveEnrollment(db, events, async () => {
    await actor(db, user);
    const initial = await findEnrollment(db, id);
    if (!initial) throw new HttpError(404, 'La inscripción no existe.');
    await lockTraining(db, initial.training_id);
    const current = await findEnrollment(db, id, true);
    editable(await readCapacity(db, current.training_id));
    if (current.status === status) return { row: current };
    if (status === 'inscrito') {
      if (!await isActiveParticipant(db, current.participant_id)) throw new HttpError(422, 'Seleccione un participante activo.');
      await assertAvailableSeat(db, current.training_id);
    }
    await saveEnrollmentStatus(db, id, status, now());
    await audit(db, user.id, status === 'inscrito' ? 'reactivate' : 'cancel', 'enrollment', id);
    return { row: await findEnrollment(db, id), notify: status === 'inscrito' };
  });
}
