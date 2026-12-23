import { Router } from 'express';
import { requireAuth } from '../security.js';
import { listSites, listTrainingsBySite } from '../services/site-service.js';

export function createSiteRouter(db) {
  const router = Router();
  router.use(requireAuth);
  router.get('/sites', async (req, res) => res.json(await listSites(db, req.query, req.user)));
  router.get('/reports/trainings-by-site', async (req, res) => res.json(await listTrainingsBySite(db, req.query, req.user)));
  return router;
}
