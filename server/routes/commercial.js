import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth } from '../security.js';
import { createCommercialService } from '../services/commercial-service.js';

export function createCommercialRouter(db) {
  const router = Router();
  const service = createCommercialService(db);
  router.use(requireAuth);
  router.get('/brands', async (req, res) => res.json(await service.listBrands(req.query, req.user)));
  router.post('/brands', async (req, res) => res.status(201).json({ data: await service.createBrand(req.body, req.user) }));
  router.put('/brands/:id', async (req, res) => res.json({ data: await service.updateBrand(idParam(req.params.id), req.body, req.user) }));
  router.get('/campaigns', async (req, res) => res.json(await service.listCampaigns(req.query, req.user)));
  router.post('/campaigns', async (req, res) => res.status(201).json({ data: await service.createCampaign(req.body, req.user) }));
  for (const [path, kind] of [['brands', 'brand'], ['campaigns', 'campaign']]) {
    router.get(`/${path}/:id/trainings`, async (req, res) => res.json(await service.relatedTrainings(kind, idParam(req.params.id), req.query, req.user)));
    router.put(`/${path}/:id/trainings/:trainingId`, async (req, res) => res.json({ data: await service.associate(kind, idParam(req.params.id), idParam(req.params.trainingId), req.body, req.user) }));
  }
  return router;
}
