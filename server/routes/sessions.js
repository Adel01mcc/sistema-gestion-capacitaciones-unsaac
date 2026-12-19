import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createSession, getSessions } from '../services/session-service.js';

export function createSessionRouter(db) {
  const router = Router();
  router.use(requireAuth);
  router.get('/trainings/:id/sessions', async (req, res) => res.json({ data: await getSessions(db, idParam(req.params.id), req.user) }));
  router.post('/trainings/:id/sessions', requirePermission('trainings.manage'), async (req, res) => res.status(201).json({ data: await createSession(db, idParam(req.params.id), req.body, req.user) }));
  return router;
}
