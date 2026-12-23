import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consolidatedReports } from '../server/services/daniela-reports.js';
import { parseHistoryQuery } from '../server/validation/learning-validation.js';

test('HU-14 agrega resultados y convierte conteos SQL a números', async () => {
  const calls = [];
  const db = {
    prepare(sql) {
      calls.push(sql);
      return {
        get: async (...args) => {
          assert.match(sql, /COUNT\(DISTINCT t\.status\)/);
          assert.deepEqual(args, ['2026-01-01']);
          return { total: '1' };
        },
        all: async (...args) => {
          assert.match(sql, /e\.status='inscrito'/);
          assert.match(sql, /LIMIT \? OFFSET \?/);
          assert.deepEqual(args, ['2026-01-01', 20, 0]);
          return [{ status: 'programada', trainings: '2', enrollments: '3', evaluated: '1', certificates: '0' }];
        },
      };
    },
  };
  const result = await consolidatedReports(db, { from: '2026-01-01' });
  assert.equal(calls.length, 2);
  assert.deepEqual(result.data, [{ status: 'programada', trainings: 2, enrollments: 3, evaluated: 1, certificates: 0 }]);
  assert.deepEqual(result.meta, { page: 1, pageSize: 20, total: 1, totalPages: 1 });
});

test('HU-14 período vacío', async () => {
  const db = {
    prepare: () => ({
      get: async () => ({ total: '0' }),
      all: async () => [],
    }),
  };
  const result = await consolidatedReports(db, {});
  assert.equal(result.meta.total, 0);
  assert.equal(result.meta.totalPages, 0);
  assert.deepEqual(result.data, []);
});

test('HU-13 fechas inclusivas válidas y rango invertido rechazado', () => {
  assert.equal(parseHistoryQuery({ from: '2026-01-01', to: '2026-01-01' }).from, '2026-01-01');
  assert.throws(() => parseHistoryQuery({ from: '2026-02-01', to: '2026-01-01' }));
});
