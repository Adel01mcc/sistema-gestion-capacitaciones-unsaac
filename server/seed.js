import { pathToFileURL } from 'node:url';
import { createDatabase, now } from './db.js';
import { createUser, passwordSchema } from './services/user-service.js';
import { createTraining } from './services/training-service.js';
import { insertSite } from './repositories/site-repository.js';
import { siteNameKey } from './validation/site-validation.js';
import { validate } from './errors.js';
import { hydrateUser } from './security.js';

export async function seedDemo(db, password, email = 'admin@demo.test') {
  validate(passwordSchema, password);
  const fixtures = [
    { email, first_name: 'Administración', last_name: 'Demostración', roles: ['administrador'] },
    { email: 'coordinacion@demo.test', first_name: 'Coordinación', last_name: 'Demostración', roles: ['coordinador'] },
    { email: 'instructor@demo.test', first_name: 'Instructor', last_name: 'Demostración', roles: ['instructor'], specialty: 'Productos ficticios' },
    { email: 'participante@demo.test', first_name: 'Participante', last_name: 'Demostración', roles: ['participante'] },
  ];
  for (const user of fixtures) {
    if (!await db.prepare('SELECT 1 FROM users WHERE email=?').get(user.email)) await createUser(db, { ...user, password }, null);
  }
  const timestamp = now();
  for (const name of ['Sede Cusco · demostración', 'Sede Lima · demostración']) {
    const key = siteNameKey(name);
    if (!await db.prepare('SELECT 1 FROM sites WHERE normalized_name=?').get(key)) {
      await insertSite(db, name, key, true, timestamp);
    }
  }
  const adminId = (await db.prepare('SELECT id FROM users WHERE email=?').get(email)).id;
  const instructorId = (await db.prepare("SELECT id FROM users WHERE email='instructor@demo.test'").get()).id;
  const admin = await hydrateUser(db, adminId);
  const day = offset => { const date = new Date(); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); };
  for (const [code, title, offset, status] of [['DEMO-001', 'Conocimiento de productos · demostración', 7, 'planificada'], ['DEMO-002', 'Atención al cliente · demostración', 14, 'programada']]) {
    if (!await db.prepare('SELECT 1 FROM trainings WHERE code=?').get(code)) await createTraining(db, { code, title, description: 'Información totalmente ficticia para pruebas académicas.', start_date: day(offset), end_date: day(offset), start_time: '09:00', end_time: '11:00', modality: 'presencial', location: 'Sala ficticia de demostración', capacity: 20, status, instructor_id: instructorId }, admin);
  }
  const hasWorkers = await db.prepare("SELECT to_regclass('training_mandatory_targets') AS rel").get();
  if (hasWorkers?.rel) {
    const cusco = await db.prepare('SELECT id FROM sites WHERE normalized_name=?').get(siteNameKey('Sede Cusco · demostración'));
    const participantRow = await db.prepare("SELECT id FROM users WHERE email='participante@demo.test'").get();
    const demoCourse = await db.prepare("SELECT id FROM trainings WHERE code='DEMO-002'").get();
    if (cusco && participantRow && demoCourse) {
      const areaName = 'Operaciones · demostración';
      const areaKey = siteNameKey(areaName);
      let area = await db.prepare('SELECT id FROM areas WHERE site_id=? AND normalized_name=?').get(cusco.id, areaKey);
      if (!area) {
        area = await db.prepare(
          'INSERT INTO areas (site_id,name,normalized_name,active,created_at,updated_at) VALUES (?,?,?,?,?,?) RETURNING id',
        ).get(cusco.id, areaName, areaKey, 1, timestamp, timestamp);
      }
      if (!await db.prepare('SELECT 1 FROM workers WHERE user_id=?').get(participantRow.id)) {
        await db.prepare(
          'INSERT INTO workers (user_id,site_id,area_id,active,created_at,updated_at) VALUES (?,?,?,?,?,?)',
        ).run(participantRow.id, cusco.id, area.id, 1, timestamp, timestamp);
      }
      if (!await db.prepare('SELECT 1 FROM training_mandatory_targets WHERE training_id=? AND site_id=? AND area_id=?').get(demoCourse.id, cusco.id, area.id)) {
        await db.prepare(
          'INSERT INTO training_mandatory_targets (training_id,site_id,area_id,created_at) VALUES (?,?,?,?)',
        ).run(demoCourse.id, cusco.id, area.id, timestamp);
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.SEED_ADMIN_PASSWORD) {
    console.error('Defina SEED_ADMIN_PASSWORD en .env con al menos 12 caracteres. No existe una contraseña predeterminada.');
    process.exitCode = 1;
  } else {
    const db = await createDatabase();
    try { await seedDemo(db, process.env.SEED_ADMIN_PASSWORD, process.env.SEED_ADMIN_EMAIL || 'admin@demo.test'); console.log('Datos ficticios preparados. Las cuatro cuentas usan la contraseña local indicada; las cuentas existentes no se modifican.'); }
    catch (error) { console.error('No se pudo preparar la semilla:', error.code || 'VALIDATION_ERROR'); process.exitCode = 1; }
    finally { await db.close(); }
  }
}
