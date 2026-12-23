import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createDatabase, transaction } from './db.js';

// Diagnóstico de solo lectura: no migra, crea usuarios ni modifica datos.
export async function verifyDatabase(db) {
  return transaction(db, async () => {
    await db.exec('SET TRANSACTION READ ONLY');
    const { server_version: version } = await db.prepare('SHOW server_version').get();
    const applied = await db.prepare('SELECT version,checksum FROM schema_migrations ORDER BY version').all();
    const directory = new URL('./migrations/postgresql/', import.meta.url);
    const expected = readdirSync(directory).filter(name => name.endsWith('.sql')).sort();
    const migrations = expected.map(version => {
      const canonical = readFileSync(new URL(version, directory), 'utf8').replace(/\r\n/g, '\n');
      const candidates = [canonical, canonical.replace(/\n/g, '\r\n')].map(text => createHash('sha256').update(text).digest('hex'));
      const actual = applied.find(row => row.version === version);
      return { version, applied: Boolean(actual), checksum_valid: candidates.includes(actual?.checksum) };
    });
    const { total } = await db.prepare("SELECT COUNT(*) AS total FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE r.code='administrador' AND u.active=1").get();
    const unprotected = await db.prepare("SELECT c.relname AS table_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=? AND c.relkind='r' AND c.relname<>'schema_migrations' AND NOT c.relrowsecurity ORDER BY c.relname").all(db.config.schema);
    return {
      engine: 'postgresql', server_version: version, migrations,
      unexpected_migrations: applied.filter(row => !expected.includes(row.version)).map(row => row.version),
      active_administrators: total, tables_without_rls: unprotected.map(row => row.table_name),
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let db;
  try {
    db = await createDatabase(undefined, { migrate: false });
    const report = await verifyDatabase(db);
    console.log(JSON.stringify({ checked_at: new Date().toISOString(), ...report }, null, 2));
    if (report.migrations.some(row => !row.checksum_valid) || report.unexpected_migrations.length || report.tables_without_rls.length || report.active_administrators < 1) process.exitCode = 1;
  } catch {
    console.error('Verificación incompleta. Revise la conexión privada, las migraciones y el esquema configurado; no se modificaron datos.');
    process.exitCode = 1;
  } finally { await db?.close(); }
}
