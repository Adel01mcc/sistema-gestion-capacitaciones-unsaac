// Fragmento interno constante, nunca construido con parámetros del cliente.
export const activeEnrollmentCountSql = "(SELECT COUNT(*) FROM enrollments e WHERE e.training_id=t.id AND e.status='inscrito')";

// Los ensayos históricos de migración abren deliberadamente esquemas anteriores
// a 004. Sin la tabla no puede haber inscripciones; no se ocultan otros errores.
export const hasEnrollmentTable = db => Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='enrollments'").get());
export const enrollmentCountExpression = db => hasEnrollmentTable(db) ? activeEnrollmentCountSql : '0';

export function findCapacity(db, trainingId) {
  return db.prepare(`SELECT t.id,t.capacity,t.status,${enrollmentCountExpression(db)} AS enrolled_count FROM trainings t WHERE t.id=?`).get(trainingId);
}
