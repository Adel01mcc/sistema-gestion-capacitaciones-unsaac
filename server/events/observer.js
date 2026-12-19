// Observer asíncrono: cada suscriptor termina antes del siguiente y del commit.
export function createObserver() {
  const listeners = new Map();
  return {
    subscribe(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      return () => listeners.get(type)?.delete(listener);
    },
    async publish(event) {
      for (const listener of [...(listeners.get(event.type) || [])]) {
        await listener(event);
      }
    },
  };
}
