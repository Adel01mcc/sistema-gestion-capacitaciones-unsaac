import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission, hashPassword, audit } from '../security.js';
import { now, transaction } from '../db.js';
import { createUserRepository } from '../repositories/user-repository.js';
import { createRoleRepository } from '../repositories/role-repository.js';
import { createAuthRepository } from '../repositories/auth-repository.js';
import { createParticipantService } from '../services/participant-service.js';
import { createEnrollment, updateEnrollment } from '../services/enrollment-service.js';
import { getAttendance, recordAttendance } from '../services/attendance-service.js';

export function createParticipationRouter(db, events) {
  const participants = createParticipantService({
    users: createUserRepository(db), roles: createRoleRepository(db), sessions: createAuthRepository(db),
    runInTransaction: operation => transaction(db, operation), passwordHasher: hashPassword,
    writeAudit: (...args) => audit(db, ...args), clock: now,
  });
  const router = Router();
  router.use(requireAuth);
  router.get('/participants', requirePermission('users.manage', 'people.manage'), async (req, res) => res.json(await participants.list(req.query, req.user.id)));
  router.get('/participants/:id', requirePermission('users.manage', 'people.manage'), async (req, res) => res.json({ data: await participants.get(idParam(req.params.id), req.user.id) }));
  router.post('/participants', requirePermission('users.manage', 'people.manage'), async (req, res) => res.status(201).json({ data: await participants.create(req.body, req.user.id) }));
  router.put('/participants/:id', requirePermission('users.manage', 'people.manage'), async (req, res) => res.json({ data: await participants.update(idParam(req.params.id), req.body, req.user.id) }));
  router.post('/trainings/:id/enrollments', requirePermission('trainings.manage'), async (req, res) => res.status(201).json({ data: await createEnrollment(db, idParam(req.params.id), req.body, req.user, events) }));
  router.patch('/enrollments/:id', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await updateEnrollment(db, idParam(req.params.id), req.body, req.user, events) }));
  router.get('/sessions/:id/attendance', async (req, res) => res.json({ data: await getAttendance(db, idParam(req.params.id), req.user) }));
  router.put('/sessions/:id/attendance', requirePermission('trainings.manage', 'teaching.manage'), async (req, res) => res.json({ data: await recordAttendance(db, idParam(req.params.id), req.body, req.user) }));
  return router;
}
