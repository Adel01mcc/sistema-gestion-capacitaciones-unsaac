export function createTrainingNotificationObserver(notifications, db, clock) {
  return async event => {
    // Serializa entrega con reprogramación/cancelación y descarta eventos obsoletos.
    const current = await db.prepare('SELECT * FROM trainings WHERE id=? FOR UPDATE').get(event.training_id);
    if (!current) return;
    if (['start_date','end_date','start_time','end_time','title','code','status'].some(key => current[key] !== event.payload[key])) return;
    if (event.type !== 'training.updated' && (current.status !== 'programada' || current.start_date !== event.payload.start_date || current.start_time !== event.payload.start_time)) return;
    if (event.type === 'training.reminder' && new Date(`${current.start_date}T${current.start_time}:00-05:00`).getTime() <= new Date(clock()).getTime()) return;
    const title = event.type === 'training.reminder' ? 'Recordatorio de capacitación' : event.type === 'training.scheduled' ? 'Capacitación programada' : 'Capacitación modificada';
    const value = event.payload;
    const message = `${value.code} · ${value.title}. Inicio: ${value.start_date}, ${value.start_time}. Fin: ${value.end_date}, ${value.end_time}. Estado: ${value.status}.`;
    for (const user of await notifications.recipients(event.training_id, value.recipient_id)) await notifications.insert(event, user.id, title, message);
  };
}
