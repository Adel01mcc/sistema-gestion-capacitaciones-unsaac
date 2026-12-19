// Herramienta explícita de transferencia desde SQLite a PostgreSQL.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase, now, transaction } from './db.js';
import { ROLES, PERMISSIONS } from './constants.js';

export const importTables = ['users', 'permissions', 'roles', 'user_roles', 'role_permissions',
  'sessions_auth', 'trainings', 'training_events', 'notifications', 'enrollments',
  'brands', 'campaigns', 'training_brands', 'training_campaigns', 'training_sessions', 'audit_log'];

export async function importSqliteIntoPostgres(sourcePath, target) {
  const { DatabaseSync } = await import('node:sqlite');
  const source = new DatabaseSync(resolve(sourcePath), { readOnly: true });
  let sourceTransaction = false;
  try {
    source.exec('BEGIN'); sourceTransaction = true;
    const existing = new Set(source.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
    for (const required of ['users', 'permissions', 'roles', 'user_roles', 'role_permissions', 'trainings', 'audit_log']) {
      if (!existing.has(required)) throw new Error(`La fuente no contiene la tabla esperada ${required}.`);
    }
    const foreignKeys = source.prepare('PRAGMA foreign_key_check').all();
    if (foreignKeys.length) throw new Error('La fuente tiene referencias inválidas. No se importó ningún dato.');
    const data = Object.fromEntries(importTables.map(table => [table, existing.has(table) ? source.prepare(`SELECT * FROM "${table}"`).all() : []]));
    return await transaction(target, async () => {
      await target.prepare("SELECT id FROM roles WHERE code='administrador' FOR UPDATE").get();
      // Únicamente se admite un destino con el bootstrap original, sin datos de negocio.
      for (const table of importTables.filter(table => !['roles', 'permissions', 'role_permissions'].includes(table))) {
        if ((await target.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get()).n !== 0) throw new Error('El destino ya contiene registros; la importación se canceló sin sobrescribirlos.');
      }
      const roles = await target.prepare('SELECT code,name FROM roles ORDER BY code').all();
      const expectedRoles = ROLES.map(({ code, name }) => ({ code, name })).sort((a, b) => a.code.localeCompare(b.code));
      if (JSON.stringify(roles) !== JSON.stringify(expectedRoles)) throw new Error('El destino tiene roles personalizados; no se sobrescriben.');
      const permissions = await target.prepare('SELECT code,name FROM permissions ORDER BY code').all();
      const expectedPermissions = Object.entries(PERMISSIONS).map(([code, name]) => ({ code, name })).sort((a, b) => a.code.localeCompare(b.code));
      if (JSON.stringify(permissions) !== JSON.stringify(expectedPermissions)) throw new Error('El destino tiene permisos personalizados; no se sobrescriben.');
      const rolePermissions = await target.prepare('SELECT r.code,rp.permission_code FROM role_permissions rp JOIN roles r ON r.id=rp.role_id ORDER BY r.code,rp.permission_code').all();
      const expectedRolePermissions = ROLES.flatMap(role => role.permissions.map(permission_code => ({ code: role.code, permission_code })))
        .sort((a, b) => a.code.localeCompare(b.code) || a.permission_code.localeCompare(b.permission_code));
      if (JSON.stringify(rolePermissions) !== JSON.stringify(expectedRolePermissions)) throw new Error('El destino tiene asignaciones de permisos personalizadas; no se sobrescriben.');
      await target.exec('DELETE FROM role_permissions; DELETE FROM roles; DELETE FROM permissions;');
      const closed = [];
      for (const table of importTables) {
        const allowed = new Set((await target.prepare('SELECT column_name AS name FROM information_schema.columns WHERE table_schema=? AND table_name=?').all(target.config.schema, table)).map(row => row.name));
        for (const row of data[table]) {
          const fields = Object.keys(row);
          if (fields.some(field => !allowed.has(field))) throw new Error(`La tabla ${table} contiene columnas sin correspondencia. Se canceló la importación.`);
          const values = fields.map(field => row[field]);
          // Importar relaciones históricas antes de cerrar su padre evita inventar
          // excepciones en los triggers. El estado original se restaura en esta tx.
          if (table === 'trainings' && ['finalizada', 'cancelada'].includes(row.status)) {
            closed.push({ id: row.id, status: row.status });
            values[fields.indexOf('status')] = 'planificada';
          }
          await target.prepare(`INSERT INTO "${table}" (${fields.map(field => `"${field}"`).join(',')}) VALUES (${fields.map(() => '?').join(',')})`).run(...values);
        }
      }
      for (const training of closed) await target.prepare('UPDATE trainings SET status=? WHERE id=?').run(training.status, training.id);
      // Los IDs explícitos importados requieren avanzar IDENTITY antes de nuevas altas.
      // ALTER SEQUENCE RESTART participa en el rollback de esta transacción.
      for (const table of ['users', 'roles', 'trainings', 'audit_log', 'notifications', 'enrollments', 'brands', 'campaigns', 'training_sessions']) {
        const qualified = `"${target.config.schema}"."${table}"`;
        const { sequence } = await target.prepare("SELECT pg_get_serial_sequence(?, 'id') AS sequence").get(qualified);
        const { next } = await target.prepare(`SELECT COALESCE(MAX(id),0)+1 AS next FROM "${table}"`).get();
        await target.exec(`ALTER SEQUENCE ${sequence} RESTART WITH ${next}`);
      }
      await target.prepare("INSERT INTO audit_log(user_id,action,entity,entity_id,created_at) VALUES(NULL,'import_sqlite','database',NULL,?)").run(now());
      return Object.fromEntries(importTables.map(table => [table, data[table].length]));
    });
  } finally {
    if (sourceTransaction) source.exec('ROLLBACK');
    source.close();
  }
}

// Conserva el nombre exportado por la herramienta histórica para consumidores previos.
export const importSqliteIntoMariaDb = importSqliteIntoPostgres;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const index = process.argv.indexOf('--source');
  if (index < 0 || !process.argv[index + 1]) {
    console.error('Uso: npm run db:import:sqlite -- --source ruta/al/respaldo.sqlite'); process.exitCode = 1;
  } else {
    let db;
    try {
      db = await createDatabase();
      const counts = await importSqliteIntoPostgres(process.argv[index + 1], db);
      console.log('Importación confirmada en PostgreSQL. Cantidades por tabla:', counts);
      console.log('La fuente SQLite permanece intacta y no se usa como base de la aplicación.');
    } catch (error) { console.error('Importación cancelada. Código:', error.code || 'IMPORT_VALIDATION'); process.exitCode = 1; }
    finally { await db?.close(); }
  }
}
