export const findSessionContext = (db, id) => db.prepare(`SELECT s.*,t.status AS training_status,t.instructor_id
  FROM training_sessions s JOIN trainings t ON t.id=s.training_id WHERE s.id=?`).get(id);
export const ownActiveEnrollment = (db, trainingId, participantId) => db.prepare("SELECT id FROM enrollments WHERE training_id=? AND participant_id=? AND status='inscrito'").get(trainingId, participantId);
export const readSessionAttendance = (db, sessionId, participantId = null) => db.prepare(`SELECT a.enrollment_id,a.status
  FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id WHERE a.session_id=?${participantId === null ? '' : " AND e.participant_id=? AND e.status='inscrito'"} ORDER BY a.enrollment_id`)
  .all(sessionId, ...(participantId === null ? [] : [participantId]));
export const lockSessionEnrollments = (db, trainingId, ids) => db.prepare(`SELECT id,status FROM enrollments
  WHERE training_id=? AND id IN (${ids.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`).all(trainingId, ...ids);
export const saveAttendance = (db, sessionId, record, actorId, timestamp) => db.prepare(`INSERT INTO attendance(enrollment_id,session_id,status,recorded_by,updated_at) VALUES (?,?,?,?,?)
  ON CONFLICT(enrollment_id,session_id) DO UPDATE SET status=EXCLUDED.status,recorded_by=EXCLUDED.recorded_by,updated_at=EXCLUDED.updated_at RETURNING id`)
  .run(record.enrollment_id, sessionId, record.status, actorId, timestamp);
