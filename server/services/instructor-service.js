import { HttpError } from '../errors.js';
import { assertPermission } from '../authorization/user-policy.js';
import { parseInstructorInput } from '../validation/instructor-validation.js';

// Mismos puertos de identidad que usuarios, con autorización acotada a HU-17.
export function createInstructorService({ users, roles, sessions, runInTransaction, passwordHasher, writeAudit, clock }) {
  async function actor(id) {
    const current = await users.find(id);
    assertPermission(current, 'users.manage', 'people.manage');
    return current;
  }
  async function instructor(id) {
    const current = await users.find(id);
    if (!current?.roles.includes('instructor')) throw new HttpError(404, 'El instructor no existe.');
    if (current.roles.some(role => !['instructor', 'participante'].includes(role)) || current.permissions.some(permission => !['teaching.manage', 'learning.view'].includes(permission))) {
      throw new HttpError(403, 'La cuenta tiene privilegios adicionales y debe gestionarse desde usuarios.');
    }
    return current;
  }
  async function assertRoleSafe() {
    const role = (await roles.list()).find(item => item.code === 'instructor');
    if (!role || role.permissions.some(permission => permission !== 'teaching.manage')) {
      throw new HttpError(403, 'El rol instructor tiene permisos adicionales; solicite revisión administrativa.');
    }
  }
  async function assertUnique(value, id = 0) {
    if (await users.emailExists(value.email, id)) throw new HttpError(409, 'El correo ya está registrado.', { email: 'Use otro correo.' });
    if (value.document && await users.documentExists(value.document, id)) throw new HttpError(409, 'El documento ya está registrado.', { document: 'Use otro documento.' });
  }
  return {
    async get(id, actorId) {
      await actor(actorId);
      return instructor(id);
    },
    async create(input, actorId) {
      const value = parseInstructorInput(input);
      await actor(actorId);
      await assertRoleSafe();
      const hash = await passwordHasher(value.password);
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        await actor(actorId);
        await assertRoleSafe();
        await assertUnique(value);
        const id = await users.insert(value, hash, clock());
        await users.setRoles(id, ['instructor']);
        await writeAudit(actorId, 'create', 'instructor', id);
        return users.find(id);
      });
    },
    async update(id, input, actorId) {
      const value = parseInstructorInput(input, true);
      await actor(actorId);
      await instructor(id);
      const hash = value.password ? await passwordHasher(value.password) : null;
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        await actor(actorId);
        await instructor(id);
        await assertUnique(value, id);
        await users.update(id, value, clock());
        if (hash) await users.setPassword(id, hash);
        if (!value.active || hash) await sessions.revokeUser(id);
        await writeAudit(actorId, 'update', 'instructor', id);
        return users.find(id);
      });
    },
  };
}
