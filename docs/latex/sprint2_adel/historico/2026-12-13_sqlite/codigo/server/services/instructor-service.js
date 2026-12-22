import { HttpError } from '../errors.js';
import { assertPermission } from '../authorization/user-policy.js';
import { parseInstructorInput } from '../validation/instructor-validation.js';

// Mismos puertos de identidad que usuarios, con autorización acotada a HU-17.
export function createInstructorService({ users, roles, sessions, runInTransaction, passwordHasher, writeAudit, clock }) {
  function actor(id) {
    const current = users.find(id);
    assertPermission(current, 'users.manage', 'people.manage');
    return current;
  }
  function instructor(id) {
    const current = users.find(id);
    if (!current?.roles.includes('instructor')) throw new HttpError(404, 'El instructor no existe.');
    if (current.roles.some(role => !['instructor', 'participante'].includes(role)) || current.permissions.some(permission => !['teaching.manage', 'learning.view'].includes(permission))) {
      throw new HttpError(403, 'La cuenta tiene privilegios adicionales y debe gestionarse desde usuarios.');
    }
    return current;
  }
  function assertRoleSafe() {
    const role = roles.list().find(item => item.code === 'instructor');
    if (!role || role.permissions.some(permission => permission !== 'teaching.manage')) {
      throw new HttpError(403, 'El rol instructor tiene permisos adicionales; solicite revisión administrativa.');
    }
  }
  function assertUnique(value, id = 0) {
    if (users.emailExists(value.email, id)) throw new HttpError(409, 'El correo ya está registrado.', { email: 'Use otro correo.' });
    if (value.document && users.documentExists(value.document, id)) throw new HttpError(409, 'El documento ya está registrado.', { document: 'Use otro documento.' });
  }
  return {
    get(id, actorId) {
      actor(actorId);
      return instructor(id);
    },
    async create(input, actorId) {
      const value = parseInstructorInput(input);
      actor(actorId);
      assertRoleSafe();
      const hash = await passwordHasher(value.password);
      return runInTransaction(() => {
        actor(actorId);
        assertRoleSafe();
        assertUnique(value);
        const id = users.insert(value, hash, clock());
        users.setRoles(id, ['instructor']);
        writeAudit(actorId, 'create', 'instructor', id);
        return users.find(id);
      });
    },
    async update(id, input, actorId) {
      const value = parseInstructorInput(input, true);
      actor(actorId);
      instructor(id);
      const hash = value.password ? await passwordHasher(value.password) : null;
      return runInTransaction(() => {
        actor(actorId);
        instructor(id);
        assertUnique(value, id);
        users.update(id, value, clock());
        if (hash) users.setPassword(id, hash);
        if (!value.active || hash) sessions.revokeUser(id);
        writeAudit(actorId, 'update', 'instructor', id);
        return users.find(id);
      });
    },
  };
}
