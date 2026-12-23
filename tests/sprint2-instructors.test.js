import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixture, login, userInput, trainingInput } from './helpers.js';
import { createInstructorService } from '../server/services/instructor-service.js';
test('AD-51/HU-17: coordinador registra instructor y recupera perfil válido sin privilegios', async () => {
    const context = await fixture();
    try {
        const coordinator = await login(context.app, 'coordinacion@demo.test');
        const input = userInput({ email: 'instructor-sprint2@demo.test', roles: ['instructor'], specialty: 'Seguridad ficticia' });
        const result = await coordinator.agent.post('/api/instructors').set('X-CSRF-Token', coordinator.csrf).send(input).expect(201);
        assert.deepEqual(result.body.data.roles, ['instructor']);
        assert.deepEqual(result.body.data.permissions, ['teaching.manage']);
        assert.equal(result.body.data.specialty, input.specialty);
        assert.equal(result.body.data.password_hash, undefined);
        const listed = await coordinator.agent.get('/api/instructors').query({ search: 'instructor-sprint2' }).expect(200);
        assert.equal(listed.body.data[0].id, result.body.data.id);
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17: actualizar especialidad y desactivar conserva identidad, roles e historia', async () => {
    const context = await fixture();
    try {
        const coordinator = await login(context.app, 'coordinacion@demo.test');
        const instructor = await login(context.app, 'instructor@demo.test');
        const initial = await context.db.prepare('SELECT instructor_id FROM trainings ORDER BY id').all();
        const input = userInput({ first_name: 'Instructor', email: 'instructor@demo.test', document: null, active: false, specialty: 'Especialidad actualizada' });
        delete input.roles;
        delete input.password;
        const updated = await coordinator.agent.put(`/api/instructors/${instructor.user.id}`).set('X-CSRF-Token', coordinator.csrf).send(input).expect(200);
        assert.equal(updated.body.data.id, instructor.user.id);
        assert.equal(updated.body.data.specialty, input.specialty);
        assert.equal(updated.body.data.active, false);
        assert.deepEqual(updated.body.data.roles, ['instructor']);
        assert.deepEqual(await context.db.prepare('SELECT instructor_id FROM trainings ORDER BY id').all(), initial);
        await instructor.agent.get('/api/auth/me').expect(401);
        const rejected = await coordinator.agent.post('/api/trainings').set('X-CSRF-Token', coordinator.csrf).send(trainingInput({ instructor_id: instructor.user.id })).expect(422);
        assert.ok(rejected.body.error.fields.instructor_id);
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17: permisos, CSRF, roles adicionales y cuentas privilegiadas quedan protegidos', async () => {
    const context = await fixture();
    try {
        const coordinator = await login(context.app, 'coordinacion@demo.test');
        const participant = await login(context.app, 'participante@demo.test');
        const input = userInput({ roles: ['instructor'] });
        const initial = (await context.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n;
        await request(context.app).post('/api/instructors').send(input).expect(401);
        await participant.agent.post('/api/instructors').set('X-CSRF-Token', participant.csrf).send(input).expect(403);
        await coordinator.agent.post('/api/instructors').send(input).expect(403);
        for (const roles of [['administrador'], ['instructor', 'coordinador'], []]) {
            await coordinator.agent.post('/api/instructors').set('X-CSRF-Token', coordinator.csrf).send({ ...input, roles }).expect(403);
        }
        await coordinator.agent.put('/api/instructors/4').set('X-CSRF-Token', coordinator.csrf).send(input).expect(404);
        await coordinator.agent.put('/api/instructors/999999').set('X-CSRF-Token', coordinator.csrf).send(input).expect(404);
        await coordinator.agent.put('/api/instructors/invalid').set('X-CSRF-Token', coordinator.csrf).send(input).expect(422);
        await context.db.exec("INSERT INTO user_roles(user_id,role_id) SELECT 1,id FROM roles WHERE code='instructor'");
        await coordinator.agent.put('/api/instructors/1').set('X-CSRF-Token', coordinator.csrf).send({ ...input, roles: ['instructor'] }).expect(403);
        assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, initial);
        assert.equal((await context.db.prepare('SELECT email FROM users WHERE id=1').get()).email, 'admin@demo.test');
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17: datos inválidos y duplicados no dejan perfiles ni roles parciales', async () => {
    const context = await fixture();
    try {
        const actor = await login(context.app, 'coordinacion@demo.test');
        const create = input => actor.agent.post('/api/instructors').set('X-CSRF-Token', actor.csrf).send(input);
        const input = userInput({ roles: ['instructor'] });
        await create(input).expect(201);
        const before = await context.db.prepare('SELECT * FROM users ORDER BY id').all();
        const rolesBefore = await context.db.prepare('SELECT * FROM user_roles ORDER BY user_id,role_id').all();
        for (const invalid of [{ first_name: '' }, { email: 'sin-correo' }, { password: 'corta' }, { specialty: 'x'.repeat(121) }, { active: 'true' }]) {
            await create({ ...input, ...invalid }).expect(422);
        }
        await create({ ...input, email: input.email.toUpperCase(), document: null }).expect(409);
        await create({ ...input, email: 'distinto@demo.test' }).expect(409);
        assert.deepEqual(await context.db.prepare('SELECT * FROM users ORDER BY id').all(), before);
        assert.deepEqual(await context.db.prepare('SELECT * FROM user_roles ORDER BY user_id,role_id').all(), rolesBefore);
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17: fallo de auditoría revierte alta y edición; no revela errores internos', async (t) => {
    const context = await fixture();
    try {
        const actor = await login(context.app, 'coordinacion@demo.test');
        const input = userInput({ roles: ['instructor'], email: 'instructor@demo.test', document: null });
        const before = await context.db.prepare('SELECT * FROM users ORDER BY id').all();
        const rolesBefore = await context.db.prepare('SELECT * FROM user_roles ORDER BY user_id,role_id').all();
        await context.db.exec(`CREATE FUNCTION fail_instructor_audit_fn() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entity='instructor' THEN
    RAISE EXCEPTION 'fallo ficticio';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER fail_instructor_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_instructor_audit_fn();`);
        t.mock.method(console, 'error', () => { });
        for (const operation of [
            actor.agent.post('/api/instructors').set('X-CSRF-Token', actor.csrf).send({ ...input, email: 'fallo@demo.test' }),
            actor.agent.put('/api/instructors/3').set('X-CSRF-Token', actor.csrf).send({ ...input, specialty: 'No debe persistir', active: false }),
        ]) {
            const response = await operation.expect(500);
            assert.deepEqual(response.body, { error: { message: 'Ocurrió un error inesperado. Inténtelo nuevamente.' } });
            assert.deepEqual(await context.db.prepare('SELECT * FROM users ORDER BY id').all(), before);
            assert.deepEqual(await context.db.prepare('SELECT * FROM user_roles ORDER BY user_id,role_id').all(), rolesBefore);
        }
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17 unitaria: revocar permiso durante hash impide persistencia', async () => {
    let actor = { active: true, permissions: ['people.manage'] };
    let inserted = false;
    const service = createInstructorService({
        users: { find: () => actor, lockAdministration: async () => {}, insert: () => { inserted = true; } },
        roles: { list: () => [{ code: 'instructor', permissions: ['teaching.manage'] }] },
        sessions: {}, runInTransaction: operation => operation(),
        passwordHasher: async () => { actor = { active: true, permissions: [] }; return 'hash-ficticio'; },
        writeAudit() { }, clock: () => 'fecha-ficticia',
    });
    await assert.rejects(service.create(userInput({ roles: ['instructor'] }), 2), { status: 403 });
    assert.equal(inserted, false);
});
test('AD-51/HU-17: rol instructor con privilegios alterados no permite escalamiento', async () => {
    const context = await fixture();
    try {
        const actor = await login(context.app, 'coordinacion@demo.test');
        await context.db.exec("INSERT INTO role_permissions(role_id,permission_code) SELECT id,'users.manage' FROM roles WHERE code='instructor'");
        await actor.agent.post('/api/instructors').set('X-CSRF-Token', actor.csrf).send(userInput({ roles: ['instructor'] })).expect(403);
        assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 4);
    }
    finally {
        await context.close();
    }
});
test('PUT /api/trainings/:id rechaza un instructor inactivo y conserva la asignación anterior', async (t) => {
    const context = await fixture();
    t.after(() => context.close());
    const admin = await login(context.app);
    const activeInstructor = await login(context.app, 'instructor@demo.test');
    const inactive = (await admin.agent.post('/api/users').set('X-CSRF-Token', admin.csrf)
        .send(userInput({ roles: ['instructor'], active: false })).expect(201)).body.data;
    assert.deepEqual(inactive.roles, ['instructor']);
    assert.equal(inactive.active, false);

    const input = trainingInput({ instructor_id: activeInstructor.user.id });
    const created = (await admin.agent.post('/api/trainings').set('X-CSRF-Token', admin.csrf)
        .send(input).expect(201)).body.data;
    assert.equal(created.instructor_id, activeInstructor.user.id);

    const path = `/api/trainings/${created.id}`;
    const rejected = await admin.agent.put(path).set('X-CSRF-Token', admin.csrf)
        .send({ ...input, instructor_id: inactive.id }).expect(422);
    assert.ok(rejected.body.error.fields.instructor_id);
    const current = (await admin.agent.get(path).expect(200)).body.data;
    assert.equal(current.instructor_id, created.instructor_id);
});

test('AD-49/CP-03: asignar, reemplazar y desasignar mantiene capacitación y alcance', async () => {
    const context = await fixture();
    try {
        const actor = await login(context.app, 'coordinacion@demo.test');
        const first = await login(context.app, 'instructor@demo.test');
        const input = trainingInput({ code: 'CP-03-ASIGNACION' });
        const create = await actor.agent.post('/api/trainings').set('X-CSRF-Token', actor.csrf).send(input).expect(201);
        const id = create.body.data.id;
        const update = value => actor.agent.put(`/api/trainings/${id}`).set('X-CSRF-Token', actor.csrf).send({ ...input, ...value });
        const assigned = await update({ instructor_id: first.user.id }).expect(200);
        assert.equal(assigned.body.data.instructor_id, first.user.id);
        assert.equal(assigned.body.data.instructor_name, `${first.user.first_name} ${first.user.last_name}`);
        assert.equal((await first.agent.get(`/api/trainings/${id}`).expect(200)).body.data.id, id);
        const second = (await actor.agent.post('/api/instructors').set('X-CSRF-Token', actor.csrf).send(userInput({ roles: ['instructor'] })).expect(201)).body.data;
        await update({ instructor_id: second.id }).expect(200);
        await first.agent.get(`/api/trainings/${id}`).expect(404);
        for (const instructor_id of [4, 999999]) {
            await update({ instructor_id }).expect(422);
            assert.equal((await actor.agent.get(`/api/trainings/${id}`).expect(200)).body.data.instructor_id, second.id);
        }
        const unassigned = await update({ instructor_id: null }).expect(200);
        assert.equal(unassigned.body.data.id, id);
        assert.equal(unassigned.body.data.instructor_id, null);
        await update({ status: 'cancelada' }).expect(200);
        await update({ instructor_id: first.user.id }).expect(409);
    }
    finally {
        await context.close();
    }
});
test('AD-51/HU-17: consulta perfil editable completo con autorización y protección de cuentas', async () => {
    const context = await fixture();
    try {
        const actor = await login(context.app, 'coordinacion@demo.test');
        const participant = await login(context.app, 'participante@demo.test');
        const profile = (await actor.agent.get('/api/instructors/3').expect(200)).body.data;
        assert.equal(profile.email, 'instructor@demo.test');
        assert.equal(typeof profile.department, 'string');
        assert.equal(typeof profile.specialty, 'string');
        assert.equal(profile.password_hash, undefined);
        const { first_name, last_name, email, document, active, department, specialty } = profile;
        const input = { first_name, last_name, email, document, active, department, specialty: `${specialty} actualizado` };
        const updated = (await actor.agent.put('/api/instructors/3').set('X-CSRF-Token', actor.csrf).send(input).expect(200)).body.data;
        assert.equal(updated.specialty, input.specialty);
        assert.equal(updated.id, profile.id);
        assert.deepEqual(updated.roles, profile.roles);
        assert.deepEqual((await actor.agent.get('/api/instructors/3').expect(200)).body.data, updated);
        await request(context.app).get('/api/instructors/3').expect(401);
        await participant.agent.get('/api/instructors/3').expect(403);
        await actor.agent.get('/api/instructors/4').expect(404);
        await actor.agent.get('/api/instructors/999999').expect(404);
        await actor.agent.get('/api/instructors/invalid').expect(422);
        await context.db.exec("INSERT INTO user_roles(user_id,role_id) SELECT 1,id FROM roles WHERE code='instructor'");
        await actor.agent.get('/api/instructors/1').expect(403);
    }
    finally {
        await context.close();
    }
});
