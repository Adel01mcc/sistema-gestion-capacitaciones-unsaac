export interface User {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  document: string | null;
  active: boolean;
  department: string;
  specialty: string;
  roles: string[];
  permissions: string[];
}

export interface Role {
  id: number;
  code: string;
  name: string;
  permissions: string[];
}

export interface Permission { code: string; name: string }
export type TrainingStatus = 'planificada' | 'programada' | 'en_curso' | 'finalizada' | 'cancelada';
export interface SiteSummary {
  id: number;
  name: string;
  active: boolean;
}

export interface Training {
  id: number;
  code: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  modality: 'presencial' | 'virtual' | 'hibrida';
  location: string;
  capacity: number;
  status: TrainingStatus;
  instructor_id: number | null;
  instructor_name: string | null;
  responsible_id: number;
  enrolled_count: number;
  available_seats: number;
  certification_enabled: boolean;
  sites?: SiteSummary[];
}

export interface EnrollmentResult extends Enrollment {
  training_title: string; training_code: string; training_status: TrainingStatus; certification_enabled: boolean;
  attendance_percentage: number | null; attendance_recorded: number; session_count: number;
  attendance: { id: number; session_id: number; status: 'presente' | 'ausente' | 'tardanza' }[];
  evaluation: { grade: number; observation: string } | null;
  certificate: { id: number; type: 'certificado' | 'constancia'; code: string; status: 'vigente' | 'anulado'; issued_at: string } | null;
}

export interface TrainingSession {
  id: number;
  training_id: number;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }
export interface Enrollment { id: number; training_id: number; participant_id: number; participant_name: string; status: 'inscrito' | 'cancelado' }
export interface TrainingDetail extends Training { sessions: TrainingSession[]; enrollments: Enrollment[] }
export type AttendanceStatus = 'presente' | 'ausente' | 'tardanza';
export interface AttendanceRecord { enrollment_id: number; status: AttendanceStatus }
export interface ListResponse<T> { data: T[]; meta: PageMeta }
export interface DashboardData {
  trainings: number;
  users: number;
  roles: number;
  enrollments: number;
  certificates: number;
  upcoming: Training[];
}

export const statusLabels: Record<TrainingStatus, string> = {
  planificada: 'Planificada', programada: 'Programada', en_curso: 'En curso',
  finalizada: 'Finalizada', cancelada: 'Cancelada',
};
export const roleLabels: Record<string, string> = {
  administrador: 'Administrador', coordinador: 'Coordinador', instructor: 'Instructor',
  participante: 'Participante', rrhh: 'Recursos humanos', gerencia: 'Gerencia',
};
export const modalityLabels = { presencial: 'Presencial', virtual: 'Virtual', hibrida: 'Híbrida' };
