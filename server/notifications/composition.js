import { randomUUID } from 'node:crypto';
import { now, transaction } from '../db.js';
import { createObserver } from '../events/observer.js';
import { createEventRepository } from '../repositories/event-repository.js';
import { createNotificationRepository } from '../repositories/notification-repository.js';
import { createTrainingEvents } from '../services/training-events.js';
import { createNotificationService } from '../services/notification-service.js';
import { createTrainingNotificationObserver } from './training-notification.js';
import { createReminderService } from '../services/reminder-service.js';

export function createNotificationModule(db, { observers = [], clock = now, reportFailure = id => console.error(`Evento ${id}: avisos pendientes de reintento.`) } = {}) {
  const observer = createObserver();
  const notifications = createNotificationRepository(db);
  for (const type of ['training.scheduled', 'training.updated', 'training.reminder']) {
    observer.subscribe(type, createTrainingNotificationObserver(notifications, db, clock));
    for (const listener of observers) observer.subscribe(type, listener);
  }
  const events = createTrainingEvents({ repository: createEventRepository(db), observer, runInTransaction: operation => transaction(db, operation), clock, newId: randomUUID, reportFailure });
  return { events, service: createNotificationService({ notifications, clock }), reminders: createReminderService(db, events, clock) };
}
