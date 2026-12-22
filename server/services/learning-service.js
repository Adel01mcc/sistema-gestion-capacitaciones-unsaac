import { randomUUID } from 'node:crypto';
import { HttpError, paginated } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { PASSING_GRADE, MIN_ATTENDANCE } from '../constants.js';
import { assertTeaching, assertAcademicOpen, resultScope } from '../authorization/learning-policy.js';
import { lockTraining } from '../repositories/training-repository.js';
import * as repo from '../repositories/learning-repository.js';
import { assertAvailableSeat } from './capacity-service.js';
import { createCertificatePdf } from './certificate-pdf.js';
import { parseEnrollment, parseEnrollmentStatus, parseLearningQuery, parseHistoryQuery, parseEvaluation, parseAttendance } from '../validation/learning-validation.js';

const missing = () => new HttpError(404, 'El registro no existe o no está disponible para su cuenta.');
async function training(db, id) {
  const value = await repo.findTrainingForLearning(db, id);
  if (!value) throw missing();
  return value;
}
async function enrollment(db, id, user) {
  const value = await repo.findEnrollment(db, id, resultScope(user));
  if (!value) throw missing();
  return value;
}
function pageResponse({ rows, total }, filters) { return paginated(rows, total, filters.page, filters.pageSize); }

export function createLearningService(db, { events } = {}) {
  return {
    async enroll(trainingId, input, user) {
      const value = parseEnrollment(input);
      const result = await transaction(db, async () => {
        await lockTraining(db, trainingId);
        const parent = await training(db, trainingId);
        assertAcademicOpen(parent);
        if (!await repo.isParticipant(db, value.participant_id)) throw new HttpError(422, 'Seleccione un participante activo.');
        if (await repo.findExistingEnrollment(db, trainingId, value.participant_id)) throw new HttpError(409, 'La persona ya tiene una inscripción; reactive la existente si está cancelada.');
        await assertAvailableSeat(db, trainingId);
        const id = await repo.insertEnrollment(db, trainingId, value.participant_id, now());
        await audit(db, user.id, 'create', 'enrollment', id);
        const eventId = parent.status === 'programada' ? await events?.record('training.scheduled', parent, { recipientId: value.participant_id }) : null;
        return { data: await enrollment(db, id, user), eventId };
      });
      if (result.eventId) await events.dispatch(result.eventId);
      return result.data;
    },
    async changeEnrollment(id, input, user) {
      const value = parseEnrollmentStatus(input);
      const result = await transaction(db, async () => {
        const initial = await enrollment(db, id, user);
        await lockTraining(db, initial.training_id);
        const current = await enrollment(db, id, user), parent = await training(db, current.training_id);
        assertAcademicOpen(parent);
        if (current.status === value.status) return { data: current };
        if (value.status === 'inscrito') {
          if (!await repo.isParticipant(db, current.participant_id)) throw new HttpError(422, 'El participante debe estar activo.');
          await assertAvailableSeat(db, current.training_id);
        }
        await repo.setEnrollmentStatus(db, id, value.status, now());
        await audit(db, user.id, 'update', 'enrollment', id);
        const eventId = value.status === 'inscrito' && parent.status === 'programada'
          ? await events?.record('training.scheduled', parent, { recipientId: current.participant_id }) : null;
        return { data: await enrollment(db, id, user), eventId };
      });
      if (result.eventId) await events.dispatch(result.eventId);
      return result.data;
    },
    async list(query, user, trainingId) {
      const filters = parseLearningQuery(query);
      if (trainingId !== undefined) {
        const parent = await training(db, trainingId);
        if (!user.permissions.some(p => ['trainings.manage','people.manage','history.view','certificates.manage'].includes(p))) assertTeaching(user, parent);
      }
      return pageResponse(await repo.listEnrollments(db, resultScope(user), filters, { trainingId }), filters);
    },
    result: (id, user) => enrollment(db, id, user),
    async history(query, user) {
      const { participant_id, ...filters } = parseHistoryQuery(query);
      const participantId = participant_id ?? user.id;
      if (participantId !== user.id && !user.permissions.includes('history.view')) throw new HttpError(403, 'Solo puede consultar sus propios resultados.');
      return pageResponse(await repo.listEnrollments(db, resultScope(user), filters, { participantId }), filters);
    },
    async attendance(sessionId, user) {
      const session = await repo.findSession(db, sessionId);
      if (!session) throw missing();
      assertTeaching(user, await training(db, session.training_id));
      return repo.readAttendance(db, sessionId);
    },
    async recordAttendance(sessionId, input, user) {
      const { records } = parseAttendance(input);
      return transaction(db, async () => {
        const session = await repo.findSession(db, sessionId);
        if (!session) throw missing();
        await lockTraining(db, session.training_id);
        const parent = await training(db, session.training_id);
        assertTeaching(user, parent); assertAcademicOpen(parent);
        // Validar todo el lote antes de modificar, con padre bloqueado.
        for (const row of records) {
          const current = await enrollment(db, row.enrollment_id, user);
          if (current.training_id !== session.training_id || current.status !== 'inscrito') throw new HttpError(422, 'Todas las inscripciones deben estar activas y pertenecer a la sesión.');
        }
        const rows = [], timestamp = now();
        for (const row of records) rows.push(await repo.upsertAttendance(db, session.training_id, sessionId, row, user.id, timestamp));
        await audit(db, user.id, 'update', 'attendance', sessionId);
        return rows;
      });
    },
    async evaluate(id, input, user) {
      const value = parseEvaluation(input);
      return transaction(db, async () => {
        const initial = await enrollment(db, id, user);
        await lockTraining(db, initial.training_id);
        const current = await enrollment(db, id, user), parent = await training(db, current.training_id);
        assertTeaching(user, parent); assertAcademicOpen(parent);
        if (current.status !== 'inscrito') throw new HttpError(409, 'La inscripción está cancelada.');
        const result = await repo.upsertEvaluation(db, id, value, user.id, now());
        await audit(db, user.id, 'update', 'evaluation', id);
        return result;
      });
    },
    async issueCertificate(id, user) {
      return transaction(db, async () => {
        const initial = await enrollment(db, id, user);
        await lockTraining(db, initial.training_id);
        const current = await enrollment(db, id, user), parent = await training(db, current.training_id);
        const existing = await repo.certificateForEnrollment(db, id);
        if (existing) return { certificate: existing, created: false };
        if (!parent.certification_enabled || parent.status !== 'finalizada' || current.status !== 'inscrito'
          || current.session_count === 0 || current.attendance_recorded !== current.session_count
          || current.attendance_percentage < MIN_ATTENDANCE || !current.evaluation || current.evaluation.grade < PASSING_GRADE) {
          throw new HttpError(409, 'No cumple los requisitos: certificación habilitada, capacitación finalizada, inscripción activa, asistencia completa registrada con al menos 80 % y nota mínima 14.');
        }
        const timestamp = now(), code = `PS-${randomUUID()}`;
        const snapshot = { code, participant_name: current.participant_name, training_title: parent.title, training_code: parent.code,
          start_date: parent.start_date, end_date: parent.end_date, grade: current.evaluation.grade,
          attendance_percentage: current.attendance_percentage, issued_at: timestamp };
        const pdf = await createCertificatePdf(snapshot);
        const certificate = await repo.insertCertificate(db, id, code, user.id, timestamp, snapshot, pdf);
        await audit(db, user.id, 'create', 'certificate', certificate.id);
        return { certificate, created: true };
      });
    },
    async download(id, user) {
      const certificate = await repo.findCertificate(db, id);
      if (!certificate || certificate.status !== 'vigente'
        || !(user.permissions.includes('certificates.manage') || (user.permissions.includes('learning.view') && certificate.participant_id === user.id))) throw missing();
      return { code: certificate.code, pdf: certificate.pdf };
    },
  };
}
