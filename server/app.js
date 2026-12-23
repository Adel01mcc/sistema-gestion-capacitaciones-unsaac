import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ATTENDANCE_STATUSES, GRADE_MAX, GRADE_MIN, MIN_ATTENDANCE, MODALITIES, PASSING_GRADE, TRAINING_STATUSES } from './constants.js';
import { HttpError, errorMiddleware } from './errors.js';
import { csrfMiddleware, requireAuth, sessionMiddleware } from './security.js';
import { createAuthRouter } from './routes/auth.js';
import { createUserRouter } from './routes/users.js';
import { createTrainingRouter } from './routes/trainings.js';
import { createInstructorRouter } from './routes/instructors.js';
import { createCommercialRouter } from './routes/commercial.js';
import { createSessionRouter } from './routes/sessions.js';
import { createParticipationRouter } from './routes/participation.js';

import { createLearningRouter } from './routes/learning.js';
import { createOrganizationRouter } from './routes/organization.js';
import { createReportsRouter } from './routes/reports.js';
import { createRequirementsRouter } from './routes/requirements.js';

import { createNotificationModule } from './notifications/composition.js';
import { createNotificationRouter } from './routes/notifications.js';

export function createApp({ db, secureCookies = false, trustProxy = false, rateLimitEnabled = true, notificationOptions, staticDirectory = fileURLToPath(new URL('../dist/', import.meta.url)) }) {
  const app = express();
  const notifications = createNotificationModule(db, notificationOptions);
  app.locals.notifications = notifications;
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" });
    next();
  });
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', express.json({ limit: '64kb' }), sessionMiddleware(db), csrfMiddleware);
  const commit = /^[a-f0-9]{40}$/.test(process.env.RENDER_GIT_COMMIT ?? '') ? process.env.RENDER_GIT_COMMIT : undefined;
  app.get('/api/health', async (_req, res) => {
    await db.prepare('SELECT 1').get();
    res.json({ data: { status: 'ok', database: 'postgresql', version: 'sprint3-working-increment', commit } });
  });
  app.use('/api', createAuthRouter(db, { secureCookies, rateLimitEnabled }));
  app.get('/api/config', requireAuth, (_req, res) => res.json({ data: { trainingStatuses: TRAINING_STATUSES, modalities: MODALITIES, attendanceStatuses: ATTENDANCE_STATUSES, gradeMin: GRADE_MIN, gradeMax: GRADE_MAX, passingGrade: PASSING_GRADE, minAttendance: MIN_ATTENDANCE } }));
  app.use('/api',
    createTrainingRouter(db, { events: notifications.events }),
    createUserRouter(db), createInstructorRouter(db), createCommercialRouter(db), createSessionRouter(db),
    createParticipationRouter(db, notifications.events), createLearningRouter(db),
    createOrganizationRouter(db), createReportsRouter(db), createRequirementsRouter(db),
    createNotificationRouter(notifications));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'La ruta solicitada no existe en este incremento.')));
  if (existsSync(staticDirectory)) {
    app.use(express.static(staticDirectory, { index: false }));
    app.use('/assets', (_req, res) => res.sendStatus(404));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: staticDirectory }));
  }
  app.use(errorMiddleware);
  return app;
}
