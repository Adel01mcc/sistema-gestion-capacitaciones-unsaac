export async function insertTrainingReschedule(db, entry) {
  return db.prepare(
    `INSERT INTO training_reschedules (
      training_id,
      previous_start_date,
      previous_end_date,
      new_start_date,
      new_end_date,
      reason,
      rescheduled_by,
      created_at
    ) VALUES (?,?,?,?,?,?,?,?)
    RETURNING id, training_id, previous_start_date, previous_end_date,
      new_start_date, new_end_date, reason, rescheduled_by, created_at`,
  ).get(
    entry.trainingId,
    entry.previousStartDate,
    entry.previousEndDate,
    entry.newStartDate,
    entry.newEndDate,
    entry.reason,
    entry.rescheduledBy,
    entry.createdAt,
  );
}

export async function listTrainingReschedules(db, trainingId) {
  return db.prepare(
    `SELECT r.id, r.training_id,
      r.previous_start_date, r.previous_end_date,
      r.new_start_date, r.new_end_date,
      r.reason, r.rescheduled_by,
      TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS rescheduled_by_name,
      r.created_at
    FROM training_reschedules r
    JOIN users u ON u.id = r.rescheduled_by
    WHERE r.training_id = ?
    ORDER BY r.created_at DESC, r.id DESC`,
  ).all(trainingId);
}
