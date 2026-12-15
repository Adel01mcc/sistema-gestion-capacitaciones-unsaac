import type { Training, User } from './types.ts';

export type Site = { id: number; name: string; active: boolean };
export type Area = Site & { site_id: number };
export type Identity = Pick<User, 'id' | 'first_name' | 'last_name' | 'active'>;
export type Worker = Identity & { site_id: number; area_id: number; site_name: string; area_name: string };
export type Session = { id: number; training_id: number; title: string; date: string };
export type Enrollment = {
  id: number;
  training_id: number;
  participant_id: number;
  status: 'inscrito' | 'cancelado';
};
export type Member = Enrollment & { participant_name: string };
export type Summary = Pick<Training, 'id' | 'title' | 'code' | 'status' | 'start_date' | 'end_date'
  | 'start_time' | 'end_time' | 'instructor_name' | 'modality' | 'location'>;
export type OwnEnrollment = Enrollment & { training: Summary };
export type Attendance = { id: number; session_id: number; enrollment_id: number; status: string };
