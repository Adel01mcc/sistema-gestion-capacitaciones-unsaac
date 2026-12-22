import { HttpError } from '../errors.js';

// Fragmentos SQL internos: todas las identidades siguen siendo parámetros.
export function trainingScope(user) {
  if (user.permissions.some(p => ['trainings.manage','trainings.view_all'].includes(p))) return { where: '1=1', args: [] };
  const clauses = [], args = [];
  if (user.permissions.includes('teaching.manage')) { clauses.push('t.instructor_id=?'); args.push(user.id); }
  if (user.permissions.includes('learning.view')) {
    clauses.push("EXISTS(SELECT 1 FROM enrollments own WHERE own.training_id=t.id AND own.participant_id=? AND own.status='inscrito')"); args.push(user.id);
  }
  return { where: clauses.join(' OR ') || '0=1', args };
}

export function resultScope(user) {
  if (user.permissions.some(p => ['trainings.manage','people.manage','history.view','certificates.manage'].includes(p))) return { where: '1=1', args: [] };
  const clauses = [], args = [];
  if (user.permissions.includes('teaching.manage')) { clauses.push('t.instructor_id=?'); args.push(user.id); }
  if (user.permissions.includes('learning.view')) { clauses.push('e.participant_id=?'); args.push(user.id); }
  return { where: clauses.join(' OR ') || '0=1', args };
}

export function assertTeaching(user, training) {
  if (user.permissions.includes('trainings.manage')) return;
  if (user.permissions.includes('teaching.manage') && training.instructor_id === user.id) return;
  throw new HttpError(404, 'La capacitación no existe o no está disponible para su cuenta.');
}

export function assertAcademicOpen(training) {
  if (['finalizada','cancelada'].includes(training.status)) throw new HttpError(409, 'La capacitación cerrada no admite cambios académicos.');
}
