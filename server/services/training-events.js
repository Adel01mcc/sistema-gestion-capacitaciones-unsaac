export function createTrainingEvents({ repository, observer, runInTransaction, clock, newId, reportFailure }) {
  async function dispatch(id) {
    try {
      return await runInTransaction(async () => {
        const event = await repository.find(id);
        if (!event) return false;
        await observer.publish(Object.freeze({ ...event, payload: Object.freeze(event.payload) }));
        await repository.processed(id, clock());
        return true;
      });
    } catch {
      // El evento ya está confirmado. No se responde 500 por una capacitación guardada.
      // Si también falla PostgreSQL, el evento sigue pendiente para otra ejecución.
      try { await repository.failed(id); } catch { /* El registro pendiente se conserva. */ }
      try { await reportFailure(id); } catch { /* Un fallo del registro no cambia el commit. */ }
      return false;
    }
  }
  return {
    async record(type, training, { recipientId, dedupeKey } = {}) {
      const event = { id: newId(), type, training_id: training.id, occurred_at: clock(), payload: {
        title: training.title, code: training.code, start_date: training.start_date,
        end_date: training.end_date, start_time: training.start_time, end_time: training.end_time, status: training.status,
        ...(recipientId ? { recipient_id: recipientId } : {}),
      } };
      event.dedupe_key = dedupeKey ?? null;
      return await repository.insert(event); // Dentro de la transacción de la capacitación.
    },
    dispatch,
    async retryPending() {
      let processed = 0;
      for (const event of await repository.pending()) if (await dispatch(event.id)) processed += 1;
      return { processed, pending: await repository.countPending() };
    },
  };
}
