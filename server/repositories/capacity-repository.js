// Fragmento interno constante, nunca construido con parámetros del cliente.
export const activeEnrollmentCountSql = "(SELECT COUNT(*) FROM enrollments e WHERE e.training_id=t.id AND e.status='inscrito')";

export async function findCapacity(db, trainingId) {
  return db.prepare(`SELECT t.id,t.capacity,t.status,${activeEnrollmentCountSql} AS enrolled_count FROM trainings t WHERE t.id=?`).get(trainingId);
}
