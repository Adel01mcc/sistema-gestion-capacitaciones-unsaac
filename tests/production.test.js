import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, join, dirname } from 'node:path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { databaseConfig } from '../server/db.js';
import { fixture, demoPassword } from './helpers.js';
import { createTestDatabase } from './database.js';

test('Render: sirve SPA al actualizar rutas, assets y errores API desde un origen', async t => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'production-static-'));
  mkdirSync(join(directory, 'assets'));
  writeFileSync(join(directory, 'index.html'), '<!doctype html><main>SPA de prueba</main>');
  writeFileSync(join(directory, 'assets/app.js'), 'window.demo = true;');
  t.after(() => {
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio de prueba fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  const context = await fixture({ staticDirectory: directory, secureCookies: true });
  t.after(context.close);
  for (const path of ['/', '/capacitaciones/123']) {
    const response = await request(context.app).get(path).expect(200);
    assert.match(response.headers['content-type'], /html/);
    assert.match(response.text, /SPA de prueba/);
  }
  await request(context.app).get('/assets/app.js').expect(200);
  await request(context.app).get('/assets/ausente.js').expect(404);
  const missing = await request(context.app).get('/api/ausente').expect(401);
  assert.equal(typeof missing.body.error.message, 'string');
  const health = await request(context.app).get('/api/health').expect(200);
  assert.equal(health.body.data.database, 'postgresql');
  assert.equal(health.body.data.version, 'sprint3-working-increment');
  const login = await request(context.app).post('/api/auth/login')
    .send({ email: 'admin@demo.test', password: demoPassword }).expect(200);
  const cookie = login.headers['set-cookie'][0];
  const authenticatedMissing = await request(context.app).get('/api/ausente')
    .set('Cookie', cookie.split(';')[0]).expect(404);
  assert.equal(typeof authenticatedMissing.body.error.message, 'string');
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Lax/);
  assert.equal(login.headers['access-control-allow-origin'], undefined);
});

test('Render: proxy acotado interpreta HTTPS y la dirección próxima sin confiar en prefijos ajenos', async t => {
  const context = await fixture({ staticDirectory: resolve('.verification/nonexistent-static'), trustProxy: 1 });
  t.after(context.close);
  context.app.get('/proxy-check', (req, res) => res.json({ ip: req.ip, secure: req.secure }));
  const response = await request(context.app).get('/proxy-check')
    .set('X-Forwarded-For', '198.51.100.10, 203.0.113.20')
    .set('X-Forwarded-Proto', 'https').expect(200);
  assert.deepEqual(response.body, { ip: '203.0.113.20', secure: true });
  const direct = createApp({ db: context.db, staticDirectory: resolve('.verification/nonexistent-static') });
  direct.get('/proxy-check', (req, res) => res.json({ ip: req.ip, secure: req.secure }));
  const untrusted = await request(direct).get('/proxy-check')
    .set('X-Forwarded-For', '203.0.113.20').set('X-Forwarded-Proto', 'https').expect(200);
  assert.equal(untrusted.body.secure, false);
  assert.notEqual(untrusted.body.ip, '203.0.113.20');
});

test('Supabase: CA explícita conserva verificación TLS aunque la URL incluya sslmode=require', t => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'production-ca-'));
  const path = join(directory, 'fictional-ca.crt');
  writeFileSync(path, 'CA ficticia utilizada solo para comprobar la configuración');
  t.after(() => {
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio de prueba fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  const config = databaseConfig({ DATABASE_URL: 'postgresql://fictional:example@db.example.test:5432/postgres?sslmode=require', DB_SSL_ROOT_CERT: path });
  assert.equal(config.ssl.rejectUnauthorized, true);
  assert.match(config.ssl.ca, /CA ficticia/);
  assert.throws(() => databaseConfig({ DB_HOST: 'db.example.test', DB_SSL: 'disable' }), /TLS/);
});

test('Render: migraciones CRLF/LF conservan versiones previas y rechazan cambios SQL reales', async t => {
  const base = resolve('.verification');
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'production-migration-'));
  const path = join(directory, '001_line_endings.sql');
  const sql = 'CREATE TABLE line_endings(id INT PRIMARY KEY);\nINSERT INTO line_endings VALUES(1);\n';
  writeFileSync(path, sql);
  t.after(() => {
    if (dirname(resolve(directory)) !== base) throw new Error('Directorio de prueba fuera de .verification.');
    rmSync(directory, { recursive: true, force: true });
  });
  let db = await createTestDatabase({ migrationsDirectory: directory });
  t.after(() => db.cleanup());
  const legacy = createHash('sha256').update(sql.replace(/\n/g, '\r\n')).digest('hex');
  await db.prepare('UPDATE schema_migrations SET checksum=? WHERE version=?').run(legacy, '001_line_endings.sql');
  db = await db.reopen();
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM line_endings').get()).n, 1);
  assert.equal((await db.prepare('SELECT checksum FROM schema_migrations').get()).checksum, legacy);
  writeFileSync(path, sql.replace(/\n/g, '\r\n'));
  db = await db.reopen();
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM line_endings').get()).n, 1);
  writeFileSync(path, sql + 'INSERT INTO line_endings VALUES(2);\n');
  await assert.rejects(db.reopen(), /cambió después de aplicarse/);
});
