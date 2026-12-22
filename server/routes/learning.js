import { Router } from 'express';
import { idParam } from '../errors.js';
import { requireAuth, requirePermission } from '../security.js';
import { createLearningService } from '../services/learning-service.js';

export function createLearningRouter(db, options) {
  const router = Router(), service = createLearningService(db, options);
  router.use(requireAuth);
  router.post('/trainings/:id/enrollments', requirePermission('people.manage'), async (req, res) => res.status(201).json({ data: await service.enroll(idParam(req.params.id), req.body, req.user) }));
  router.patch('/enrollments/:id', requirePermission('people.manage'), async (req, res) => res.json({ data: await service.changeEnrollment(idParam(req.params.id), req.body, req.user) }));
  router.get('/trainings/:id/enrollments', async (req, res) => res.json(await service.list(req.query, req.user, idParam(req.params.id))));
  router.get('/enrollments', async (req, res) => res.json(await service.list(req.query, req.user)));
  router.get('/enrollments/:id/results', async (req, res) => res.json({ data: await service.result(idParam(req.params.id), req.user) }));
  router.get('/history', async (req, res) => res.json(await service.history(req.query, req.user)));
  router.get('/sessions/:id/attendance', async (req, res) => res.json({ data: await service.attendance(idParam(req.params.id), req.user) }));
  router.put('/sessions/:id/attendance', async (req, res) => res.json({ data: await service.recordAttendance(idParam(req.params.id), req.body, req.user) }));
  router.put('/enrollments/:id/evaluation', async (req, res) => res.json({ data: await service.evaluate(idParam(req.params.id), req.body, req.user) }));
  router.post('/enrollments/:id/certificate', requirePermission('certificates.manage'), async (req, res) => {
    const result = await service.issueCertificate(idParam(req.params.id), req.user);
    res.status(result.created ? 201 : 200).json({ data: result.certificate });
  });
  router.get('/certificates/:id/download', async (req, res) => {
    const { code, pdf } = await service.download(idParam(req.params.id), req.user);
    res.type('application/pdf').attachment(`${code}.pdf`).send(pdf);
  });
  return router;
}
