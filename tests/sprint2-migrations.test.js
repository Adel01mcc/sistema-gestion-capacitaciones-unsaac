import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createTestDatabase } from './database.js';

test('AD76 PostgreSQL: instalar integridad conserva datos previos, permisos, auditoría y horarios; reapertura idempotente', async t => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint2-postgresql-upgrade-'));
  const migrationsDirectory = join(directory, 'migrations');
  mkdirSync(migrationsDirectory);
  const versions = ['001_schema.sql', '002_integrity.sql'];
  copyFileSync(new URL(`../server/migrations/postgresql/${versions[0]}`, import.meta.url), join(migrationsDirectory, versions[0]));
  let db = await createTestDatabase({ migrationsDirectory });
  t.after(async () => {
    try { await db.cleanup(); }
    finally {
      if (dirname(resolve(directory)) !== base) throw new Error('Ruta de limpieza fuera de .verification.');
      rmSync(directory, { recursive: true, force: true });
    }
  });
  await db.prepare("INSERT INTO users(id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES(1,'Usuario','Ficticio','migracion@demo.test','no-login','2026-12-13','2026-12-13')").run();
  await db.prepare("INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES(1,'LEGACY','Histórico ficticio','2027-01-20','2027-01-22','09:00','11:00','presencial','Sala ficticia',10,'planificada',1,'2026-12-13','2026-12-13')").run();
  await db.prepare("UPDATE roles SET name='Nombre local conservado' WHERE code='coordinador'").run();
  await db.prepare("INSERT INTO audit_log(user_id,action,entity,entity_id,created_at) VALUES(1,'create','training',1,'2026-12-13')").run();
  const snapshot = table => db.prepare(`SELECT * FROM ${table} ORDER BY 1`).all();
  const tables = ['users', 'trainings', 'roles', 'role_permissions', 'audit_log'];
  const snapshots = async () => Object.fromEntries(await Promise.all(tables.map(async table => [table, await snapshot(table)])));
  const before = await snapshots();
  copyFileSync(new URL(`../server/migrations/postgresql/${versions[1]}`, import.meta.url), join(migrationsDirectory, versions[1]));
  db = await db.reopen({ migrationsDirectory });
  assert.deepEqual(await snapshots(), before);
  assert.equal((await snapshot('schema_migrations')).length, 2);
  assert.equal((await snapshot('training_sessions')).length, 0, 'No crear sesiones históricas que no ocurrieron.');
  await db.prepare("INSERT INTO training_sessions(training_id,date,title,start_time,end_time,created_at) VALUES(1,'2027-01-20','Sesión ficticia','09:00','10:00','2026-12-13')").run();
  const sessions = await snapshot('training_sessions');
  db = await db.reopen({ migrationsDirectory });
  assert.deepEqual(await snapshot('training_sessions'), sessions);
  assert.deepEqual(await snapshot('trainings'), before.trainings);
  assert.equal((await snapshot('schema_migrations')).length, 2);
  assert.ok((await db.prepare("SELECT COUNT(*) AS n FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_namespace n ON n.oid=c.connamespace WHERE n.nspname=? AND c.contype='f'").get(db.config.schema)).n>0);
  await assert.rejects(db.prepare('UPDATE training_sessions SET training_id=999999 WHERE id=?').run(sessions[0].id), { code: '23503' });
  assert.deepEqual(await snapshot('training_sessions'), sessions);
});
