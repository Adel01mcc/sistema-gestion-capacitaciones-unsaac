import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth } from '../security.js';
import { createCommercialService } from '../services/commercial-service.js';

export function createCommercialRouter(db) {
  const router = Router();
  const service = createCommercialService(db);
  router.use(requireAuth);
  router.get('/brands', (req, res) => res.json(service.listBrands(req.query, req.user)));
  router.post('/brands', (req, res) => res.status(201).json({ data: service.createBrand(req.body, req.user) }));
  router.put('/brands/:id', (req, res) => res.json({ data: service.updateBrand(idParam(req.params.id), req.body, req.user) }));
  router.get('/campaigns', (req, res) => res.json(service.listCampaigns(req.query, req.user)));
  router.post('/campaigns', (req, res) => res.status(201).json({ data: service.createCampaign(req.body, req.user) }));
  for (const [path, kind] of [['brands', 'brand'], ['campaigns', 'campaign']]) {
    router.get(`/${path}/:id/trainings`, (req, res) => res.json(service.relatedTrainings(kind, idParam(req.params.id), req.query, req.user)));
    router.put(`/${path}/:id/trainings/:trainingId`, (req, res) => res.json({ data: service.associate(kind, idParam(req.params.id), idParam(req.params.trainingId), req.body, req.user) }));
  }
  return router;
}
