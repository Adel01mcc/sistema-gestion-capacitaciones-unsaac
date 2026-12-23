const fields = ['start_date', 'end_date', 'start_time', 'end_time'];
const snapshot = (row, prefix) => Object.fromEntries(fields.map(field => [field, row[`${prefix}_${field}`]]));
function hydrate(row) {
  return row ? {
    id: row.id, training_id: row.training_id, changed_by: row.changed_by,
    origin: row.origin, reason: row.reason,
    before: snapshot(row, 'before'), after: snapshot(row, 'after'), created_at: row.created_at,
  } : null;
}

// El consumidor mantiene el bloqueo de la capacitación durante la transacción.
export async function saveTrainingSchedule(db, trainingId, value, timestamp) {
  await db.prepare('UPDATE trainings SET start_date=?,end_date=?,start_time=?,end_time=?,updated_at=? WHERE id=?')
    .run(value.start_date, value.end_date, value.start_time, value.end_time, timestamp, trainingId);
}

export async function insertRescheduling(db, trainingId, before, after, actorId, timestamp, reason, origin = 'reschedule') {
  const result = await db.prepare(`INSERT INTO training_reschedulings
    (training_id,changed_by,origin,reason,before_start_date,before_end_date,before_start_time,before_end_time,
    after_start_date,after_end_date,after_start_time,after_end_time,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`)
    .run(trainingId, actorId, origin, reason,
      before.start_date, before.end_date, before.start_time, before.end_time,
      after.start_date, after.end_date, after.start_time, after.end_time, timestamp);
  return hydrate(await db.prepare('SELECT * FROM training_reschedulings WHERE id=?').get(result.lastInsertRowid));
}

export async function searchReschedulings(db, trainingId, { page, pageSize }, scope) {
  // scope es un fragmento fijo del servicio; nunca recibe SQL del cliente.
  const where = `h.training_id=? AND (${scope.where})`;
  const args = [trainingId, ...scope.args];
  const total = (await db.prepare(`SELECT COUNT(*) AS total FROM training_reschedulings h JOIN trainings t ON t.id=h.training_id WHERE ${where}`).get(...args)).total;
  const rows = await db.prepare(`SELECT h.* FROM training_reschedulings h JOIN trainings t ON t.id=h.training_id
    WHERE ${where} ORDER BY h.created_at DESC,h.id DESC LIMIT ? OFFSET ?`).all(...args, pageSize, (page - 1) * pageSize);
  return { rows: rows.map(hydrate), total };
}
