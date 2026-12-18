import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login } from './helpers.js';
import request from 'supertest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createTestDatabase } from './database.js';
import { createCommercialService } from '../server/services/commercial-service.js';
import { brandNameKey, parseBrandInput, parseCampaignInput } from '../server/validation/commercial-validation.js';

test('HU-20 unidad: nombre normalizado conserva acentos y rechaza datos vacíos o tipos inválidos', () => {
  assert.equal(brandNameKey('  CAFE\u0301   Ficticio '), brandNameKey('café ficticio'));
  assert.notEqual(brandNameKey('café'), brandNameKey('cafe'));
  assert.deepEqual(parseBrandInput({ name: ' A ' }), { name: 'A', active: true });
  for (const input of [{}, { name: '   ' }, { name: 123 }, { name: 'Válida', active: 'false' }, { name: 'Válida', legal_id: 'no acordado' }]) {
    assert.throws(() => parseBrandInput(input), error => error.status === 422);
  }
});

test('HU-21 unidad: valida calendario real, orden de fechas y campaña de un día', () => {
  const valid = { name: ' Campaña ficticia ', start_date: '2028-02-29', end_date: '2028-02-29' };
  assert.equal(parseCampaignInput(valid).name, 'Campaña ficticia');
  for (const input of [
    { ...valid, name: '' }, { ...valid, start_date: '2027-02-29' },
    { ...valid, end_date: '2028-02-28' }, { ...valid, start_date: '2028-2-29' },
    { name: 'Sin período' }, { ...valid, description: 'no acordado' },
  ]) assert.throws(() => parseCampaignInput(input), error => error.status === 422);
});

test('HU-20 CP-20-V: coordinador registra una marca y consulta la información persistida', async t => {
  const context = await fixture();
  t.after(context.close);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const created = await coordinator.agent.post('/api/brands').set('X-CSRF-Token', coordinator.csrf)
    .send({ name: ' Marca   Ficticia ' }).expect(201);
  assert.equal(created.body.data.name, 'Marca Ficticia');
  assert.equal(created.body.data.active, true);
  const list = await coordinator.agent.get('/api/brands?search=ficticia').expect(200);
  assert.equal(list.body.meta.total, 1);
  assert.equal(list.body.data[0].id, created.body.data.id);
  assert.equal((await context.db.prepare('SELECT name FROM brands WHERE id=?').get(created.body.data.id)).name, 'Marca Ficticia');
  assert.equal('normalized_name' in created.body.data, false);
});

test('HU-20 CP-20-I: duplicado Unicode/espacios se rechaza con 409 y sin auditoría parcial', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const create = input => admin.agent.post('/api/brands').set('X-CSRF-Token', admin.csrf).send(input);
  await create({ name: 'Café Ficticio' }).expect(201);
  const count = (await context.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity='brand'").get()).n;
  await create({ name: '  CAFE\u0301   FICTICIO  ' }).expect(409);
  await create({ name: ' ' }).expect(422);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM brands').get()).n, 1);
  assert.equal((await context.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity='brand'").get()).n, count);
});

test('HU-20 CP-20-L: asociar y desactivar conserva capacitación y vínculo histórico', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const original = await context.db.prepare('SELECT * FROM trainings WHERE id=1').get();
  const brand = (await admin.agent.post('/api/brands').set('X-CSRF-Token', admin.csrf).send({ name: 'Histórica' }).expect(201)).body.data;
  const relation = `/api/brands/${brand.id}/trainings/1`;
  const first = await admin.agent.put(relation).set('X-CSRF-Token', admin.csrf).send({}).expect(200);
  assert.deepEqual(first.body.data, { brand_id: brand.id, training_id: 1 });
  const audit = (await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get()).n;
  await admin.agent.put(relation).set('X-CSRF-Token', admin.csrf).send({}).expect(200);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get()).n, audit, 'vínculo idempotente');
  const updated = await admin.agent.put(`/api/brands/${brand.id}`).set('X-CSRF-Token', admin.csrf).send({ name: 'Histórica', active: false }).expect(200);
  assert.equal(updated.body.data.active, false);
  const linked = await admin.agent.get(`/api/brands/${brand.id}/trainings`).expect(200);
  assert.equal(linked.body.data[0].id, 1);
  assert.equal(linked.body.meta.total, 1);
  await admin.agent.put(`/api/brands/${brand.id}/trainings/2`).set('X-CSRF-Token', admin.csrf).send({}).expect(422);
  const active = await admin.agent.get('/api/brands?active=true').expect(200);
  assert.equal(active.body.meta.total, 0);
  assert.deepEqual(await context.db.prepare('SELECT * FROM trainings WHERE id=1').get(), original);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_brands').get()).n, 1);
});

test('HU-20: editar conserva identidad, impide duplicar otra marca y valida identificadores', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const service = createCommercialService(context.db);
  const first = await service.createBrand({ name: 'Primera' }, admin.user);
  const second = await service.createBrand({ name: 'Segunda' }, admin.user);
  await admin.agent.put(`/api/brands/${second.id}`).set('X-CSRF-Token', admin.csrf).send({ name: ' PRIMERA ' }).expect(409);
  const updated = await admin.agent.put(`/api/brands/${first.id}`).set('X-CSRF-Token', admin.csrf).send({ name: 'Primera actualizada', active: true }).expect(200);
  assert.equal(updated.body.data.id, first.id);
  assert.equal(updated.body.data.created_at, first.created_at);
  await admin.agent.put('/api/brands/999999').set('X-CSRF-Token', admin.csrf).send({ name: 'Ausente' }).expect(404);
  await admin.agent.get('/api/brands?active=1').expect(422);
  await admin.agent.get('/api/brands?pageSize=101').expect(422);
  await admin.agent.get('/api/brands/0/trainings').expect(422);
});

test('HU-21 CP-21-V/I/L: persiste campaña, permite un día y relación opcional múltiple provisional', async t => {
  const context = await fixture(); t.after(context.close);
  const coordinator = await login(context.app, 'coordinacion@demo.test');
  const create = input => coordinator.agent.post('/api/campaigns').set('X-CSRF-Token', coordinator.csrf).send(input);
  const input = { name: 'Campaña ficticia', start_date: '2027-01-20', end_date: '2027-01-20' };
  const first = (await create(input).expect(201)).body.data;
  const second = (await create({ ...input, name: 'Campaña superpuesta' }).expect(201)).body.data;
  await create({ ...input, end_date: '2027-01-19' }).expect(422);
  await create({ ...input, start_date: '2027-02-30', end_date: '2027-03-01' }).expect(422);
  for (const campaign of [first, second]) {
    const response = await coordinator.agent.put(`/api/campaigns/${campaign.id}/trainings/1`).set('X-CSRF-Token', coordinator.csrf).send({}).expect(200);
    assert.deepEqual(response.body.data, { campaign_id: campaign.id, training_id: 1 });
    const list = await coordinator.agent.get(`/api/campaigns/${campaign.id}/trainings?pageSize=1`).expect(200);
    assert.equal(list.body.data[0].id, 1);
    assert.equal(list.body.meta.total, 1);
  }
  const list = await coordinator.agent.get('/api/campaigns?search=ficticia').expect(200);
  assert.equal(list.body.meta.total, 1);
  assert.equal(list.body.data[0].id, first.id);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_campaigns WHERE training_id=2').get()).n, 0, 'actividad sin campaña válida');
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM campaigns').get()).n, 2);
});

test('HU-20/21: relaciones inexistentes y capacitación cerrada no dejan escrituras', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const service = createCommercialService(context.db);
  const brand = await service.createBrand({ name: 'Marca límites' }, admin.user);
  const campaign = await service.createCampaign({ name: 'Campaña límites', start_date: '2027-01-01', end_date: '2027-01-31' }, admin.user);
  for (const [path, id] of [['brands', brand.id], ['campaigns', campaign.id]]) {
    await admin.agent.get(`/api/${path}/999999/trainings`).expect(404);
    await admin.agent.put(`/api/${path}/999999/trainings/1`).set('X-CSRF-Token', admin.csrf).send({}).expect(404);
    await admin.agent.put(`/api/${path}/${id}/trainings/999999`).set('X-CSRF-Token', admin.csrf).send({}).expect(404);
    await admin.agent.put(`/api/${path}/${id}/trainings/1`).set('X-CSRF-Token', admin.csrf).send({ surprise: true }).expect(422);
  }
  for (const status of ['finalizada', 'cancelada']) {
    await context.db.prepare('UPDATE trainings SET status=? WHERE id=1').run(status);
    for (const [path, id] of [['brands', brand.id], ['campaigns', campaign.id]]) {
      await admin.agent.put(`/api/${path}/${id}/trainings/1`).set('X-CSRF-Token', admin.csrf).send({}).expect(409);
    }
  }
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_brands').get()).n, 0);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_campaigns').get()).n, 0);
});

test('HU-20/21: exige sesión, permisos y CSRF; lectura global no permite escritura', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const instructor = await login(context.app, 'instructor@demo.test');
  const reader = await login(context.app, 'participante@demo.test');
  await context.db.prepare("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='rrhh'").run(reader.user.id);
  for (const path of ['brands', 'campaigns']) {
    await request(context.app).get(`/api/${path}`).expect(401);
    await instructor.agent.get(`/api/${path}`).expect(403);
    await reader.agent.get(`/api/${path}`).expect(200);
    await admin.agent.post(`/api/${path}`).send({ name: 'CSRF' }).expect(403);
    await reader.agent.post(`/api/${path}`).set('X-CSRF-Token', reader.csrf).send({ name: 'Sin permiso' }).expect(403);
  }
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM brands').get()).n, 0);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM campaigns').get()).n, 0);
});

test('HU-20/21 AD-76: fallo de auditoría revierte alta, edición y asociación', async t => {
  const context = await fixture(); t.after(context.close);
  const admin = await login(context.app);
  const service = createCommercialService(context.db);
  const brand = await service.createBrand({ name: 'Marca rollback' }, admin.user);
  const campaignInput = { name: 'Campaña rollback', start_date: '2027-01-01', end_date: '2027-01-31' };
  const campaign = await service.createCampaign(campaignInput, admin.user);
  await context.db.exec(`CREATE FUNCTION fail_commercial_audit_fn() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entity IN ('brand','campaign','training_brand','training_campaign') THEN
    RAISE EXCEPTION 'auditoria ficticia bloqueada';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER fail_commercial_audit BEFORE INSERT ON audit_log
FOR EACH ROW EXECUTE FUNCTION fail_commercial_audit_fn();`);
  await assert.rejects(() => service.createBrand({ name: 'No debe persistir' }, admin.user), /auditoria ficticia/);
  await assert.rejects(() => service.createCampaign({ ...campaignInput, name: 'Tampoco persiste' }, admin.user), /auditoria ficticia/);
  await assert.rejects(() => service.updateBrand(brand.id, { name: 'No debe cambiar', active: false }, admin.user), /auditoria ficticia/);
  await assert.rejects(() => service.associate('brand', brand.id, 1, {}, admin.user), /auditoria ficticia/);
  await assert.rejects(() => service.associate('campaign', campaign.id, 1, {}, admin.user), /auditoria ficticia/);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM brands').get()).n, 1);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM campaigns').get()).n, 1);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_brands').get()).n, 0);
  assert.equal((await context.db.prepare('SELECT COUNT(*) AS n FROM training_campaigns').get()).n, 0);
  assert.equal((await context.db.prepare('SELECT name FROM brands WHERE id=?').get(brand.id)).name, brand.name);
  await context.db.exec('DROP TRIGGER fail_commercial_audit ON audit_log; DROP FUNCTION fail_commercial_audit_fn();');
  assert.equal((await service.createBrand({ name: 'Conexión recuperada' }, admin.user)).name, 'Conexión recuperada');
});

test('HU-20/21 AD-76 PostgreSQL: migración incremental conserva histórico, persiste relaciones y reapertura no duplica', async t => {
  const base = resolve('.verification'); mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, 'commercial-migration-'));
  const migrationsDirectory = join(directory, 'migrations'); mkdirSync(migrationsDirectory);
  let db;
  t.after(async () => {
    await db?.cleanup();
    if (dirname(resolve(directory)) !== base) throw new Error('Temporal fuera de .verification');
    rmSync(directory, { recursive: true, force: true });
  });
  writeFileSync(join(migrationsDirectory, '001_schema.sql'), readFileSync(new URL('../server/migrations/postgresql/001_schema.sql', import.meta.url)));
  db = await createTestDatabase({ migrationsDirectory });
  await db.prepare("INSERT INTO users (id,first_name,last_name,email,password_hash,created_at,updated_at) VALUES (1,'Persona','Ficticia','catalogo@demo.test','sin-login','2026-12-13','2026-12-13')").run();
  await db.prepare("INSERT INTO trainings (id,code,title,start_date,end_date,start_time,end_time,modality,location,capacity,status,responsible_id,created_at,updated_at) VALUES (1,'HISTORICO','Histórico ficticio','2027-01-01','2027-01-01','09:00','10:00','presencial','Sala ficticia',5,'planificada',1,'2026-12-13','2026-12-13')").run();
  const before = await db.prepare('SELECT * FROM trainings').all();
  await db.prepare("INSERT INTO brands (id,name,normalized_name,created_at,updated_at) VALUES (1,'Persistida','persistida','2026-12-13','2026-12-13')").run();
  await db.prepare("INSERT INTO campaigns (id,name,start_date,end_date,created_at,updated_at) VALUES (1,'Persistida','2027-01-01','2027-01-01','2026-12-13','2026-12-13')").run();
  await db.prepare('INSERT INTO training_brands VALUES (1,1)').run();
  await db.prepare('INSERT INTO training_campaigns VALUES (1,1)').run();
  writeFileSync(join(migrationsDirectory, '002_integrity.sql'), readFileSync(new URL('../server/migrations/postgresql/002_integrity.sql', import.meta.url)));
  db = await db.reopen({ migrationsDirectory });
  assert.deepEqual(await db.prepare('SELECT * FROM trainings').all(), before);
  await assert.rejects(() => db.prepare('INSERT INTO training_brands VALUES (999,1)').run(), error => error.code === '23503');
  await assert.rejects(() => db.prepare('INSERT INTO training_campaigns VALUES (1,999)').run(), error => error.code === '23503');
  await assert.rejects(() => db.prepare('DELETE FROM brands WHERE id=1').run(), error => error.code === '23503');
  await assert.rejects(() => db.prepare("UPDATE campaigns SET end_date='2027-02-30' WHERE id=1").run(), error => error.code === '23514');
  await assert.rejects(() => db.prepare("UPDATE campaigns SET start_date='2028-01-01' WHERE id=1").run(), error => error.code === '23514');
  db = await db.reopen({ migrationsDirectory });
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM schema_migrations WHERE version='002_integrity.sql'").get()).n, 1);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM training_brands').get()).n, 1);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM training_campaigns').get()).n, 1);
  assert.deepEqual(await db.prepare('SELECT * FROM trainings').all(), before);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM training_brands b LEFT JOIN brands c ON c.id=b.brand_id LEFT JOIN trainings t ON t.id=b.training_id WHERE c.id IS NULL OR t.id IS NULL').get()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM training_campaigns c LEFT JOIN campaigns p ON p.id=c.campaign_id LEFT JOIN trainings t ON t.id=c.training_id WHERE p.id IS NULL OR t.id IS NULL').get()).n, 0);
});
