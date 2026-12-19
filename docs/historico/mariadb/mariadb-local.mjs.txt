// Instancia de desarrollo separada de MySQL y de cualquier base existente.
import mariadb from 'mariadb';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const local = resolve(root, '.local');
const data = resolve(local, 'mariadb-data');
const bin = process.env.MARIADB_BIN_DIR || resolve(root, '.verification/mariadb-portable/mariadb-11.4.14-winx64/bin');
const credentialsFile = resolve(local, 'mariadb-admin.json');
const command = process.argv[2] || 'status';
const port = 3307;
const executable = name => resolve(bin, `${name}${process.platform === 'win32' ? '.exe' : ''}`);
const configFile = resolve(local, 'mariadb.ini');

function credentials() {
  if (!existsSync(credentialsFile)) throw new Error('Primero ejecute npm run db:local:init.');
  try {
    const value = JSON.parse(readFileSync(credentialsFile, 'utf8'));
    if (typeof value.password !== 'string' || value.password.length < 12 || value.port !== port) throw new Error();
    return value;
  } catch { throw new Error('La configuración local de MariaDB no es válida; se conserva sin mostrar su contenido.'); }
}
async function connect() {
  const admin = credentials();
  return mariadb.createConnection({ host: '127.0.0.1', port, user: 'root', password: admin.password, connectTimeout: 1000 });
}
async function start() {
  try { const existing = await connect(); await existing.end(); console.log(`MariaDB local ya está disponible en 127.0.0.1:${port}.`); return; } catch { /* Arrancar solo nuestro datadir. */ }
  if (!existsSync(executable('mariadbd'))) throw new Error('No se encontró mariadbd. Configure MARIADB_BIN_DIR o siga docs/MIGRACION_MARIADB.md.');
  const processHandle = spawn(executable('mariadbd'), [`--defaults-file=${configFile}`], { cwd: root, detached: true, windowsHide: true, stdio: 'ignore' });
  processHandle.unref();
  for (let attempt = 0; attempt < 50; attempt++) {
    try { const connection = await connect(); const [{ version }] = await connection.query('SELECT VERSION() AS version'); await connection.end(); console.log(`MariaDB ${version}, 127.0.0.1:${port}, datos locales separados.`); return; }
    catch { await delay(200); }
  }
  throw new Error('MariaDB local no arrancó. Revise .local/mariadb-server.log sin publicar datos privados.');
}

if (command === 'init') {
  mkdirSync(local, { recursive: true });
  if (existsSync(data) || existsSync(credentialsFile) || existsSync(resolve(root, '.env.mariadb.local')) || existsSync(resolve(root, '.env.test.local'))) throw new Error('Existen datos o configuración local; se conservan sin sobrescribir. Use db:local:start si ya está inicializada.');
  if (!existsSync(executable('mariadb-install-db'))) throw new Error('Falta mariadb-install-db; descargue MariaDB oficial o defina MARIADB_BIN_DIR.');
  const password = randomBytes(32).toString('hex');
  const result = spawnSync(executable('mariadb-install-db'), [`--datadir=${data}`, `--port=${port}`, `--password=${password}`, '--silent'], { cwd: root, windowsHide: true, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('La inicialización local falló; se conserva el directorio para revisar, sin reconstruirlo.');
  writeFileSync(credentialsFile, JSON.stringify({ password, port }), { mode: 0o600 });
  const path = value => value.replaceAll('\\', '/');
  writeFileSync(configFile, `[mysqld]\nbasedir=${path(resolve(bin, '..'))}\ndatadir=${path(data)}\nport=${port}\nbind-address=127.0.0.1\ncharacter-set-server=utf8mb4\ncollation-server=utf8mb4_nopad_bin\nlog-error=${path(resolve(local, 'mariadb-server.log'))}\ninnodb-buffer-pool-size=64M\nmax-connections=100\n`);
  await start();
  const connection = await connect();
  const appPassword = randomBytes(24).toString('hex');
  const testPassword = randomBytes(24).toString('hex');
  try {
    await connection.query('CREATE DATABASE IF NOT EXISTS paz_sur CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin');
    await connection.query("CREATE USER 'paz_sur'@'127.0.0.1' IDENTIFIED BY ?", [appPassword]);
    await connection.query("GRANT ALL PRIVILEGES ON paz_sur.* TO 'paz_sur'@'127.0.0.1'");
    await connection.query("CREATE USER 'paz_sur_test'@'127.0.0.1' IDENTIFIED BY ?", [testPassword]);
    await connection.query("GRANT ALL PRIVILEGES ON `paz\\_sur\\_test\\_%`.* TO 'paz_sur_test'@'127.0.0.1'");
  } finally { await connection.end(); }
  // Archivo independiente: no modifica .env ni sus credenciales actuales.
  writeFileSync(resolve(root, '.env.mariadb.local'), `DB_HOST=127.0.0.1\nDB_PORT=${port}\nDB_USER=paz_sur\nDB_PASSWORD=${appPassword}\nDB_DATABASE=paz_sur\n`, { mode: 0o600 });
  writeFileSync(resolve(root, '.env.test.local'), `MARIADB_TEST_HOST=127.0.0.1\nMARIADB_TEST_PORT=${port}\nMARIADB_TEST_USER=paz_sur_test\nMARIADB_TEST_PASSWORD=${testPassword}\n`, { mode: 0o600 });
  console.log('Usuarios de aplicación y pruebas preparados. Credenciales guardadas en archivos locales ignorados; no se muestran.');
} else if (command === 'start') { credentials(); await start(); }
else if (command === 'stop') {
  const connection = await connect();
  try { await connection.query('SHUTDOWN'); } finally { await connection.end().catch(() => {}); }
  console.log('MariaDB local detenida.');
} else if (command === 'status') {
  const connection = await connect();
  try { const [{ version }] = await connection.query('SELECT VERSION() AS version'); console.log(`MariaDB ${version}, puerto ${port}.`); }
  finally { await connection.end(); }
} else throw new Error('Operación local desconocida. Use init, start, stop o status.');
