import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createDatabase, databaseConfig, transaction } from '../server/db.js';
import { createTestDatabase } from './database.js';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('PostgreSQL/core: configuración inválida y rutas SQLite se rechazan antes de conectar', async () => {
  for (const DB_PORT of ['0', '65536', '-1', '3307.5', 'invalido']) {
    assert.throws(() => databaseConfig({ DB_PORT }), /DB_PORT/);
  }
  for (const DB_DATABASE of ['base con espacios', 'base;DROP DATABASE otra', 'x'.repeat(65)]) {
    assert.throws(() => databaseConfig({ DB_DATABASE }), /DB_DATABASE/);
  }
  for (const DB_SCHEMA of ['esquema con espacios', 'test;DROP SCHEMA otro', 'x'.repeat(64), 'Paz_Sur']) {
    assert.throws(() => databaseConfig({ DB_SCHEMA }), /DB_SCHEMA|esquema/);
  }
  const configured = databaseConfig({ DB_PORT: '5433', DB_DATABASE: 'paz_sur_demo', DB_PASSWORD: 'ficticia-no-usada' });
  assert.equal(configured.port, 5433);
  assert.equal(configured.database, 'paz_sur_demo');
  for (const path of [':memory:', './data/ficticia.sqlite', null]) {
    await assert.rejects(createDatabase(path), /configuración|PostgreSQL|SQLite/i);
  }
  await assert.rejects(createDatabase({ ...databaseConfig({}),schema:'Paz_Sur' }),/DB_SCHEMA/);
});

test('PostgreSQL/core: transaction libera la conexión antes de devolver el resultado', async () => {
  let released = false;
  const connection = {
    async query() { return { rows: [], rowCount: 0 }; },
    release() { released = true; },
  };
  const db = { context: new AsyncLocalStorage(), config: { schema: 'paz_sur_test_ficticio' }, pool: { connect: async () => connection } };
  const result = await transaction(db, async () => 'confirmado');
  assert.equal(released, true);
  assert.equal(result, 'confirmado');
});

test('PostgreSQL/core: errores en begin, callback y commit revierten y liberan sin ocultar la causa', async () => {
  for (const phase of ['begin', 'callback', 'commit']) {
    const cause = new Error(`fallo ficticio ${phase}`);
    let rollbacks = 0, releases = 0;
    const connection = {
      async query(sql) {
        if (/^BEGIN/i.test(sql) && phase === 'begin') throw cause;
        if (/^COMMIT/i.test(sql) && phase === 'commit') throw cause;
        if (/^ROLLBACK/i.test(sql)) { rollbacks++; throw new Error('fallo ficticio de rollback'); }
        return { rows: [], rowCount: 0 };
      },
      release() { releases++; },
    };
    const db = { context: new AsyncLocalStorage(), config: { schema: 'paz_sur_test_ficticio' }, pool: { connect: async () => connection } };
    await assert.rejects(transaction(db, async () => {
      await Promise.resolve();
      if (phase === 'callback') throw cause;
      return 'valor ficticio';
    }), error => error === cause);
    assert.equal(rollbacks, 1, phase);
    assert.equal(releases, 1, phase);
    assert.equal(db.context.getStore(), undefined, phase);
  }
});

test('PostgreSQL/core: adquirir conexión fallida no invoca la operación', async () => {
  const cause = new Error('pool ficticio no disponible');
  let called = false;
  const db = { context: new AsyncLocalStorage(), config: { schema: 'paz_sur_test_ficticio' }, pool: { connect: async () => { throw cause; } } };
  await assert.rejects(transaction(db, async () => { called = true; }), error => error === cause);
  assert.equal(called, false);
});

test('PostgreSQL/core: ALS separa dos transacciones paralelas y conserva conexión entre await', { timeout: 15000 }, async () => {
  const db = await createTestDatabase({ migrate: false });
  const bothInserted = deferred(), bothRead = deferred();
  let inserted = 0, read = 0;
  const observations = [];
  const cause = new Error('rollback ficticio de la primera transacción');
  try {
    await db.exec('CREATE TABLE core_parallel (id INT PRIMARY KEY, owner VARCHAR(30) NOT NULL)');
    const run = id => transaction(db, async () => {
      const before = (await db.prepare('SELECT pg_backend_pid() AS id').get()).id;
      await db.prepare('INSERT INTO core_parallel(id,owner) VALUES (?,?)').run(id, `transacción-${id}`);
      if (++inserted === 2) bothInserted.resolve();
      await bothInserted.promise;
      const after = (await db.prepare('SELECT pg_backend_pid() AS id').get()).id;
      const visible = await db.prepare('SELECT id,owner FROM core_parallel ORDER BY id').all();
      observations.push({ id, before, after, visible });
      if (++read === 2) bothRead.resolve();
      await bothRead.promise;
      if (id === 1) throw cause;
      return id;
    }).catch(error => { bothInserted.resolve(); bothRead.resolve(); throw error; });
    const outcomes = await Promise.allSettled([run(1), run(2)]);
    assert.equal(outcomes[0].status, 'rejected');
    assert.equal(outcomes[0].reason, cause);
    assert.deepEqual(outcomes[1], { status: 'fulfilled', value: 2 });
    assert.equal(observations.length, 2);
    assert.notEqual(observations[0].before, observations[1].before);
    for (const observation of observations) {
      assert.equal(observation.before, observation.after);
      assert.deepEqual(observation.visible, [{ id: observation.id, owner: `transacción-${observation.id}` }]);
    }
    assert.deepEqual(await db.prepare('SELECT id,owner FROM core_parallel ORDER BY id').all(), [{ id: 2, owner: 'transacción-2' }]);
    assert.equal(db.context.getStore(), undefined);
  } finally { bothInserted.resolve(); bothRead.resolve(); await db.cleanup(); }
});

test('PostgreSQL/core: exec participa en la transacción, rollback después de await y conexión reutilizable', async () => {
  const db = await createTestDatabase({ migrate: false });
  const cause = new Error('fallo ficticio después de await');
  try {
    await db.exec('CREATE TABLE core_rollback (id INT PRIMARY KEY)');
    await assert.rejects(transaction(db, async () => {
      await db.exec('INSERT INTO core_rollback(id) VALUES (1); INSERT INTO core_rollback(id) VALUES (2);');
      await nextTurn();
      throw cause;
    }), error => error === cause);
    assert.deepEqual(await db.prepare('SELECT id FROM core_rollback').all(), []);
    await transaction(db, async () => { await db.prepare('INSERT INTO core_rollback(id) VALUES (?)').run(3); });
    assert.deepEqual(await db.prepare('SELECT id FROM core_rollback').all(), [{ id: 3 }]);
    await assert.rejects(transaction(db, async () => transaction(db, async () => {})), /anidadas/);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM core_rollback').get()).n, 1);
  } finally { await db.cleanup(); }
});

test('PostgreSQL/core: parámetros conservan texto de inyección y números seguros sin pérdida silenciosa', async () => {
  const db = await createTestDatabase({ migrate: false });
  try {
    await db.exec('CREATE TABLE core_parameters (id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, value TEXT NOT NULL)');
    const payload = "ficticio'; DROP TABLE core_parameters; -- !_% \\ á";
    const inserted = await db.prepare('INSERT INTO core_parameters(value) VALUES (?) RETURNING id').run(payload);
    assert.equal(inserted.changes, 1);
    assert.equal(Number.isSafeInteger(inserted.lastInsertRowid), true);
    const stored = await db.prepare('SELECT id,value FROM core_parameters WHERE value=?').all(payload);
    assert.deepEqual(stored, [{ id: inserted.lastInsertRowid, value: payload }]);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM core_parameters').get()).n, 1);
    assert.equal((await db.prepare("SELECT CAST('9007199254740991' AS BIGINT) AS n").get()).n, Number.MAX_SAFE_INTEGER);
    await assert.rejects(db.prepare("SELECT CAST('9007199254740993' AS BIGINT) AS n").get(), RangeError);
    assert.doesNotThrow(() => JSON.stringify(stored));
  } finally { await db.cleanup(); }
});

test('PostgreSQL/core: cleanup elimina solo su esquema generado aunque config sea alterado', async () => {
  const first = await createTestDatabase({ migrate: false });
  const second = await createTestDatabase({ migrate: false });
  const firstName = first.config.schema;
  const secondName = second.config.schema;
  try {
    assert.match(firstName, /^paz_sur_test_\d+_[a-f0-9]{16}$/);
    first.config.schema = secondName;
    await first.cleanup();
    assert.equal((await second.prepare('SELECT current_schema() AS name').get()).name, secondName);
    const removed = await second.prepare('SELECT schema_name FROM information_schema.schemata WHERE schema_name=?').get(firstName);
    assert.equal(removed, undefined);
  } finally { await first.cleanup(); await second.cleanup(); }
});

test('PostgreSQL/core: placeholders respetan literales, identificadores, comentarios y texto entre dólares', async () => {
  const db = await createTestDatabase({ migrate: false });
  try {
    const payload = 'parámetro ficticio ? $1';
    const row = await db.prepare(`SELECT '?' AS literal, ?::text AS "field?",
      $$? ; -- texto ficticio$$ AS dollar, 'it''s ?' AS quoted
      /* ? no es parámetro */ -- ? tampoco
    `).get(payload);
    assert.deepEqual(row, { literal: '?', 'field?': payload, dollar: '? ; -- texto ficticio', quoted: "it's ?" });
  } finally { await db.cleanup(); }
});
