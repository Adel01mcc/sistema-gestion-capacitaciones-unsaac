import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PERMISSIONS } from '../server/constants.js';
import { transaction } from '../server/db.js';
import { seedDemo } from '../server/seed.js';
import { createTraining } from '../server/services/training-service.js';
import { hydrateUser } from '../server/security.js';
import { demoPassword, trainingInput } from './helpers.js';
import { createTestDatabase } from './database.js';

test('Persistencia PostgreSQL real: migraciones/seed idempotentes y datos conservados al reabrir conexiones', async () => {
  let db = await createTestDatabase();
  try {
    await seedDemo(db, demoPassword);
    await seedDemo(db, demoPassword);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 4);
    const admin = await hydrateUser(db, 1);
    const training = await createTraining(db, trainingInput({ code: 'PERSISTENTE' }), admin);
    db = await db.reopen();
    const expectedMigrations = readdirSync(new URL('../server/migrations/postgresql/', import.meta.url)).filter(name => name.endsWith('.sql')).sort();
    assert.deepEqual((await db.prepare('SELECT version FROM schema_migrations ORDER BY version').all()).map(row => row.version), expectedMigrations);
    assert.equal((await db.prepare('SELECT title FROM trainings WHERE id=?').get(training.id)).title, training.title);
    assert.equal((await db.prepare('SELECT current_setting(\'transaction_isolation\') AS isolation').get()).isolation, 'read committed');
    assert.equal((await db.prepare("SELECT c.relrowsecurity AS enabled FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND c.relname='trainings'").get(db.config.schema)).enabled, true);
    await assert.rejects(db.prepare('UPDATE trainings SET capacity=0 WHERE id=?').run(training.id), { code: '23514' });
    assert.equal((await db.prepare('SELECT capacity FROM trainings WHERE id=?').get(training.id)).capacity, training.capacity);
  } finally { await db.cleanup(); }
});

test('Integridad PostgreSQL: rollback revierte toda operación de negocio y SQL protege referencias', async () => {
  const db = await createTestDatabase();
  try {
    await assert.rejects(transaction(db, async () => {
      await db.prepare("INSERT INTO roles (code,name) VALUES ('prueba','Prueba')").run();
      throw new Error('fallo deliberado');
    }), /fallo deliberado/);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM roles WHERE code='prueba'").get()).n, 0);
    await assert.rejects(db.prepare('INSERT INTO user_roles (user_id,role_id) VALUES (9999,1)').run(), { code: '23503' });
  } finally { await db.cleanup(); }
});

test('Migraciones PostgreSQL incrementales: una segunda migración conserva roles y permisos personalizados', async () => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'paz-sur-postgresql-migrations-'));
  const migrationsDirectory = join(directory, 'migrations');
  mkdirSync(migrationsDirectory);
  writeFileSync(join(migrationsDirectory, '001_schema.sql'), readFileSync(new URL('../server/migrations/postgresql/001_schema.sql', import.meta.url)));
  let db;
  try {
    db = await createTestDatabase({ migrationsDirectory });
    await db.prepare("UPDATE roles SET name='Coordinación personalizada' WHERE code='coordinador'").run();
    await db.prepare("DELETE FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='coordinador') AND permission_code='certificates.manage'").run();
    const before = await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
    writeFileSync(join(migrationsDirectory, '002_probe.sql'), 'CREATE TABLE IF NOT EXISTS migration_probe (id INT PRIMARY KEY);');
    db = await db.reopen({ migrationsDirectory });
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get()).n, 2);
    assert.equal((await db.prepare("SELECT name FROM roles WHERE code='coordinador'").get()).name, 'Coordinación personalizada');
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM permissions').get()).n, Object.keys(PERMISSIONS).length);
    assert.deepEqual(await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), before);
  } finally {
    try { await db?.cleanup(); }
    finally {
      if (dirname(resolve(directory)) !== base) throw new Error('Directorio temporal fuera del workspace.');
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
