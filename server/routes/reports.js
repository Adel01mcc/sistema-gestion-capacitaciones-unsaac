import { Router } from 'express';
import { requireAuth, requirePermission } from '../security.js';
import { exportReportsCsv, getReports } from '../services/reports-service.js';

export function createReportsRouter(db) {
  const router = Router();
  router.get('/reports', requireAuth, requirePermission('reports.view'), async (req, res) => res.json(await getReports(db, req.query, req.user)));
  router.get('/reports/export.csv', requireAuth, requirePermission('reports.view'), async (req, res) => {
    const csv = await exportReportsCsv(db, req.query, req.user);
    res.type('text/csv').attachment('reporte-capacitaciones.csv').send(csv);
  });
  return router;
}
