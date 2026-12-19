export function listTrainingSessions(db, trainingId) {
  // Compatibilidad con bases anteriores usadas al verificar migraciones incrementales.
  // createDatabase normal aplica 006 antes de abrir la API; no se ocultan errores SQL.
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='training_sessions'").get()) return [];
  return db.prepare('SELECT * FROM training_sessions WHERE training_id=? ORDER BY date,start_time,id').all(trainingId);
}

export function insertTrainingSession(db, trainingId, value, timestamp) {
  const result = db.prepare('INSERT INTO training_sessions(training_id,date,title,start_time,end_time,created_at) VALUES(?,?,?,?,?,?)')
    .run(trainingId, value.date, value.title, value.start_time, value.end_time, timestamp);
  return db.prepare('SELECT * FROM training_sessions WHERE id=?').get(Number(result.lastInsertRowid));
}

export function hasSessionOnDate(db, trainingId, date) {
  return Boolean(db.prepare('SELECT 1 FROM training_sessions WHERE training_id=? AND date=?').get(trainingId, date));
}

export function hasSessionsOutside(db, trainingId, value) {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='training_sessions'").get()) return false;
  return Boolean(db.prepare('SELECT 1 FROM training_sessions WHERE training_id=? AND (date<? OR date>? OR start_time<? OR end_time>?) LIMIT 1')
    .get(trainingId, value.start_date, value.end_date, value.start_time, value.end_time));
}
