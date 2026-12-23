import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createTraining, dashboard, getTraining, listTrainings, setTrainingSites, updateTraining } from '../services/training-service.js';
import { listReschedulings, rescheduleTraining } from '../services/rescheduling-service.js';

export function createTrainingRouter(db, { events } = {}) {
  const router = Router();
  router.use(requireAuth);
  router.get('/dashboard', async (req, res) => res.json({ data: await dashboard(db, req.user, req.query) }));
  router.get('/trainings', async (req, res) => res.json(await listTrainings(db, req.query, req.user)));
  router.get('/trainings/:id', async (req, res) => res.json({ data: await getTraining(db, idParam(req.params.id), req.user) }));
  router.post('/trainings', requirePermission('trainings.manage'), async (req, res) => res.status(201).json({ data: await createTraining(db, req.body, req.user, { events }) }));
  router.put('/trainings/:id', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await updateTraining(db, idParam(req.params.id), req.body, req.user, { events }) }));
  // HU-25: sedes explícitas de ejecución.
  router.put('/trainings/:id/sites', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await setTrainingSites(db, idParam(req.params.id), req.body, req.user) }));
  // HU-27: reprogramación con motivo e historial.
  router.patch('/trainings/:id/reschedule', requirePermission('trainings.manage'), async (req, res) => res.json({ data: await rescheduleTraining(db, idParam(req.params.id), req.body, req.user, { events }) }));
  router.get('/trainings/:id/reschedulings', async (req, res) => res.json(await listReschedulings(db, idParam(req.params.id), req.query, req.user)));
  return router;
}
