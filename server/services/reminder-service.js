import { transaction } from '../db.js';

// Canal interno. Ventana de 24 horas, zona horaria de Paz Sur: America/Lima.
export function createReminderService(db, events, clock) {
  return {
    async run() {
      const timestamp = clock();
      const due = await db.prepare(`SELECT id FROM trainings WHERE status='programada'
        AND ((start_date||' '||start_time)::timestamp AT TIME ZONE 'America/Lima')>?::timestamptz
        AND ((start_date||' '||start_time)::timestamp AT TIME ZONE 'America/Lima')<=?::timestamptz + interval '24 hours'
        AND NOT EXISTS(SELECT 1 FROM training_events ev WHERE ev.dedupe_key='reminder:'||trainings.id||':'||trainings.start_date||':'||trainings.start_time)
        ORDER BY start_date,start_time,id LIMIT 100`).all(timestamp, timestamp);
      for (const row of due) {
        await transaction(db, async () => {
          const parent = await db.prepare("SELECT * FROM trainings WHERE id=? AND status='programada' FOR UPDATE").get(row.id);
          if (!parent) return;
          const start = new Date(`${parent.start_date}T${parent.start_time}:00-05:00`).getTime();
          if (start <= new Date(timestamp).getTime() || start > new Date(timestamp).getTime() + 86400000) return;
          await events.record('training.reminder', parent, { dedupeKey: `reminder:${parent.id}:${parent.start_date}:${parent.start_time}` });
        });
      }
      return events.retryPending();
    },
  };
}
