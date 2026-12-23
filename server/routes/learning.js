import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createLearningService } from '../services/learning-service.js';

export function createLearningRouter(db) {
  const router = Router(), service = createLearningService(db);
  router.use(requireAuth);
  router.get('/trainings/:id/enrollments', async (req, res) => res.json(await service.list(req.query, req.user, idParam(req.params.id))));
  router.get('/enrollments', async (req, res) => res.json(await service.list(req.query, req.user)));
  router.get('/enrollments/:id/results', async (req, res) => res.json({ data: await service.result(idParam(req.params.id), req.user) }));
  router.get('/history', async (req, res) => res.json(await service.history(req.query, req.user)));
  router.put('/enrollments/:id/evaluation', async (req, res) => res.json({ data: await service.evaluate(idParam(req.params.id), req.body, req.user) }));
  router.post('/enrollments/:id/certificate', requirePermission('certificates.manage'), async (req, res) => {
    const result = await service.issueCertificate(idParam(req.params.id), req.body, req.user);
    res.status(result.created ? 201 : 200).json({ data: result.data });
  });
  router.get('/certificates/:id/download', async (req, res) => {
    const { code, pdf } = await service.download(idParam(req.params.id), req.user);
    res.set('Cache-Control', 'private, no-store').type('application/pdf').attachment(`${code}.pdf`).send(pdf);
  });
  return router;
}
