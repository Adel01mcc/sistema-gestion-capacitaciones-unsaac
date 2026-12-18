import { Router } from 'express';
import { asyncRoute, idParam } from '../errors.js';
import { requireAuth, requirePermission, hashPassword, audit } from '../security.js';
import { now, transaction } from '../db.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { createRoleRepository } from '../repositories/role-repository.js';
import { createAuthRepository } from '../repositories/auth-repository.js';
import { createInstructorService } from '../services/instructor-service.js';

export function createInstructorRouter(db) {
  const service = createInstructorService({
    users: createUserRepository(db), roles: createRoleRepository(db), sessions: createAuthRepository(db),
    runInTransaction: operation => transaction(db, operation), passwordHasher: hashPassword,
    writeAudit: (...args) => audit(db, ...args), clock: now,
  });
  const router = Router();
  router.use(requireAuth);
  router.get('/instructors/:id', requirePermission('users.manage', 'people.manage'), async (req, res) => res.json({ data: await service.get(idParam(req.params.id), req.user.id) }));
  router.post('/instructors', requirePermission('users.manage', 'people.manage'), asyncRoute(async (req, res) => res.status(201).json({ data: await service.create(req.body, req.user.id) })));
  router.put('/instructors/:id', requirePermission('users.manage', 'people.manage'), asyncRoute(async (req, res) => res.json({ data: await service.update(idParam(req.params.id), req.body, req.user.id) })));
  return router;
}
