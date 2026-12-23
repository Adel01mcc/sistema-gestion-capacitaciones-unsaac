import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createOrganizationService } from '../services/organization-service.js';

export function createOrganizationRouter(db) {
  const router = Router(), service = createOrganizationService(db);
  router.use(requireAuth);
  router.get('/sites', async (req, res) => res.json(await service.listSites(req.query)));
  router.get('/sites/:id', async (req, res) => res.json({ data: await service.getSite(idParam(req.params.id)) }));
  router.post('/sites', requirePermission('workers.manage'), async (req, res) => res.status(201).json({ data: await service.createSite(req.body, req.user) }));
  router.put('/sites/:id', requirePermission('workers.manage'), async (req, res) => res.json({ data: await service.updateSite(idParam(req.params.id), req.body, req.user) }));
  router.get('/areas', async (req, res) => res.json(await service.listAreas(req.query)));
  router.post('/areas', requirePermission('workers.manage'), async (req, res) => res.status(201).json({ data: await service.createArea(req.body, req.user) }));
  router.put('/areas/:id', requirePermission('workers.manage'), async (req, res) => res.json({ data: await service.updateArea(idParam(req.params.id), req.body, req.user) }));
  router.get('/workers', requirePermission('workers.manage', 'history.view'), async (req, res) => res.json(await service.listWorkers(req.query, req.user)));
  router.get('/workers/:id', requirePermission('workers.manage', 'history.view'), async (req, res) => res.json({ data: await service.getWorker(idParam(req.params.id), req.user) }));
  router.get('/workers/:id/assignments', requirePermission('workers.manage', 'history.view'), async (req, res) => res.json(await service.listAssignments(idParam(req.params.id), req.query, req.user)));
  router.post('/workers', requirePermission('workers.manage'), async (req, res) => res.status(201).json({ data: await service.createWorker(req.body, req.user) }));
  router.put('/workers/:id', requirePermission('workers.manage'), async (req, res) => res.json({ data: await service.updateWorker(idParam(req.params.id), req.body, req.user) }));
  return router;
}
