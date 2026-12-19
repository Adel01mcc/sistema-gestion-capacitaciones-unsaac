import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import { verifyDatabase } from '../server/verify-database.js';

test('diagnóstico PostgreSQL verifica migraciones, RLS y administrador sin escribir', async () => {
  const context = await fixture();
  try {
    const before = await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get();
    const result = await verifyDatabase(context.db);
    assert.equal(result.engine, 'postgresql');
    assert.ok(result.migrations.length >= 2);
    assert.ok(result.migrations.every(row => row.applied && row.checksum_valid));
    assert.deepEqual(result.unexpected_migrations, []);
    assert.deepEqual(result.tables_without_rls, []);
    assert.equal(result.active_administrators, 1);
    assert.deepEqual(await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get(), before);
    await context.db.prepare("UPDATE schema_migrations SET checksum=? WHERE version='001_schema.sql'").run('0'.repeat(64));
    assert.equal((await verifyDatabase(context.db)).migrations[0].checksum_valid, false);
  } finally { await context.close(); }
});
