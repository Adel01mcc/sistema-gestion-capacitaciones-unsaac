import { Router } from 'express';
import { asyncRoute, idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';

export function createNotificationRouter({ service, events }) {
  const router = Router();
  router.use(requireAuth);
  router.get('/notifications', asyncRoute(async (req, res) => res.json(await service.list(req.user.id, req.query))));
  router.patch('/notifications/:id/read', asyncRoute(async (req, res) => res.json({ data: await service.markRead(idParam(req.params.id), req.user.id) })));
  router.post('/notifications/retry', requirePermission('trainings.manage'), asyncRoute(async (_req, res) => res.json({ data: await events.retryPending() })));
  return router;
}
