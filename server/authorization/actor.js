import { createUserRepository } from '../repositories/user-repository.js';
import { assertPermission } from './user-policy.js';

// Usar dentro de transaction(): vuelve a leer estado y permisos del actor para
// que una revocación concurrente no autorice una escritura ya iniciada.
export async function currentActor(db, user, ...permissions) {
  const actor = await createUserRepository(db).find(user.id);
  assertPermission(actor, ...permissions);
  return actor;
}
