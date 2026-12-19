import { HttpError, paginated } from '../errors.js';
import { parseNotificationQuery } from '../validation/notification-validation.js';

export function createNotificationService({ notifications, clock }) {
  return {
    async list(userId, query) {
      const { page, pageSize } = parseNotificationQuery(query);
      const { rows, total } = await notifications.list(userId, { page, pageSize });
      return paginated(rows, total, page, pageSize);
    },
    async markRead(id, userId) {
      if (!await notifications.markRead(id, userId, clock())) throw new HttpError(404, 'El aviso no existe o no está disponible para su cuenta.');
      return { message: 'Aviso marcado como leído.' };
    },
  };
}
