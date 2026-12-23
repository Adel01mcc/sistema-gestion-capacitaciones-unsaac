import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createRequirementsService } from '../services/requirements-service.js';

export function createRequirementsRouter(db) {
  const router = Router(), service = createRequirementsService(db);
  router.use(requireAuth);
  router.get('/requirements', requirePermission('requirements.manage', 'history.view'), async (req, res) => res.json(await service.listRequirements(req.query)));
  router.get('/requirements/:id', requirePermission('requirements.manage', 'history.view'), async (req, res) => res.json({ data: await service.getRequirement(idParam(req.params.id)) }));
  router.post('/requirements', requirePermission('requirements.manage'), async (req, res) => res.status(201).json({ data: await service.createRequirement(req.body, req.user) }));
  router.put('/requirements/:id', requirePermission('requirements.manage'), async (req, res) => res.json({ data: await service.updateRequirement(idParam(req.params.id), req.body, req.user) }));
  router.put('/requirements/:id/exemptions/:workerId', requirePermission('requirements.manage'), async (req, res) => res.json({ data: await service.setExemption(idParam(req.params.id), idParam(req.params.workerId), req.body, req.user) }));
  router.delete('/requirements/:id/exemptions/:workerId', requirePermission('requirements.manage'), async (req, res) => res.json({ data: await service.removeExemption(idParam(req.params.id), idParam(req.params.workerId), req.body, req.user) }));
  router.get('/requirements/:id/pending-workers', requirePermission('history.view', 'requirements.manage'), async (req, res) => res.json(await service.listPendingForRequirement(idParam(req.params.id), req.query)));
  router.get('/pending-workers', requirePermission('history.view', 'requirements.manage'), async (req, res) => res.json(await service.listPendingWorkers(req.query)));
  return router;
}
