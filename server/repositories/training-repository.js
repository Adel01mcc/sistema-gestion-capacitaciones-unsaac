import { searchPattern } from '../errors.js';
import { activeEnrollmentCountSql } from './capacity-repository.js';
import { attachSitesToTrainings } from './site-repository.js';

const select = `SELECT t.*, CASE WHEN i.id IS NULL THEN NULL ELSE TRIM(CONCAT(i.first_name, ' ', i.last_name)) END AS instructor_name, ${activeEnrollmentCountSql} AS enrolled_count, t.capacity-${activeEnrollmentCountSql} AS available_seats FROM trainings t LEFT JOIN users i ON i.id=t.instructor_id`;

// scope.where sólo recibe fragmentos definidos por el servicio, nunca texto del cliente.
export async function findTraining(db, id, scope) {
  const row = await db.prepare(`${select} WHERE t.id=? AND (${scope.where})`).get(id, ...scope.args);
  if (!row) return row;
  const [hydrated] = await attachSitesToTrainings(db, [row]);
  return hydrated;
}

// Invocar dentro de transaction(): serializa reglas sobre cupos, sesiones y estado.
export async function lockTraining(db, id) {
  return db.prepare('SELECT id FROM trainings WHERE id=? FOR UPDATE').get(id);
}

export async function searchTrainings(db, filters, scope) {
  const { page, pageSize, search, status, from, to } = filters;
  let where = `(${scope.where}) AND (LOWER(t.title) LIKE LOWER(?) ESCAPE '!' OR LOWER(t.code) LIKE LOWER(?) ESCAPE '!')`;
  const args = [...scope.args, searchPattern(search), searchPattern(search)];
  if (status) { where += ' AND t.status=?'; args.push(status); }
  if (from) { where += ' AND t.start_date>=?'; args.push(from); }
  if (to) { where += ' AND t.start_date<=?'; args.push(to); }
  const total = (await db.prepare(`SELECT COUNT(*) AS total FROM trainings t WHERE ${where}`).get(...args)).total;
  const rows = await db.prepare(`${select} WHERE ${where} ORDER BY t.start_date DESC,t.id DESC LIMIT ? OFFSET ?`).all(...args, pageSize, (page - 1) * pageSize);
  return { rows: await attachSitesToTrainings(db, rows), total };
}

export async function isActiveInstructor(db, id) {
  return Boolean(await db.prepare(`SELECT 1 FROM users u
    JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
    WHERE u.id=? AND u.active=1 AND r.code='instructor' FOR UPDATE OF u,ur,r`).get(id));
}

export async function trainingCodeExists(db, code, excludingId = 0) {
  return Boolean(await db.prepare('SELECT 1 FROM trainings WHERE LOWER(code)=LOWER(?) AND id<>?').get(code, excludingId));
}

export async function insertTraining(db, value, responsibleId, timestamp) {
  const result = await db.prepare('INSERT INTO trainings (code,title,description,start_date,end_date,start_time,end_time,modality,location,capacity,status,instructor_id,responsible_id,created_at,updated_at,certification_enabled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(value.code, value.title, value.description, value.start_date, value.end_date, value.start_time, value.end_time, value.modality, value.location, value.capacity, value.status, value.instructor_id, responsibleId, timestamp, timestamp, value.certification_enabled ?? true);
  return Number(result.lastInsertRowid);
}

export async function saveTraining(db, id, value, timestamp) {
  await db.prepare('UPDATE trainings SET code=?,title=?,description=?,start_date=?,end_date=?,start_time=?,end_time=?,modality=?,location=?,capacity=?,status=?,instructor_id=?,updated_at=?,certification_enabled=? WHERE id=?').run(value.code, value.title, value.description, value.start_date, value.end_date, value.start_time, value.end_time, value.modality, value.location, value.capacity, value.status, value.instructor_id, timestamp, value.certification_enabled, id);
}

export async function readTrainingDashboard(db, scope, today, includeAccounts, learningScope = scope) {
  const trainings = (await db.prepare(`SELECT COUNT(*) AS total FROM trainings t WHERE ${scope.where}`).get(...scope.args)).total;
  const upcoming = await db.prepare(`${select} WHERE (${scope.where}) AND t.status IN ('planificada','programada') AND t.start_date>=? ORDER BY t.start_date,t.start_time,t.id LIMIT 5`).all(...scope.args, today);
  const enrollments = (await db.prepare(`SELECT COUNT(*) AS total FROM enrollments e JOIN trainings t ON t.id=e.training_id WHERE e.status='inscrito' AND (${learningScope.where})`).get(...learningScope.args)).total;
  const users = includeAccounts ? (await db.prepare('SELECT COUNT(*) AS total FROM users').get()).total : null;
  const roles = includeAccounts ? (await db.prepare('SELECT COUNT(*) AS total FROM roles').get()).total : null;
  const certificates = (await db.prepare(`SELECT COUNT(*) AS total FROM certificates c JOIN enrollments e ON e.id=c.enrollment_id JOIN trainings t ON t.id=e.training_id WHERE c.status='vigente' AND (${learningScope.where})`).get(...learningScope.args)).total;
  return { trainings, users, roles, enrollments, certificates, upcoming };
}
