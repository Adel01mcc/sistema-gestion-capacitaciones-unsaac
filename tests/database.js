import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createDatabase } from '../server/db.js';

// Nunca usa DB_DATABASE, DATABASE_PATH ni la cuenta de la aplicación.
export function testConfig() {
  const file = new URL('../.env.postgresql.test.local', import.meta.url);
  const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  const value = key => process.env[key] ?? local[key];
  const port = Number(value('PG_TEST_PORT') || 55432);
  const database = value('PG_TEST_DATABASE') || 'paz_sur_tests';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PG_TEST_PORT inválido.');
  if (!/^paz_sur_tests(?:_[a-z0-9_]+)?$/.test(database)) throw new Error('Las pruebas requieren una base dedicada paz_sur_tests, nunca la de Supabase o de la aplicación.');
  return { host: value('PG_TEST_HOST') || '127.0.0.1', port, database, ssl: false,
    user: value('PG_TEST_USER') || 'paz_sur_test', password: value('PG_TEST_PASSWORD') || '' };
}

export async function createTestDatabase(options = {}) {
  const name = `paz_sur_test_${process.pid}_${randomBytes(8).toString('hex')}`;
  const config = { ...testConfig(), schema: name };
  const control = new pg.Client(testConfig()); await control.connect();
  try { await control.query(`CREATE SCHEMA "${name}"`); }
  finally { await control.end(); }
  async function drop() {
    if (!/^paz_sur_test_\d+_[a-f0-9]{16}$/.test(name)) throw new Error('Se rechazó limpiar una base ajena a la fixture.');
    const connection = new pg.Client(testConfig()); await connection.connect();
    try { await connection.query(`DROP SCHEMA IF EXISTS "${name}" CASCADE`); }
    finally { await connection.end(); }
  }
  async function open(settings = options) {
    const db = await createDatabase(config, settings);
    db.reopen = async (settings = options) => { await db.close(); return open(settings); };
    db.cleanup = async () => { try { await db.close(); } finally { await drop(); } };
    return db;
  }
  try { return await open(); } catch (error) { await drop(); throw error; }
}
