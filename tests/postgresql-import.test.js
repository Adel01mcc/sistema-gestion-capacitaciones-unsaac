import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PERMISSIONS, ROLES } from '../server/constants.js';
import { importSqliteIntoPostgres, importTables } from '../server/import-sqlite.js';
import { createTestDatabase } from './database.js';

function sourceFixture(t, { invalid = false } = {}) {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'postgresql-import-'));
  const path = join(directory, 'legacy-fictional.sqlite');
  const source = new DatabaseSync(path);
  source.exec('PRAGMA foreign_keys=ON');
  for (const file of readdirSync(new URL('../server/migrations/', import.meta.url)).filter(file => file.endsWith('.sql')).sort()) {
    source.exec(readFileSync(new URL(`../server/migrations/${file}`, import.meta.url), 'utf8'));
  }
  for (const [code, name] of Object.entries(PERMISSIONS)) source.prepare('INSERT INTO permissions(code,name) VALUES(?,?)').run(code, name);
  for (const role of ROLES) {
    const id = Number(source.prepare('INSERT INTO roles(code,name) VALUES(?,?)').run(role.code, role.name).lastInsertRowid);
    for (const permission of role.permissions) source.prepare('INSERT INTO role_permissions VALUES(?,?)').run(id, permission);
  }
  source.exec(`INSERT INTO users(id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES(1,'Persona','Ficticia','legacy@demo.test','hash-ficticio-no-login','2026-12-14','2026-12-14');
    INSERT INTO user_roles SELECT 1,id FROM roles WHERE code='instructor';
    UPDATE roles SET name='Coordinación local conservada' WHERE code='coordinador';
    DELETE FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='coordinador') AND permission_code='certificates.manage';
    INSERT INTO trainings(id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,instructor_id,responsible_id,created_at,updated_at)
      VALUES(1,'IMPORT-1','Histórico ficticio','2027-01-20','2027-01-20','09:00','11:00','presencial','Sala ficticia',5,'programada',1,1,'2026-12-14','2026-12-14');
    INSERT INTO training_sessions(id,training_id,date,title,start_time,end_time,created_at) VALUES(1,1,'2027-01-20','Encuentro ficticio','09:00','10:00','2026-12-14');
    INSERT INTO enrollments(id,training_id,participant_id,status,created_at,updated_at) VALUES(1,1,1,'inscrito','2026-12-14','2026-12-14');
    UPDATE trainings SET status='finalizada' WHERE id=1;
    INSERT INTO audit_log(id,user_id,action,entity,entity_id,created_at) VALUES(1,1,'create','training',1,'2026-12-14');`);
  if (invalid) source.exec("PRAGMA ignore_check_constraints=ON; DROP TRIGGER trainings_capacity_update; UPDATE trainings SET capacity=0 WHERE id=1;");
  const rows = Object.fromEntries(importTables.map(table => [table, source.prepare(`SELECT * FROM "${table}" ORDER BY 1,2`).all().map(row => ({ ...row }))]));
  source.close();
  const hash = () => createHash('sha256').update(readFileSync(path)).digest('hex');
  const beforeHash = hash();
  t.after(() => {
    if (dirname(resolve(directory)) !== base) throw new Error('Limpieza fuera del directorio de prueba.');
    rmSync(directory, { recursive: true, force: true });
  });
  return { path, rows, hash, beforeHash };
}

test('AD76 PostgreSQL: importar SQLite conserva IDs, claves, estados cerrados, sesiones, roles personalizados e historia sin alterar fuente', async t => {
  const source = sourceFixture(t);
  const db = await createTestDatabase(); t.after(() => db.cleanup());
  const counts = await importSqliteIntoPostgres(source.path, db);
  assert.equal(counts.users, 1);
  assert.equal(counts.training_sessions, 1);
  for (const table of importTables) {
    const rows = await db.prepare(`SELECT * FROM "${table}" ${table === 'audit_log' ? "WHERE action<>'import_sqlite'" : ''} ORDER BY 1,2`).all();
    const expected = source.rows[table].map(row => table === 'trainings' ? { ...row, certification_enabled: true } : table === 'training_events' ? { ...row, dedupe_key: null } : row);
    assert.deepEqual(rows, expected, `Se conserva ${table}, incluidos los valores predeterminados de la migración aditiva.`);
  }
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='import_sqlite'").get()).n, 1);
  assert.equal(source.hash(), source.beforeHash);
  await assert.rejects(importSqliteIntoPostgres(source.path, db), /ya contiene registros/);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 1);
});

test('AD76 PostgreSQL: fuente incompatible provoca rollback completo; conserva bootstrap y archivo original', async t => {
  const source = sourceFixture(t, { invalid: true });
  const db = await createTestDatabase(); t.after(() => db.cleanup());
  const rolesBefore = await db.prepare('SELECT * FROM roles ORDER BY id').all();
  const permissionsBefore = await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all();
  await assert.rejects(importSqliteIntoPostgres(source.path, db));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM trainings').get()).n, 0);
  assert.deepEqual(await db.prepare('SELECT * FROM roles ORDER BY id').all(), rolesBefore);
  assert.deepEqual(await db.prepare('SELECT * FROM role_permissions ORDER BY role_id,permission_code').all(), permissionsBefore);
  assert.equal(source.hash(), source.beforeHash);
});

test('AD76 PostgreSQL: una importación avanza las identidades y permite nuevas altas sin colisiones', async t => {
  const source = sourceFixture(t);
  const db = await createTestDatabase(); t.after(() => db.cleanup());
  await importSqliteIntoPostgres(source.path, db);
  const user = await db.prepare("INSERT INTO users(first_name,last_name,email,password_hash,created_at,updated_at) VALUES('Nueva','Ficticia','nueva-importacion@demo.test','hash-ficticio-no-login','2026-12-18','2026-12-18')").run();
  const role = await db.prepare("INSERT INTO roles(code,name) VALUES('rol_ficticio','Rol ficticio')").run();
  assert.ok(user.lastInsertRowid > Math.max(...source.rows.users.map(row => row.id)));
  assert.ok(role.lastInsertRowid > Math.max(...source.rows.roles.map(row => row.id)));
  assert.equal(source.hash(), source.beforeHash);
});
