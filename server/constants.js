export const PERMISSIONS = {
  'users.manage': 'Gestionar usuarios',
  'roles.manage': 'Gestionar roles y permisos',
  'trainings.manage': 'Gestionar capacitaciones',
  'trainings.view_all': 'Consultar todas las capacitaciones',
  'people.manage': 'Gestionar instructores y participantes',
  'teaching.manage': 'Consultar capacitaciones asignadas como instructor',
  'learning.view': 'Consultar capacitaciones inscritas',
  'history.view': 'Consultar historial de trabajadores',
  'reports.view': 'Consultar reportes',
  'certificates.manage': 'Gestionar certificados',
  // Sprint 3: las bases existentes los reciben en 005_organization y 007_training_requirements.
  'workers.manage': 'Gestionar trabajadores por sede y área',
  'requirements.manage': 'Gestionar requisitos de capacitación',
};
export const ROLES = [
  { code: 'administrador', name: 'Administrador', permissions: Object.keys(PERMISSIONS) },
  { code: 'coordinador', name: 'Coordinador', permissions: ['trainings.manage', 'trainings.view_all', 'people.manage', 'certificates.manage'] },
  { code: 'instructor', name: 'Instructor', permissions: ['teaching.manage'] },
  { code: 'participante', name: 'Participante', permissions: ['learning.view'] },
  { code: 'rrhh', name: 'Recursos humanos', permissions: ['history.view', 'trainings.view_all', 'reports.view', 'workers.manage', 'requirements.manage'] },
  { code: 'gerencia', name: 'Gerencia', permissions: ['reports.view', 'trainings.view_all'] },
];
export const TRAINING_STATUSES = ['planificada', 'programada', 'en_curso', 'finalizada', 'cancelada'];
export const MODALITIES = ['presencial', 'virtual', 'hibrida'];
export const ATTENDANCE_STATUSES = ['presente', 'ausente', 'tardanza'];
export const GRADE_MIN = 0;
export const GRADE_MAX = 20;
export const PASSING_GRADE = 14;
export const MIN_ATTENDANCE = 80;
// HU-27: estados «pendientes» que admiten reprogramación explícita con motivo.
export const RESCHEDULABLE_STATUSES = ['planificada', 'programada'];
// HU-23: criterios de cumplimiento admitidos por un requisito de capacitación.
export const COMPLIANCE_RULES = ['inscripcion', 'asistencia', 'aprobacion'];
export const COMPLIANCE_STATUSES = ['cumple', 'pendiente', 'exento'];
export const TRANSITIONS = {
  planificada: ['programada', 'cancelada'],
  programada: ['planificada', 'en_curso', 'cancelada'],
  en_curso: ['finalizada', 'cancelada'],
  finalizada: [],
  cancelada: [],
};
