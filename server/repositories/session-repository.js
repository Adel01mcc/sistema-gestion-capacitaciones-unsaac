export async function listTrainingSessions(db, trainingId) {
  return db.prepare('SELECT * FROM training_sessions WHERE training_id=? ORDER BY date,start_time,id').all(trainingId);
}

export async function insertTrainingSession(db, trainingId, value, timestamp) {
  const result = await db.prepare('INSERT INTO training_sessions(training_id,date,title,start_time,end_time,created_at) VALUES(?,?,?,?,?,?)')
    .run(trainingId, value.date, value.title, value.start_time, value.end_time, timestamp);
  return db.prepare('SELECT * FROM training_sessions WHERE id=?').get(Number(result.lastInsertRowid));
}

export async function hasSessionOnDate(db, trainingId, date) {
  return Boolean(await db.prepare('SELECT 1 FROM training_sessions WHERE training_id=? AND date=?').get(trainingId, date));
}

export async function hasSessionsOutside(db, trainingId, value) {
  return Boolean(await db.prepare('SELECT 1 FROM training_sessions WHERE training_id=? AND (date<? OR date>? OR start_time<? OR end_time>?) LIMIT 1')
    .get(trainingId, value.start_date, value.end_date, value.start_time, value.end_time));
}

// HU-27: detalle de las sesiones que impiden un intervalo; no se trasladan solas.
export async function listSessionsOutside(db, trainingId, value) {
  return db.prepare('SELECT id,date,title,start_time,end_time FROM training_sessions WHERE training_id=? AND (date<? OR date>? OR start_time<? OR end_time>?) ORDER BY date,start_time,id')
    .all(trainingId, value.start_date, value.end_date, value.start_time, value.end_time);
}
