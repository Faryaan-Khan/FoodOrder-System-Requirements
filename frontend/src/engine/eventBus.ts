import type { EngineEvent, Id } from './contract';

/**
 * OrderEventBus (NFR11). The engine host publishes on BroadcastChannel
 * "fos-events" after each commit. BroadcastChannel delivers to every other
 * channel object with the same name on this origin, including other objects
 * in the same tab, so the views' listener in this tab hears the worker too.
 *
 * Order events carry the whole order. Each listener keeps the highest version
 * seen per order and drops anything not newer, so an earlier status can never
 * replace a later one even if messages arrive out of order.
 */
export const EVENTS_CHANNEL = 'fos-events';

export type Publisher = { publish(event: EngineEvent): void; close(): void };

export function createPublisher(channelName = EVENTS_CHANNEL): Publisher {
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(channelName) : null;
  return {
    publish: (event) => channel?.postMessage(event),
    close: () => channel?.close(),
  };
}

/** Returns the order an event is about, if it is an order event. */
export function orderOf(event: EngineEvent): { id: Id; version: number } | null {
  return 'order' in event ? event.order : null;
}

/** Filters a stream of events to those newer than anything seen for the same order. */
export function createVersionGate() {
  const seen = new Map<Id, number>();
  return {
    /** True if the event should be delivered. Records the version when it is. */
    accept(event: EngineEvent): boolean {
      const order = orderOf(event);
      if (!order) return true;
      const last = seen.get(order.id) ?? 0;
      if (order.version <= last) return false;
      seen.set(order.id, order.version);
      return true;
    },
    /** Version gap larger than one means events were missed: the view should re-read. */
    hasGap(event: EngineEvent): boolean {
      const order = orderOf(event);
      if (!order) return false;
      const last = seen.get(order.id);
      return last !== undefined && order.version > last + 1;
    },
    /** Record a version read directly (for example after a re-fetch). */
    note(orderId: Id, version: number) {
      if (version > (seen.get(orderId) ?? 0)) seen.set(orderId, version);
    },
  };
}

export type Listener = (event: EngineEvent, info: { gap: boolean }) => void;

/** Listens on the channel and delivers version-gated events to local listeners. */
export function createSubscriber(channelName = EVENTS_CHANNEL) {
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(channelName) : null;
  const gate = createVersionGate();
  const listeners = new Set<Listener>();

  const deliver = (event: EngineEvent) => {
    if (!isEngineEvent(event)) return;
    const gap = gate.hasGap(event);
    if (!gate.accept(event)) return;
    for (const listener of listeners) {
      try {
        listener(event, { gap });
      } catch (error) {
        // One broken listener must not starve the others.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  };
  const onMessage = (message: MessageEvent) => deliver(message.data as EngineEvent);
  channel?.addEventListener('message', onMessage);

  return {
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** For events produced in this same channel object (tests, in-thread engine). */
    deliver,
    note: gate.note,
    close() {
      channel?.removeEventListener('message', onMessage);
      channel?.close();
      listeners.clear();
    },
  };
}

const EVENT_TYPES = new Set([
  'order.placed',
  'order.status_changed',
  'order.rated',
  'menu.changed',
  'stall.changed',
  'settings.changed',
  'session.ended',
  'centre.reset',
]);

export function isEngineEvent(value: unknown): value is EngineEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as { type?: unknown; order?: { id?: unknown; version?: unknown } };
  if (typeof event.type !== 'string' || !EVENT_TYPES.has(event.type)) return false;
  if (event.type.startsWith('order.')) {
    return typeof event.order?.id === 'string' && typeof event.order?.version === 'number';
  }
  return true;
}
