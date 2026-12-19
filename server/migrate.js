import { createDatabase } from './db.js';
const db = await createDatabase();
try { console.log('Migraciones PostgreSQL aplicadas:', await db.prepare('SELECT version,applied_at FROM schema_migrations ORDER BY version').all()); }
finally { await db.close(); }
