import { createApp } from './app.js';
import { createDatabase } from './db.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.PORT || 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT debe ser un puerto válido.');
const production = process.env.NODE_ENV === 'production';
const host = process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1');
const trustProxy = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) throw new Error('TRUST_PROXY_HOPS debe ser un entero entre 0 y 5.');

async function start() {
  if (production && !existsSync(fileURLToPath(new URL('../dist/index.html', import.meta.url)))) {
    const error = new Error('Ejecute npm run build antes de iniciar producción.');
    error.code = 'FRONTEND_BUILD_MISSING';
    throw error;
  }
  const db = await createDatabase();
  const app = createApp({ db, secureCookies: production, trustProxy });
  let reminderTask;
  async function processNotifications() {
    if (reminderTask) return;
    reminderTask = app.locals.notifications.reminders.run();
    try { await reminderTask; } catch (error) { console.error('Avisos pendientes de procesamiento:', { code: error.code || 'NOTIFICATION_RETRY' }); }
    finally { reminderTask = null; }
  }
  const reminderTimer = setInterval(processNotifications, 60000);
  reminderTimer.unref();
  void processNotifications();
  const server = app.listen(port, host, () => console.log(`Paz Sur API: http://${host}:${port}`));
  server.on('error', async error => { clearInterval(reminderTimer); console.error('No se pudo iniciar HTTP:', error.code || 'HTTP_ERROR'); await reminderTask?.catch(() => {}); await db.close(); process.exitCode = 1; });
  let closing = false;
  function shutdown() {
    if (closing) return;
    closing = true;
    clearInterval(reminderTimer);
    server.close(async () => { await reminderTask?.catch(() => {}); await db.close(); process.exit(0); });
    server.closeIdleConnections();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(error => {
  console.error('No se pudo iniciar la API. Revise PostgreSQL, el certificado CA y las migraciones.', { code: error.code || 'STARTUP_ERROR' });
  process.exitCode = 1;
});
