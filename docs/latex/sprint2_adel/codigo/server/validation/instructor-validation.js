import { HttpError } from '../errors.js';
import { parseUserInput } from './user-validation.js';

// Se reutiliza la identidad común; este caso de uso no administra roles.
export function parseInstructorInput(input, update = false) {
  if (input?.roles !== undefined && (!Array.isArray(input.roles) || input.roles.length !== 1 || input.roles[0] !== 'instructor')) {
    throw new HttpError(403, 'La gestión de instructores no permite asignar otros roles.');
  }
  const value = parseUserInput({ ...input, roles: ['instructor'] }, update);
  if (update) delete value.roles;
  return value;
}
