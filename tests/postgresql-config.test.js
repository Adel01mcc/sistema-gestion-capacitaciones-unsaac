import { test } from 'node:test';
import assert from 'node:assert/strict';
import { databaseConfig } from '../server/db.js';

test('Supabase: DATABASE_URL prevalece sobre campos de motores anteriores y mantiene TLS verificado',()=>{
  const config=databaseConfig({DATABASE_URL:'postgresql://postgres.proyecto:clave%40ficticia@servidor.pooler.supabase.com:5432/postgres?sslmode=require',
    DB_HOST:'127.0.0.1',DB_PORT:'3307',DB_USER:'usuario-anterior',DB_PASSWORD:'ficticia-anterior',DB_DATABASE:'anterior',DB_SCHEMA:'paz_sur'});
  assert.equal(config.host,'servidor.pooler.supabase.com');
  assert.equal(config.port,5432);
  assert.equal(config.database,'postgres');
  assert.equal(config.user,'postgres.proyecto');
  assert.equal(config.password,'clave@ficticia');
  assert.equal(config.ssl.rejectUnauthorized,true);
  assert.equal(config.schema,'paz_sur');
});

test('Supabase: conexiones remotas sin TLS y URL inválida se rechazan sin mostrar secretos',()=>{
  assert.throws(()=>databaseConfig({DATABASE_URL:'postgresql://ficticio:ficticia@proyecto.supabase.co/postgres',DB_SSL:'disable'}),/TLS/);
  assert.throws(()=>databaseConfig({DATABASE_URL:'mysql://ficticio:ficticia@localhost/basedatos'}),/PostgreSQL/);
  assert.throws(()=>databaseConfig({DATABASE_URL:'secreto-ficticio-invalido'}),error=>!error.message.includes('secreto-ficticio-invalido'));
  assert.equal(databaseConfig({DB_HOST:'127.0.0.1',DB_PORT:'55432',DB_SSL:'disable'}).ssl,false);
});
