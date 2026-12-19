import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, trainingInput } from './helpers.js';
test('HU15 / AD61: filtros reflejan estados persistidos y rechazan estado desconocido', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const { agent, csrf } = await login(context.app, 'coordinacion@demo.test');
    const input = trainingInput({ code: 'ESTADO-AD61' });
    const training = (await agent.post('/api/trainings').set('X-CSRF-Token', csrf).send(input).expect(201)).body.data;
    for (const status of ['planificada', 'programada', 'en_curso', 'finalizada']) {
        if (status !== 'planificada')
            await agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', csrf).send({ ...input, status }).expect(200);
        const filtered = await agent.get(`/api/trainings?status=${status}&search=ESTADO-AD61`).expect(200);
        assert.equal(filtered.body.meta.total, 1);
        assert.equal(filtered.body.data[0].id, training.id);
        assert.equal(filtered.body.data[0].status, status);
        assert.equal((await context.db.prepare('SELECT status FROM trainings WHERE id=?').get(training.id)).status, status);
        assert.equal((await agent.get(`/api/trainings/${training.id}`).expect(200)).body.data.status, status);
    }
    assert.equal((await agent.get('/api/trainings?status=planificada&search=ESTADO-AD61').expect(200)).body.meta.total, 0);
    const invalid = await agent.get('/api/trainings?status=desconocido').expect(422);
    assert.ok(invalid.body.error.fields.status);
    assert.equal((await context.db.prepare('SELECT status FROM trainings WHERE id=?').get(training.id)).status, 'finalizada');
});
