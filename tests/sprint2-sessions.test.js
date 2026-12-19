import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixture, login, trainingInput } from './helpers.js';
test('HU28: registrar sesión persiste horario y aparece en el detalle con identificador para asistencia', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const { agent, csrf } = await login(context.app, 'coordinacion@demo.test');
    const training = (await agent.post('/api/trainings').set('X-CSRF-Token', csrf).send(trainingInput()).expect(201)).body.data;
    const session = (await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf)
        .send({ date: training.start_date, title: 'Primera sesión', start_time: '09:30', end_time: '10:30' }).expect(201)).body.data;
    assert.equal(session.training_id, training.id);
    assert.equal(session.start_time, '09:30');
    assert.ok(Number.isSafeInteger(session.id));
    const detail = (await agent.get(`/api/trainings/${training.id}`).expect(200)).body.data;
    assert.deepEqual(detail.sessions, [session]);
    const list = (await agent.get(`/api/trainings/${training.id}/sessions`).expect(200)).body.data;
    assert.deepEqual(list, [session]);
});
test('HU28: contrato anterior date/title hereda horario; fecha única, calendario, límites y datos obligatorios', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const { agent, csrf } = await login(context.app);
    const training = (await agent.post('/api/trainings').set('X-CSRF-Token', csrf)
        .send(trainingInput({ end_date: '2027-01-22' })).expect(201)).body.data;
    for (const date of ['2027-01-20', '2027-01-22']) {
        const session = (await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf)
            .send({ date, title: 'Sesión de frontera' }).expect(201)).body.data;
        assert.equal(session.start_time, training.start_time);
        assert.equal(session.end_time, training.end_time);
    }
    await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf)
        .send({ date: training.start_date, title: 'Duplicada' }).expect(409);
    for (const input of [
        { date: '2027-01-19', title: 'Fuera de rango' },
        { date: '2027-01-23', title: 'Fuera de rango' },
        { date: '2027-02-30', title: 'Imposible' },
        { date: '2027-01-21', title: '' },
        { date: '2027-01-21', title: 'Incompleta', start_time: '09:30' },
        { date: '2027-01-21', title: 'Invertida', start_time: '10:30', end_time: '09:30' },
        { date: '2027-01-21', title: 'Fuera de horario', start_time: '08:00', end_time: '10:00' },
    ])
        await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf).send(input).expect(422);
    assert.equal((await context.db.prepare('SELECT count(*) AS n FROM training_sessions').get()).n, 2);
});
test('HU28: permisos, CSRF y alcance; sesiones no amplían acceso ni existen en capacitación ausente', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const admin = await login(context.app);
    const participant = await login(context.app, 'participante@demo.test');
    const training = (await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf).send(trainingInput()).expect(201)).body.data;
    const path = `/api/trainings/${training.id}/sessions`;
    const input = { date: training.start_date, title: 'Sesión privada' };
    await request(context.app).get(path).expect(401);
    await participant.agent.get(path).expect(404);
    await participant.agent.post(path).set('X-CSRF-Token', participant.csrf).send(input).expect(403);
    await admin.agent.post(path).send(input).expect(403);
    await admin.agent.post('/api/trainings/999999/sessions').set('X-CSRF-Token', admin.csrf).send(input).expect(404);
    assert.equal((await context.db.prepare('SELECT count(*) AS n FROM training_sessions').get()).n, 0);
});
test('HU28: sesiones respetan estados terminales y no se pierden al cambiar fechas del padre', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const { agent, csrf } = await login(context.app);
    const value = trainingInput({ end_date: '2027-01-22' });
    const training = (await agent.post('/api/trainings').set('X-CSRF-Token', csrf).send(value).expect(201)).body.data;
    await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf).send({ date: value.end_date, title: 'Conservar' }).expect(201);
    await agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', csrf).send({ ...value, end_date: value.start_date }).expect(409);
    assert.equal((await agent.get(`/api/trainings/${training.id}`).expect(200)).body.data.end_date, value.end_date);
    await agent.put(`/api/trainings/${training.id}`).set('X-CSRF-Token', csrf).send({ ...value, status: 'cancelada' }).expect(200);
    await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf).send({ date: value.start_date, title: 'Bloqueada' }).expect(409);
    assert.equal((await agent.get(`/api/trainings/${training.id}`).expect(200)).body.data.sessions.length, 1);
});
test('HU28: auditoría y sesión revierten juntas ante error; restricciones SQL protegen escritores externos', async (t) => {
    const context = await fixture();
    t.after(context.close);
    const { agent, csrf } = await login(context.app);
    const training = (await agent.post('/api/trainings').set('X-CSRF-Token', csrf).send(trainingInput()).expect(201)).body.data;
    await context.db.exec(`CREATE FUNCTION fail_session_audit_fn() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entity='training_session' THEN
    RAISE EXCEPTION 'fallo ficticio de auditoría';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER fail_session_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_session_audit_fn();`);
    await agent.post(`/api/trainings/${training.id}/sessions`).set('X-CSRF-Token', csrf)
        .send({ date: training.start_date, title: 'Se revierte' }).expect(500);
    assert.equal((await context.db.prepare('SELECT count(*) AS n FROM training_sessions').get()).n, 0);
    const insert = context.db.prepare('INSERT INTO training_sessions(training_id,date,title,start_time,end_time,created_at) VALUES(?,?,?,?,?,?)');
    for (const [date, start, end] of [['2027-02-30', '09:00', '10:00'], ['2027-01-19', '09:00', '10:00'], ['2027-01-20', '09:70', '10:00']]) {
        await assert.rejects(async () => await insert.run(training.id, date, 'Inválida', start, end, '2026-12-13T00:00:00Z'));
    }
    await insert.run(training.id, training.start_date, 'Válida', '09:00', '10:00', '2026-12-13T00:00:00Z');
    await assert.rejects(async () => await context.db.prepare("UPDATE trainings SET end_time='09:30' WHERE id=?").run(training.id), /sesiones/);
    await assert.rejects(insert.run(999999, training.start_date, 'Referencia inválida', '09:00', '10:00', '2026-12-13T00:00:00Z'), { code: '23503' });
});
