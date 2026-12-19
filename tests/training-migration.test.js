import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createTestDatabase } from './database.js';

const migration = '002_integrity.sql';
const triggerNames = ['enrollments_capacity_insert', 'enrollments_capacity_update', 'training_sessions_validate_insert', 'training_sessions_validate_update', 'trainings_capacity_update', 'trainings_preserve_sessions'];
const input = { code: 'CAL-001', title: 'Capacitación ficticia', start_date: '2027-01-20', end_date: '2027-01-20', start_time: '09:00', end_time: '11:00', modality: 'presencial', location: 'Sala ficticia', capacity: 10, status: 'planificada', instructor_id: 1, responsible_id: 1, created_at: '2026-11-17T12:00:00.000Z', updated_at: '2026-11-17T12:00:00.000Z' };

async function insertTraining(db, overrides = {}) {
  const value = { ...input, ...overrides };
  const keys = Object.keys(value);
  return db.prepare(`INSERT INTO trainings (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(value));
}
async function legacyFixture(t) {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'training-postgresql-migration-'));
  const migrationsDirectory = join(directory, 'migrations');
  mkdirSync(migrationsDirectory);
  writeFileSync(join(migrationsDirectory, '001_schema.sql'), readFileSync(new URL('../server/migrations/postgresql/001_schema.sql', import.meta.url)));
  const context = { migrationsDirectory, db: await createTestDatabase({ migrationsDirectory }) };
  t.after(async () => {
    try { await context.db.cleanup(); }
    finally {
      if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera de .verification.');
      rmSync(directory, { recursive: true, force: true });
    }
  });
  await context.db.prepare('INSERT INTO users (first_name,last_name,email,password_hash,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('Persona', 'Ficticia', 'calendar@demo.test', 'fixture-no-login', input.created_at, input.updated_at);
  context.installMigration = () => writeFileSync(join(migrationsDirectory, migration), readFileSync(new URL(`../server/migrations/postgresql/${migration}`, import.meta.url)));
  context.reopen = async (options = {}) => { context.db = await context.db.reopen({ migrationsDirectory, ...options }); };
  return context;
}
async function triggers(db) {
  return (await db.prepare('SELECT t.tgname AS name FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND NOT t.tgisinternal ORDER BY t.tgname COLLATE "C"').all(db.config.schema)).map(row => row.name);
}

test('HU-03/HU-04 PostgreSQL: migrar 001 a 002 conserva registros, auditoría, permisos personalizados y FK; reapertura idempotente', async t => {
  const context = await legacyFixture(t);
  const db = context.db;
  const id = Number((await insertTraining(db)).lastInsertRowid);
  await db.prepare("INSERT INTO audit_log (user_id,action,entity,entity_id,created_at) VALUES (1,'create','training',?,?)").run(id, input.created_at);
  await db.prepare("UPDATE roles SET name='Coordinación personalizada' WHERE code='coordinador'").run();
  await db.prepare("DELETE FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='coordinador') AND permission_code='certificates.manage'").run();
  const before = await db.prepare('SELECT * FROM trainings WHERE id=?').get(id);
  const auditBefore = await db.prepare('SELECT * FROM audit_log').all();
  const permissionsBefore = await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  context.installMigration();
  await context.reopen();
  await context.reopen();
  assert.deepEqual(await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(id), before);
  assert.deepEqual(await context.db.prepare('SELECT * FROM audit_log').all(), auditBefore);
  assert.deepEqual(await context.db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissionsBefore);
  assert.equal((await context.db.prepare("SELECT name FROM roles WHERE code='coordinador'").get()).name, 'Coordinación personalizada');
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM schema_migrations WHERE version=?').get(migration)).n, 1);
  const expectedChecksum = createHash('sha256').update(readFileSync(join(context.migrationsDirectory, migration), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  assert.equal((await context.db.prepare('SELECT checksum FROM schema_migrations WHERE version=?').get(migration)).checksum, expectedChecksum);
  assert.ok((await context.db.prepare("SELECT COUNT(*) AS n FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_namespace n ON n.oid=c.connamespace WHERE n.nspname=? AND c.contype='f'").get(context.db.config.schema)).n>0);
  assert.deepEqual(await triggers(context.db), triggerNames);
  await assert.rejects(context.db.prepare('UPDATE trainings SET responsible_id=999999 WHERE id=?').run(id), { code: '23503' });
  assert.deepEqual(await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(id), before);
});

test('HU-03/HU-04 PostgreSQL: SQL rechaza INSERT y UPDATE de fechas/horas inválidas sin alterar registros', async t => {
  const context = await legacyFixture(t);
  context.installMigration();
  await context.reopen();
  const db = context.db;
  const id = Number((await insertTraining(db)).lastInsertRowid);
  const before = await db.prepare('SELECT * FROM trainings WHERE id=?').get(id);
  const invalid = [
    { start_date: '2027-02-30', end_date: '2027-03-01' }, { end_date: '2027-02-30' },
    { start_date: '2023-02-29', end_date: '2023-03-01' }, { start_date: '2027-1-01', end_date: '2027-1-01' },
    { start_date: '2027-13-01', end_date: '2027-13-01' }, { start_date: '2027-01-01T00:00:00Z', end_date: '2027-01-02' },
    { start_date: null }, { end_date: null }, { start_time: '25:00', end_time: '26:00' },
    { start_time: '09:60' }, { start_time: '9:00' }, { end_time: '24:00' }, { end_time: '11:00:00' },
    { start_time: null }, { end_time: null },
  ];
  const constraintError = error => ['23514', '23502', '22001', '22P02'].includes(error.code);
  for (const [index, overrides] of invalid.entries()) {
    await assert.rejects(insertTraining(db, { code: `INVALID-${index}`, ...overrides }), constraintError);
    const keys = Object.keys(overrides);
    await assert.rejects(db.prepare(`UPDATE trainings SET ${keys.map(key => `${key}=?`).join(',')} WHERE id=?`).run(...Object.values(overrides), id), constraintError);
    assert.deepEqual(await db.prepare('SELECT * FROM trainings WHERE id=?').get(id), before);
  }
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM trainings').get()).n, 1);
  for (const date of ['0000-02-29', '2024-02-29', '9999-12-31']) {
    await insertTraining(db, { code: `VALID-${date}`, start_date: date, end_date: date, start_time: '00:00', end_time: '23:59' });
  }
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM trainings').get()).n, 4);
});

for (const [label, failingStatement, errorCode] of [
  ['sentencia inexistente', 'INSERT INTO migration_table_that_does_not_exist(id) VALUES (1);', '42P01'],
  ['referencia inexistente', 'INSERT INTO user_roles(user_id,role_id) VALUES (999999,1);', '23503'],
]) {
  test(`AD-76 PostgreSQL: migración con ${label} conserva históricos y no registra versión, con rollback de DDL y datos`, async t => {
    const context = await legacyFixture(t);
    await insertTraining(context.db);
    const before = await context.db.prepare('SELECT * FROM trainings').all();
    const version = '003_failing_probe.sql';
    writeFileSync(join(context.migrationsDirectory, version), `CREATE TABLE IF NOT EXISTS migration_probe(id INT PRIMARY KEY);\n${failingStatement}`);
    await assert.rejects(context.reopen(), { code: errorCode });
    await context.reopen({ migrate: false });
    assert.deepEqual(await context.db.prepare('SELECT * FROM trainings').all(), before);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM schema_migrations WHERE version=?').get(version)).n, 0);
    assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get()).n, 1);
    assert.equal((await context.db.prepare("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=? AND table_name='migration_probe'").get(context.db.config.schema)).n, 0, 'PostgreSQL revierte el DDL de la migración fallida.');
    
    assert.deepEqual(await triggers(context.db), []);
  });
}

test('AD-76 PostgreSQL: reintentar una migración DDL fallida completa la versión sin perder datos y permite reapertura', async t => {
  const context = await legacyFixture(t);
  const id = Number((await insertTraining(context.db)).lastInsertRowid);
  const before = await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(id);
  const version = '003_retry_probe.sql';
  const path = join(context.migrationsDirectory, version);
  writeFileSync(path, 'CREATE TABLE IF NOT EXISTS migration_probe(id INT PRIMARY KEY); INSERT INTO absent_retry_table(id) VALUES (1);');
  await assert.rejects(context.reopen(), { code: '42P01' });
  writeFileSync(path, 'CREATE TABLE IF NOT EXISTS migration_probe(id INT PRIMARY KEY); INSERT INTO migration_probe(id) VALUES (1) ON CONFLICT(id) DO NOTHING;');
  context.installMigration();
  await context.reopen();
  await context.reopen();
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM migration_probe').get()).n, 1);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM schema_migrations WHERE version=?').get(version)).n, 1);
  assert.deepEqual(await context.db.prepare('SELECT * FROM trainings WHERE id=?').get(id), before);
  assert.deepEqual(await triggers(context.db), triggerNames);
});

test('AD-76 PostgreSQL: un checksum modificado impide reaplicar SQL y conserva datos, permisos y versión originales', async t => {
  const context = await legacyFixture(t);
  await insertTraining(context.db);
  const before = await context.db.prepare('SELECT * FROM trainings').all();
  const stored = await context.db.prepare("SELECT * FROM schema_migrations WHERE version='001_schema.sql'").get();
  const permissions = await context.db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  const schemaPath = join(context.migrationsDirectory, '001_schema.sql');
  writeFileSync(schemaPath, readFileSync(schemaPath, 'utf8') + '\nCREATE TABLE forbidden_checksum_probe(id INT);\n');
  await assert.rejects(context.reopen(), /cambió después de aplicarse/);
  await context.reopen({ migrate: false });
  assert.deepEqual(await context.db.prepare('SELECT * FROM trainings').all(), before);
  assert.deepEqual(await context.db.prepare("SELECT * FROM schema_migrations WHERE version='001_schema.sql'").get(), stored);
  assert.deepEqual(await context.db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissions);
  assert.equal((await context.db.prepare("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=? AND table_name='forbidden_checksum_probe'").get(context.db.config.schema)).n, 0);
});

test('AD-53/AD-76 PostgreSQL: escritura con snapshot REPEATABLE READ anterior se rechaza sin sobreinscribir', async t => {
  const context = await legacyFixture(t);
  context.installMigration();
  await context.reopen();
  const db = context.db;
  const trainingId = Number((await insertTraining(db, { capacity: 1 })).lastInsertRowid);
  const secondParticipant = Number((await db.prepare("INSERT INTO users(first_name,last_name,email,password_hash,created_at,updated_at) VALUES ('Segunda','Ficticia','snapshot@demo.test','fixture-no-login',?,?)")
    .run(input.created_at, input.updated_at)).lastInsertRowid);
  const staleWriter = await db.pool.connect();
  const enrollmentSql = "INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES (?,?,'inscrito',?,?)";
  try {
    await staleWriter.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const snapshotCount = async () => Number((await staleWriter.query("SELECT COUNT(*) AS n FROM enrollments WHERE training_id=$1 AND status='inscrito'", [trainingId])).rows[0].n);
    assert.equal(await snapshotCount(), 0);
    await db.prepare(enrollmentSql).run(trainingId, 1, input.created_at, input.updated_at);
    assert.equal(await snapshotCount(), 0, 'La lectura normal conserva deliberadamente su snapshot anterior.');
    await assert.rejects(staleWriter.query("INSERT INTO enrollments(training_id,participant_id,status,created_at,updated_at) VALUES ($1,$2,'inscrito',$3,$4)", [trainingId, secondParticipant, input.created_at, input.updated_at]), error => error.code === '40001' && /capacity_requires_read_committed/.test(error.message));
  } finally {
    await staleWriter.query('ROLLBACK');
    staleWriter.release();
  }
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM enrollments WHERE training_id=? AND status='inscrito'").get(trainingId)).n, 1);
});

test('AD-76 PostgreSQL: esquema privado con RLS sin políticas públicas y funciones invoker', async t => {
  const context = await legacyFixture(t);
  context.installMigration();
  await context.reopen();
  const db = context.db;
  const tables = await db.prepare("SELECT c.relname,c.relrowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND c.relkind='r'").all(db.config.schema);
  assert.ok(tables.length>=16);
  assert.ok(tables.every(table => table.relrowsecurity), 'Cada tabla del esquema debe tener RLS activo.');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM pg_catalog.pg_policies WHERE schemaname=?').get(db.config.schema)).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=? AND p.prosecdef').get(db.config.schema)).n, 0, 'Los triggers no elevan privilegios mediante SECURITY DEFINER.');
  const publicSchemaGrants = await db.prepare("SELECT COUNT(*) AS n FROM pg_catalog.pg_namespace n CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(n.nspacl,pg_catalog.acldefault('n',n.nspowner))) a WHERE n.nspname=? AND a.grantee=0").get(db.config.schema);
  assert.equal(publicSchemaGrants.n, 0, 'PUBLIC no debe tener acceso al esquema.');
});
