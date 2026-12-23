import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { getConsolidatedReports, getPendingWorkers } from '../services/report-service.js';
import {
  createTraining,
  dashboard,
  getTraining,
  getTrainingReschedules,
  listTrainings,
  rescheduleTraining,
  updateTraining,
} from '../services/training-service.js';

export function createTrainingRouter(db, { events } = {}) {
  const router = Router();
  router.use(requireAuth);
  router.get('/reports', requirePermission('reports.view'), async (req, res) => res.json(await getConsolidatedReports(db, req.query)));
  router.get('/reports/pending-workers', async (req, res) => res.json(await getPendingWorkers(db, req.query, req.user)));
  router.get('/trainings/:id/reschedules', async (req, res) => res.json({ data: await getTrainingReschedules(db, idParam(req.params.id), req.user) }));
  router.post('/trainings/:id/reschedule', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await rescheduleTraining(db, idParam(req.params.id), req.body, req.user, { events }) }));
  router.get('/dashboard', async (req, res) => res.json({ data: await dashboard(db, req.user) }));
  router.get('/trainings', async (req, res) => res.json(await listTrainings(db, req.query, req.user)));
  router.get('/trainings/:id', async (req, res) => res.json({ data: await getTraining(db, idParam(req.params.id), req.user) }));
  router.post('/trainings', requirePermission('trainings.manage'), async (req, res) => res.status(201).json({ data: await createTraining(db, req.body, req.user, { events }) }));
  router.put('/trainings/:id', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await updateTraining(db, idParam(req.params.id), req.body, req.user, { events }) }));
  return router;
}
