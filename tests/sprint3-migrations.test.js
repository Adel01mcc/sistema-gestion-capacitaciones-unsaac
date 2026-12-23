import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createTestDatabase } from './database.js';
import { createUser } from '../server/services/user-service.js';
import { verifyDatabase } from '../server/verify-database.js';
import { demoPassword } from './helpers.js';

test('Sprint 3 PostgreSQL: migraciones 005-007 conservan datos, agregan permisos/RLS y superan verifyDatabase', async t => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'sprint3-final-migrations-'));
  for (const name of ['001_schema.sql', '002_integrity.sql', '003_attendance.sql', '004_sprint3.sql']) {
    copyFileSync(new URL(`../server/migrations/postgresql/${name}`, import.meta.url), join(directory, name));
  }
  let db = await createTestDatabase({ migrationsDirectory: directory });
  t.after(async () => {
    try { await db?.cleanup(); }
    finally {
      if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera de .verification.');
      rmSync(directory, { recursive: true, force: true });
    }
  });

  await createUser(db, { first_name: 'Admin', last_name: 'Previo', email: 'admin-prev@demo.test', password: demoPassword, roles: ['administrador'] }, null);
  await db.prepare("UPDATE roles SET name='RR. HH. institucional' WHERE code='rrhh'").run();
  await db.prepare("DELETE FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='coordinador') AND permission_code='certificates.manage'").run();
  const usersBefore = await db.prepare('SELECT id,email FROM users ORDER BY id').all();

  for (const name of ['005_organization.sql', '006_rescheduling.sql', '007_training_requirements.sql']) {
    copyFileSync(new URL(`../server/migrations/postgresql/${name}`, import.meta.url), join(directory, name));
    db = await db.reopen({ migrationsDirectory: directory });
  }
  db = await db.reopen({ migrationsDirectory: directory });

  assert.deepEqual(await db.prepare('SELECT id,email FROM users ORDER BY id').all(), usersBefore);
  assert.equal((await db.prepare("SELECT name FROM roles WHERE code='rrhh'").get()).name, 'RR. HH. institucional');
  const coordCert = await db.prepare("SELECT 1 FROM role_permissions rp JOIN roles r ON r.id=rp.role_id WHERE r.code='coordinador' AND rp.permission_code='certificates.manage'").get();
  assert.equal(coordCert, undefined);

  const rrhhPerms = (await db.prepare("SELECT rp.permission_code FROM role_permissions rp JOIN roles r ON r.id=rp.role_id WHERE r.code='rrhh' ORDER BY 1").all()).map(row => row.permission_code);
  assert.ok(rrhhPerms.includes('workers.manage'));
  assert.ok(rrhhPerms.includes('requirements.manage'));

  const newTables = ['areas', 'requirement_exemptions', 'requirement_trainings', 'sites', 'training_requirements', 'training_reschedulings', 'training_sites', 'worker_assignments', 'workers'];
  const rls = await db.prepare(`SELECT relname,relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=? AND relname IN (${newTables.map(() => '?').join(',')}) ORDER BY relname`).all(db.config.schema, ...newTables);
  assert.equal(rls.length, newTables.length);
  assert.ok(rls.every(row => row.relrowsecurity));

  const verification = await verifyDatabase(db);
  assert.equal(verification.tables_without_rls.length, 0);
  assert.equal(verification.unexpected_migrations.length, 0);
  assert.ok(verification.migrations.every(row => row.applied && row.checksum_valid));
});
