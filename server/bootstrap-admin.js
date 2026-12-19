import { pathToFileURL } from 'node:url';
import { createDatabase, now, transaction } from './db.js';
import { createUserRepository } from './repositories/user-repository.js';
import { createRoleRepository } from './repositories/role-repository.js';
import { createAuthRepository } from './repositories/auth-repository.js';
import { createUserService } from './services/user-management.js';
import { hashPassword, audit } from './security.js';
import { HttpError } from './errors.js';

// HU01/HU02/HU16: alta inicial mediante consola del servidor. El frontend
// conserva login y gestión de usuarios; no se publica autorregistro privilegiado.
export async function bootstrapAdmin(db, input) {
  if (input?.roles !== undefined || input?.active !== undefined) throw new HttpError(422,'El alta inicial fija administrador activo. No envíe roles ni active.');
  const users = createUserRepository(db);
  const service = createUserService({
    users, roles:createRoleRepository(db), sessions:createAuthRepository(db),
    passwordHasher:hashPassword, writeAudit:(...args)=>audit(db,...args), clock:now,
    runInTransaction:operation=>transaction(db,async()=>{
      await users.lockAdministration();
      const existing = await db.prepare("SELECT COUNT(*) AS n FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE r.code='administrador'").get();
      if (existing.n > 0) throw new HttpError(409,'Ya existe una cuenta administradora. Gestione las cuentas desde el frontend; no se cambió ningún usuario.');
      return operation();
    }),
  });
  return service.create({ ...input,active:true,roles:['administrador'] },null);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let db;
  try {
    const input = {
      first_name:process.env.ADMIN_FIRST_NAME, last_name:process.env.ADMIN_LAST_NAME,
      email:process.env.ADMIN_EMAIL, password:process.env.ADMIN_PASSWORD,
      document:process.env.ADMIN_DOCUMENT || null, department:process.env.ADMIN_DEPARTMENT || '',
    };
    if (!input.first_name || !input.last_name || !input.email || !input.password) throw new HttpError(422,'Configure ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_EMAIL y ADMIN_PASSWORD en el entorno privado.');
    db = await createDatabase();
    await bootstrapAdmin(db,input);
    console.log('Cuenta administradora inicial creada. Inicie sesión desde el frontend con las credenciales que configuró.');
  } catch(error) {
    console.error(error instanceof HttpError ? error.message : 'No se pudo crear la cuenta administradora. Revise la configuración PostgreSQL y las validaciones.');
    process.exitCode=1;
  } finally { await db?.close(); }
}
