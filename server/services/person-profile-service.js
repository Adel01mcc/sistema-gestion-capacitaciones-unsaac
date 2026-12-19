import { HttpError, paginated } from '../errors.js';
import { assertPermission } from '../authorization/user-policy.js';
import { parseUserInput, parseUserQuery } from '../validation/user-validation.js';

// Instructor y participante comparten identidad y protección de privilegios.
// El rol proviene de composición y no de una petición del cliente.
export function createPersonProfileService({ users, roles, sessions, runInTransaction, passwordHasher, writeAudit, clock }, role) {
  if (!['instructor', 'participante'].includes(role)) throw new TypeError('Perfil restringido desconocido.');
  const entity = role === 'instructor' ? 'instructor' : 'participant';
  const ownPermission = role === 'instructor' ? 'teaching.manage' : 'learning.view';
  async function actor(id) { assertPermission(await users.find(id), 'users.manage', 'people.manage'); }
  async function profile(id) {
    const current = await users.find(id);
    if (!current?.roles.includes(role)) throw new HttpError(404, `El ${role} no existe.`);
    if (current.roles.some(code => !['instructor', 'participante'].includes(code)) || current.permissions.some(permission => !['teaching.manage', 'learning.view'].includes(permission))) {
      throw new HttpError(403, 'La cuenta tiene privilegios adicionales y debe gestionarse desde usuarios.');
    }
    return current;
  }
  function parse(input, update = false) {
    if (input?.roles !== undefined && (!Array.isArray(input.roles) || input.roles.length !== 1 || input.roles[0] !== role)) {
      throw new HttpError(403, `La gestión de ${role === 'instructor' ? 'instructores' : 'participantes'} no permite asignar otros roles.`);
    }
    const value = parseUserInput({ ...input, roles: [role] }, update);
    if (update) delete value.roles;
    return value;
  }
  async function assertRoleSafe() {
    const selected = (await roles.list()).find(item => item.code === role);
    if (!selected || selected.permissions.some(permission => permission !== ownPermission)) {
      throw new HttpError(403, `El rol ${role} tiene permisos adicionales; solicite revisión administrativa.`);
    }
  }
  async function unique(value, id = 0) {
    if (await users.emailExists(value.email, id)) throw new HttpError(409, 'El correo ya está registrado.', { email: 'Use otro correo.' });
    if (value.document && await users.documentExists(value.document, id)) throw new HttpError(409, 'El documento ya está registrado.', { document: 'Use otro documento.' });
  }
  return {
    async list(query, actorId) {
      await actor(actorId);
      const filters = parseUserQuery(query, role);
      const result = await users.search(filters);
      return paginated(result.rows.map(({ id, first_name, last_name, active, department }) => ({ id, first_name, last_name, active, department })), result.total, filters.page, filters.pageSize);
    },
    async get(id, actorId) { await actor(actorId); return profile(id); },
    async create(input, actorId) {
      const value = parse(input);
      await actor(actorId); await assertRoleSafe();
      const hash = await passwordHasher(value.password);
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        await actor(actorId); await assertRoleSafe(); await unique(value);
        const id = await users.insert(value, hash, clock());
        await users.setRoles(id, [role]);
        await writeAudit(actorId, 'create', entity, id);
        return users.find(id);
      });
    },
    async update(id, input, actorId) {
      const value = parse(input, true);
      await actor(actorId); await profile(id);
      const hash = value.password ? await passwordHasher(value.password) : null;
      return runInTransaction(async () => {
        await users.lockAdministration?.();
        await actor(actorId); await profile(id); await unique(value, id);
        await users.update(id, value, clock());
        if (hash) await users.setPassword(id, hash);
        if (!value.active || hash) await sessions.revokeUser(id);
        await writeAudit(actorId, 'update', entity, id);
        return users.find(id);
      });
    },
  };
}
