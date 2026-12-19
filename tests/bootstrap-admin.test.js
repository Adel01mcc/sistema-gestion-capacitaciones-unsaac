import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrapAdmin } from '../server/bootstrap-admin.js';
import { createTestDatabase } from './database.js';
import { createApp } from '../server/app.js';
import { login, demoPassword } from './helpers.js';

const input = (extra={})=>({ first_name:'Administración',last_name:'Ficticia',email:'admin.pazsur@demo.test',password:demoPassword,department:'Área ficticia',...extra });

test('HU01/02/16: administrador inicial usa campos del frontend y permite login, usuarios y roles con cookie/CSRF',async t=>{
  const db=await createTestDatabase(); t.after(()=>db.cleanup());
  const user=await bootstrapAdmin(db,input());
  assert.deepEqual(user.roles,['administrador']);
  assert.equal(user.active,true);
  assert.equal(user.password_hash,undefined);
  const row=await db.prepare('SELECT password_hash FROM users WHERE id=?').get(user.id);
  assert.match(row.password_hash,/^scrypt\$/);
  const { agent,csrf }=await login(createApp({ db,rateLimitEnabled:false }),input().email,demoPassword);
  assert.match(csrf,/^[a-f0-9]{64}$/);
  await agent.get('/api/users').expect(200);
  await agent.get('/api/roles').expect(200);
  await assert.rejects(bootstrapAdmin(db,input({ email:'segundo@demo.test' })),{ status:409 });
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n,1);
});

test('HU01/02: datos iniciales inválidos no crean cuentas ni auditoría; dos altas paralelas conservan un solo administrador',async t=>{
  const db=await createTestDatabase(); t.after(()=>db.cleanup());
  for(const overrides of [{first_name:''},{email:'invalido'},{password:'corta'},{roles:['coordinador']},{active:false},{unknown:true}]) {
    await assert.rejects(bootstrapAdmin(db,input(overrides)),{ status:422 });
  }
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_log').get()).n,0);
  const outcomes=await Promise.allSettled([bootstrapAdmin(db,input()),bootstrapAdmin(db,input({email:'paralelo@demo.test'}))]);
  assert.equal(outcomes.filter(row=>row.status==='fulfilled').length,1);
  assert.equal(outcomes.find(row=>row.status==='rejected').reason.status,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n,1);
});
