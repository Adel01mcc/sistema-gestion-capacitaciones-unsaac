import { randomUUID } from 'node:crypto';
import { HttpError, paginated } from '../errors.js';
import { now, transaction } from '../db.js';
import { audit } from '../security.js';
import { PASSING_GRADE, MIN_ATTENDANCE } from '../constants.js';
import { assertTeaching, assertAcademicOpen, resultScope } from '../authorization/learning-policy.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { assertPermission } from '../authorization/user-policy.js';
import { lockTraining } from '../repositories/training-repository.js';
import * as repo from '../repositories/learning-repository.js';
import { createCertificatePdf } from './certificate-pdf.js';
import { parseLearningQuery, parseHistoryQuery, parseEvaluation, parseDocument } from '../validation/learning-validation.js';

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
function mayDownload(user, participantId) {
  return user.permissions.includes('certificates.manage')
    || (user.permissions.includes('learning.view') && participantId === user.id);
}

// El panel individual consume la misma forma en consulta, evaluación y emisión.
function resultView(row, user) {
  const { evaluation, certificate } = row;
  return {
    enrollment_id: row.id,
    attendance: row.attendance_percentage,
    evaluation: evaluation && { grade: String(evaluation.grade), observation: evaluation.observation },
    certificate: certificate && {
      id: certificate.id, type: certificate.type, issued_at: certificate.issued_at,
      downloadable: certificate.status === 'vigente' && mayDownload(user, row.participant_id),
    },
  };
}

function pageResponse({ rows, total }, filters) { return paginated(rows, total, filters.page, filters.pageSize); }

export function createLearningService(db) {
  const users = createUserRepository(db);
  return {
    async list(query, user, trainingId) {
      const filters = parseLearningQuery(query);
      if (trainingId !== undefined) {
        const parent = await training(db, trainingId);
        if (!user.permissions.some(p => ['trainings.manage','history.view','certificates.manage'].includes(p))) assertTeaching(user, parent);
      }
      return pageResponse(await repo.listEnrollments(db, resultScope(user), filters, { trainingId }), filters);
    },
    result: async (id, user) => resultView(await enrollment(db, id, user), user),
    async history(query, user) {
      const { participant_id, ...filters } = parseHistoryQuery(query);
      const participantId = participant_id ?? user.id;
      if (participantId !== user.id && !user.permissions.includes('history.view')) throw new HttpError(403, 'Solo puede consultar sus propios resultados.');
      return pageResponse(await repo.listEnrollments(db, resultScope(user), filters, { participantId }), filters);
    },
    async evaluate(id, input, user) {
      const value = parseEvaluation(input);
      return transaction(db, async () => {
        const initial = await enrollment(db, id, user);
        await lockTraining(db, initial.training_id);
        const current = await enrollment(db, id, user), parent = await training(db, current.training_id);
        const actor = await users.find(user.id);
        if (!actor?.active || !actor.permissions.includes('teaching.manage') || parent.instructor_id !== actor.id) throw missing();
        assertAcademicOpen(parent);
        if (current.status !== 'inscrito') throw new HttpError(409, 'La inscripción está cancelada.');
        const result = await repo.upsertEvaluation(db, id, value, user.id, now());
        await audit(db, user.id, 'update', 'evaluation', id);
        return resultView({ ...current, evaluation: result }, user);
      });
    },
    async issueCertificate(id, input, user) {
      const { type } = parseDocument(input);
      return transaction(db, async () => {
        const initial = await enrollment(db, id, user);
        await lockTraining(db, initial.training_id);
        const current = await enrollment(db, id, user), parent = await training(db, current.training_id);
        assertPermission(await users.find(user.id), 'certificates.manage');
        if (current.certificate) {
          if (current.certificate.status !== 'vigente' || current.certificate.type !== type)
            throw new HttpError(409, 'Ya se registró otro documento o se anuló la emisión.');
          return { data: resultView(current, user), created: false };
        }
        if (!parent.certification_enabled || parent.status !== 'finalizada' || current.status !== 'inscrito'
          || current.session_count === 0 || current.attendance_recorded !== current.session_count
          || current.attendance_percentage < MIN_ATTENDANCE || !current.evaluation || current.evaluation.grade < PASSING_GRADE) {
          throw new HttpError(409, 'No cumple los requisitos: certificación habilitada, capacitación finalizada, inscripción activa, asistencia completa registrada con al menos 80 % y nota mínima 14.');
        }
        const timestamp = now(), code = `PS-${randomUUID()}`;
        const snapshot = { code, type, participant_name: current.participant_name, training_title: parent.title, training_code: parent.code,
          start_date: parent.start_date, end_date: parent.end_date, grade: current.evaluation.grade,
          attendance_percentage: current.attendance_percentage, issued_at: timestamp };
        const pdf = await createCertificatePdf(snapshot);
        const certificate = await repo.insertCertificate(db, id, code, user.id, timestamp, snapshot, pdf);
        await audit(db, user.id, 'create', 'certificate', certificate.id);
        return { data: resultView({ ...current, certificate }, user), created: true };
      });
    },
    async download(id, user) {
      const certificate = await repo.findCertificate(db, id);
      if (!certificate || certificate.status !== 'vigente'
        || !mayDownload(user, certificate.participant_id)) throw missing();
      return { code: certificate.code, pdf: certificate.pdf };
    },
  };
}
