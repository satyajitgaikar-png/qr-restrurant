export type RealtimeEvent = {
  type: "order_created" | "order_updated" | "payment_updated" | "table_updated";
  restaurantId: string;
  orderId?: string;
  payload?: unknown;
  timestamp: string;
};

type Listener = (event: RealtimeEvent) => void;

const globalBus = globalThis as unknown as {
  __glassplateEventListeners?: Set<Listener>;
};

if (!globalBus.__glassplateEventListeners) {
  globalBus.__glassplateEventListeners = new Set<Listener>();
}

export function subscribeEvents(listener: Listener): () => void {
  const set = globalBus.__glassplateEventListeners!;
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

export function publishEvent(event: Omit<RealtimeEvent, "timestamp">): void {
  const fullEvent: RealtimeEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  for (const listener of globalBus.__glassplateEventListeners!) {
    try {
      listener(fullEvent);
    } catch {
      // ignore disconnected listeners
    }
  }
}
