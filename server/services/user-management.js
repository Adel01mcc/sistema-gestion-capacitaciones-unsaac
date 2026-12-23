import { HttpError, paginated } from '../errors.js';
import { parseUserInput, parseUserQuery, parseUserRoles } from '../validation/user-validation.js';
import { assertAdminRemains, assertPermission, assertUserCreation, assertUserEdition } from '../authorization/user-policy.js';

// Puertos asíncronos por inyección: no conoce Express, SQL ni scrypt.
export function createUserService({ users, roles, sessions, runInTransaction, passwordHasher, writeAudit, clock }) {
  async function get(id) {
    const user = await users.find(id);
    if (!user) throw new HttpError(404, 'El usuario no existe.');
    return user;
  }
  async function assertUnique(value, id = 0) {
    if (await users.emailExists(value.email, id)) throw new HttpError(409, 'El correo ya está registrado.', { email: 'Use otro correo.' });
    if (value.document && await users.documentExists(value.document, id)) throw new HttpError(409, 'El documento ya está registrado.', { document: 'Use otro documento.' });
  }
  async function protectAdmin(current, active, roleCodes) {
    assertAdminRemains(current, active, roleCodes, await users.otherActiveAdmins(current.id));
  }
  return {
    get,
    async list(query, forcedRole) {
      const filters = parseUserQuery(query, forcedRole);
      const { rows, total } = await users.search(filters);
      return paginated(rows, total, filters.page, filters.pageSize);
    },
    async create(input, actorId) {
      const value = parseUserInput(input);
      // null es exclusivamente la semilla local; ninguna ruta pública lo acepta.
      if (actorId !== null) assertUserCreation(await get(actorId), value, await roles.participantIsPrivileged());
      const hash = await passwordHasher(value.password);
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        // Se reevalúa tras el await: un permiso revocado no autoriza la escritura.
        if (actorId !== null) assertUserCreation(await get(actorId), value, await roles.participantIsPrivileged());
        await assertUnique(value);
        const id = await users.insert(value, hash, clock());
        await users.setRoles(id, value.roles);
        await writeAudit(actorId, 'create', 'user', id);
        return get(id);
      });
    },
    async update(id, input, actorId) {
      const value = parseUserInput(input, true);
      assertUserEdition(await get(actorId), await get(id), value);
      const hash = value.password ? await passwordHasher(value.password) : null;
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        const current = await get(id);
        assertUserEdition(await get(actorId), current, value);
        await protectAdmin(current, value.active, value.roles || current.roles);
        await assertUnique(value, id);
        await users.update(id, value, clock());
        if (value.roles) await users.setRoles(id, value.roles);
        if (hash) await users.setPassword(id, hash);
        if (!value.active || hash) await sessions.revokeUser(id);
        await writeAudit(actorId, 'update', 'user', id);
        return get(id);
      });
    },
    async assignRoles(id, input, actorId) {
      const roleCodes = parseUserRoles(input);
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        assertPermission(await get(actorId), 'roles.manage');
        const current = await get(id);
        await protectAdmin(current, current.active, roleCodes);
        await users.setRoles(id, roleCodes);
        await writeAudit(actorId, 'assign_roles', 'user', id);
        return get(id);
      });
    },
  };
}
