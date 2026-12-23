import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERMISSIONS, ROLES } from './constants.js';

const { Pool, types } = pg;
types.setTypeParser(20, value => {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError('El entero de PostgreSQL supera el rango seguro de la API.');
  return number;
});
export const now = () => new Date().toISOString();
export const defaultMigrationsDirectory = fileURLToPath(new URL('./migrations/postgresql/', import.meta.url));
const validIdentifier = value => /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(value);
const validSchema = value => validIdentifier(value) && value === value.toLowerCase();
const idTables = new Set(['users','roles','trainings','audit_log','notifications','enrollments','brands','campaigns','training_sessions',
  'sites','areas','workers','worker_assignments','training_reschedulings','training_requirements']);

export function databaseConfig(env = process.env) {
  let uri;
  if (env.DATABASE_URL) {
    try { uri = new URL(env.DATABASE_URL); } catch { throw new Error('DATABASE_URL no es una conexión PostgreSQL válida.'); }
    if (!['postgres:', 'postgresql:'].includes(uri.protocol)) throw new Error('DATABASE_URL debe utilizar PostgreSQL.');
  }
  const port = Number((uri ? uri.port : env.DB_PORT) || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT debe ser un puerto válido.');
  const schema = env.DB_SCHEMA || 'paz_sur';
  const database = uri ? decodeURIComponent(uri.pathname.slice(1)) : (env.DB_DATABASE || 'paz_sur');
  if (!validSchema(schema)) throw new Error('DB_SCHEMA solo admite identificadores en minúsculas.');
  if (!validIdentifier(database)) throw new Error('DB_DATABASE debe ser un identificador SQL válido.');
  const host = uri ? uri.hostname : (env.DB_HOST || '127.0.0.1');
  const local = ['127.0.0.1','localhost','::1','[::1]'].includes(host);
  const mode = env.DB_SSL || uri?.searchParams.get('sslmode') || (local ? 'disable' : 'verify-full');
  if (!['disable','require','verify-full'].includes(mode)) throw new Error('DB_SSL debe ser disable o verify-full.');
  if (mode === 'disable' && !local) throw new Error('Las conexiones remotas requieren TLS verificado.');
  const caPath = env.DB_SSL_ROOT_CERT || uri?.searchParams.get('sslrootcert');
  const ssl = mode === 'disable' ? false : { rejectUnauthorized: true, ...(caPath ? { ca: readFileSync(caPath, 'utf8') } : {}) };
  // Se construye configuración explícita para que sslmode en una URL no
  // reemplace silenciosamente el certificado o la verificación del driver.
  return { host, port, user: uri ? decodeURIComponent(uri.username) : (env.DB_USER || 'paz_sur'),
    password: uri ? decodeURIComponent(uri.password) : (env.DB_PASSWORD || ''), database, schema, ssl };
}

export async function transaction(db, operation) {
  if (db.context.getStore()) throw new Error('No se admiten transacciones anidadas.');
  const connection = await db.pool.connect();
  try {
    await connection.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    const result = await db.context.run(connection, operation);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    try { await connection.query('ROLLBACK'); } catch { /* Conservar la causa inicial. */ }
    throw error;
  } finally { await connection.release(); }
}

// Conserva los parámetros de los repositorios existentes. Se traducen únicamente
// marcadores fuera de literales, identificadores, comentarios o bloques dollar.
export function postgresParameters(sql, args) {
  let text = '', parameter = 0, quote = null, dollar = null, blockDepth = 0, comment = false;
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i], next = sql[i + 1];
    if (comment) { text += char; if (char === '\n') comment = false; continue; }
    if (blockDepth) {
      text += char;
      if (char === '/' && next === '*') { text += next; i++; blockDepth++; }
      else if (char === '*' && next === '/') { text += next; i++; blockDepth--; }
      continue;
    }
    if (dollar) {
      if (sql.startsWith(dollar, i)) { text += dollar; i += dollar.length - 1; dollar = null; }
      else text += char;
      continue;
    }
    if (quote) {
      text += char;
      if (char === quote) { if (next === quote) { text += next; i++; } else quote = null; }
      continue;
    }
    if (char === '-' && next === '-') { text += char + next; i++; comment = true; continue; }
    if (char === '/' && next === '*') { text += char + next; i++; blockDepth = 1; continue; }
    if (char === '$') {
      const tag = /^\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$/.exec(sql.slice(i));
      if (tag) { dollar = tag[0]; text += dollar; i += dollar.length - 1; continue; }
    }
    if (char === "'" || char === '"') { quote = char; text += char; continue; }
    if (char === '?') text += `$${++parameter}`;
    else text += char;
  }
  if (parameter && parameter !== args.length) throw new Error('Cantidad de parámetros SQL incorrecta.');
  return { text, values: args };
}

async function applyMigrations(db, directory) {
  // PostgreSQL permite DDL transaccional; todo el conjunto pendiente es atómico.
  await transaction(db, async () => {
    const connection = db.context.getStore();
    await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`paz_sur_migrate_${db.config.schema}`]);
    await connection.query(`CREATE SCHEMA IF NOT EXISTS "${db.config.schema}"`);
    await connection.query(`SET LOCAL search_path TO "${db.config.schema}", pg_catalog`);
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations(version VARCHAR(160) PRIMARY KEY,checksum CHAR(64) NOT NULL,applied_at TEXT NOT NULL)');
    for (const version of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
      const script = readFileSync(resolve(directory, version), 'utf8');
      const canonical = script.replace(/\r\n/g, '\n');
      const checksum = createHash('sha256').update(canonical).digest('hex');
      // Acepta registros previos creados en Windows con el mismo SQL en CRLF.
      const legacyChecksum = createHash('sha256').update(canonical.replace(/\n/g, '\r\n')).digest('hex');
      const { rows } = await connection.query('SELECT checksum FROM schema_migrations WHERE version=$1', [version]);
      if (rows.length) {
        if (![checksum, legacyChecksum].includes(rows[0].checksum)) throw new Error(`La migración ${version} cambió después de aplicarse. Cree una nueva versión.`);
        continue;
      }
      await connection.query(script);
      if (version === '001_schema.sql') {
        for (const [code, name] of Object.entries(PERMISSIONS)) await connection.query('INSERT INTO permissions(code,name) VALUES($1,$2) ON CONFLICT(code) DO NOTHING', [code,name]);
        for (const role of ROLES) {
          await connection.query('INSERT INTO roles(code,name) VALUES($1,$2) ON CONFLICT(code) DO NOTHING', [role.code,role.name]);
          const { rows: [record] } = await connection.query('SELECT id FROM roles WHERE code=$1', [role.code]);
          for (const permission of role.permissions) await connection.query('INSERT INTO role_permissions(role_id,permission_code) VALUES($1,$2) ON CONFLICT DO NOTHING', [record.id,permission]);
        }
      }
      await connection.query('INSERT INTO schema_migrations(version,checksum,applied_at) VALUES($1,$2,$3)', [version,checksum,now()]);
    }
  });
}

export async function createDatabase(config = databaseConfig(), { migrationsDirectory = defaultMigrationsDirectory, migrate = true } = {}) {
  if (!config || typeof config !== 'object') throw new Error('PostgreSQL requiere configuración de conexión; no acepta archivos locales ni :memory:.');
  if (!validSchema(config.schema || 'paz_sur')) throw new Error('DB_SCHEMA debe ser un identificador en minúsculas.');
  const schema = config.schema || 'paz_sur';
  const { schema: _schema, ...connectionConfig } = config;
  const pool = new Pool({ ...connectionConfig, max: 8, connectionTimeoutMillis: 5000, idleTimeoutMillis: 1000,
    options: `-c search_path=${schema},pg_catalog -c standard_conforming_strings=on` });
  pool.on('error', error => console.error('Error de conexión PostgreSQL:', error.code || 'CONNECTION_ERROR'));
  const context = new AsyncLocalStorage();
  let closePromise;
  const db = {
    pool, context, config: { ...config, schema },
    prepare(sql) {
      const execute = (args, returning = false) => {
        let statement = sql;
        const match = /^\s*INSERT\s+INTO\s+["`]?([a-zA-Z_][a-zA-Z0-9_]*)["`]?/i.exec(statement);
        if (returning && match && idTables.has(match[1].toLowerCase()) && !/\bRETURNING\b/i.test(statement)) statement = statement.replace(/;\s*$/, '') + ' RETURNING id';
        const query = postgresParameters(statement, args);
        return (context.getStore() || pool).query(query.text, query.values);
      };
      return {
        async get(...args) { return (await execute(args)).rows[0]; },
        async all(...args) { return (await execute(args)).rows; },
        async run(...args) { const result = await execute(args,true); return { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id ?? 0 }; },
      };
    },
    async exec(script) { await (context.getStore() || pool).query(script); },
    async close() { await (closePromise ??= pool.end()); },
  };
  try {
    const version = await db.prepare('SELECT version() AS version').get();
    if (!/PostgreSQL/i.test(version.version)) throw new Error('La conexión no es PostgreSQL.');
    if (migrate) await applyMigrations(db,migrationsDirectory);
    return db;
  } catch (error) { await pool.end(); throw error; }
}
