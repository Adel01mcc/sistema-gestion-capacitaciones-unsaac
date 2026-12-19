import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const local = resolve(root, '.local');
const data = resolve(local, 'postgresql-data');
const bin = process.env.POSTGRES_BIN_DIR || resolve(root, '.verification/postgresql-portable/pgsql/bin');
const configFile = resolve(local, 'postgresql-admin.json');
const command = process.argv[2] || 'status';
const port = 55432;
const exe = name => resolve(bin, `${name}${process.platform === 'win32' ? '.exe' : ''}`);
function config() {
  try {
    const value = JSON.parse(readFileSync(configFile, 'utf8'));
    if (typeof value.password !== 'string' || value.port !== port) throw new Error();
    return value;
  } catch { throw new Error('Falta configuración válida de PostgreSQL local; use db:local:init sin sobrescribir datos existentes.'); }
}
function run(program, args) {
  const result = spawnSync(exe(program), args, { cwd: root, windowsHide: true, stdio: 'ignore' });
  if (result.status !== 0) throw new Error(`No se pudo ejecutar ${program}; se conservan los datos. Revise .local/postgresql-server.log.`);
}
async function connect() {
  const settings = config();
  const client = new pg.Client({ host: '127.0.0.1', port, database: 'postgres', user: 'paz_sur_owner', password: settings.password });
  await client.connect(); return client;
}
async function start() {
  try { const client = await connect(); await client.end(); console.log(`PostgreSQL local disponible en 127.0.0.1:${port}.`); return; } catch { /* Iniciar únicamente nuestro datadir. */ }
  run('pg_ctl', ['-D', data, '-l', resolve(local,'postgresql-server.log'), '-w', 'start']);
  const client = await connect();
  try { console.log((await client.query('SELECT version() AS version')).rows[0].version); }
  finally { await client.end(); }
}

async function configure() {
  const settings = config();
  if (existsSync(resolve(root,'.env.postgresql.local')) || existsSync(resolve(root,'.env.postgresql.test.local'))) throw new Error('La configuración local ya existe y se conserva.');
  const client = await connect();
  const appPassword = settings.appPassword || randomBytes(24).toString('hex');
  const testPassword = settings.testPassword || randomBytes(24).toString('hex');
  writeFileSync(configFile,JSON.stringify({ ...settings,appPassword,testPassword }),{ mode:0o600 });
  try {
    for (const [role,password] of [['paz_sur',appPassword],['paz_sur_test',testPassword]]) {
      if (!(await client.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[role])).rows.length) await client.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}'`);
    }
    for (const [database,owner] of [['paz_sur','paz_sur'],['paz_sur_tests','paz_sur_test']]) {
      if (!(await client.query('SELECT 1 FROM pg_database WHERE datname=$1',[database])).rows.length) await client.query(`CREATE DATABASE ${database} OWNER ${owner}`);
    }
  } finally { await client.end(); }
  writeFileSync(resolve(root,'.env.postgresql.local'),`DB_HOST=127.0.0.1\nDB_PORT=${port}\nDB_USER=paz_sur\nDB_PASSWORD=${appPassword}\nDB_DATABASE=paz_sur\nDB_SCHEMA=paz_sur\nDB_SSL=disable\n`,{ mode:0o600 });
  writeFileSync(resolve(root,'.env.postgresql.test.local'),`PG_TEST_HOST=127.0.0.1\nPG_TEST_PORT=${port}\nPG_TEST_USER=paz_sur_test\nPG_TEST_PASSWORD=${testPassword}\nPG_TEST_DATABASE=paz_sur_tests\n`,{ mode:0o600 });
  console.log('PostgreSQL local y cuenta de pruebas aislada preparados; credenciales en archivos ignorados.');
}

if (command === 'init') {
  for (const path of [data, configFile, resolve(root,'.env.postgresql.local'), resolve(root,'.env.postgresql.test.local')]) {
    if (existsSync(path)) throw new Error('Existen datos o configuración PostgreSQL local; se conservan. Use db:local:start.');
  }
  if (!existsSync(exe('initdb'))) throw new Error('Defina POSTGRES_BIN_DIR con los binarios PostgreSQL o siga docs/SUPABASE_POSTGRESQL.md.');
  mkdirSync(local,{ recursive:true });
  const password = randomBytes(32).toString('hex');
  const passwordFile = resolve(local,'postgresql-init-password');
  writeFileSync(passwordFile,password,{ mode:0o600 });
  run('initdb',['-D',data,'--username=paz_sur_owner',`--pwfile=${passwordFile}`,'--auth-host=scram-sha-256','--auth-local=scram-sha-256','--encoding=UTF8','--locale=C']);
  // El archivo permanece local e ignorado, al igual que el datadir y credenciales.
  writeFileSync(configFile,JSON.stringify({ password,port }),{ mode:0o600 });
  appendFileSync(resolve(data,'postgresql.conf'),`\nport=${port}\nlisten_addresses='127.0.0.1'\nmax_connections=100\nshared_buffers='64MB'\n`);
  await start();
  await configure();
} else if (command === 'configure') { await configure();
} else if (command === 'start') { config(); await start(); }
else if (command === 'stop') { config(); run('pg_ctl',['-D',data,'-m','fast','-w','stop']); console.log('PostgreSQL local detenido.'); }
else if (command === 'status') {
  const client = await connect();
  try { console.log((await client.query('SELECT version() AS version')).rows[0].version); }
  finally { await client.end(); }
} else throw new Error('Use init, start, stop o status.');
