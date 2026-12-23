import { HttpError } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { getTraining } from './training-service.js';
import { lockTraining } from '../repositories/training-repository.js';
import { parseSessionInput } from '../validation/session-validation.js';
import { hasSessionOnDate, insertTrainingSession, listTrainingSessions } from '../repositories/session-repository.js';

export async function getSessions(db, trainingId, actor) {
  await getTraining(db, trainingId, actor);
  return listTrainingSessions(db, trainingId);
}

export async function createSession(db, trainingId, input, actor) {
  return transaction(db, async () => {
    await lockTraining(db, trainingId);
    const training = await getTraining(db, trainingId, actor);
    if (['finalizada', 'cancelada'].includes(training.status)) throw new HttpError(409, 'Una capacitación finalizada o cancelada no admite sesiones nuevas.');
    const value = parseSessionInput(input, training);
    if (await hasSessionOnDate(db, trainingId, value.date)) throw new HttpError(409, 'Ya existe una sesión en esa fecha para la capacitación.', { date: 'El contrato actual permite una sesión diaria.' });
    const session = await insertTrainingSession(db, trainingId, value, now());
    await audit(db, actor.id, 'create', 'training_session', session.id);
    return session;
  });
}
