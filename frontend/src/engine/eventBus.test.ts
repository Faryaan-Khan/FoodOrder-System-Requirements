import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EngineEvent, Order } from './contract';
import { createPublisher, createSubscriber, createVersionGate, isEngineEvent } from './eventBus';

const order = (id: string, version: number, status: Order['status'] = 'placed') =>
  ({ id, version, status }) as unknown as Order;

const placed = (id: string, version: number): EngineEvent => ({ type: 'order.placed', order: order(id, version) });
const moved = (id: string, version: number, to: Order['status']): EngineEvent => ({
  type: 'order.status_changed',
  order: order(id, version, to),
  from: 'placed',
  to,
});

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

describe('UT-CORE-14 version gate', () => {
  it('drops events that are not newer for the same order', () => {
    const gate = createVersionGate();
    expect(gate.accept(moved('a', 2, 'accepted'))).toBe(true);
    expect(gate.accept(placed('a', 1))).toBe(false);
    expect(gate.accept(moved('a', 2, 'accepted'))).toBe(false);
    expect(gate.accept(moved('a', 3, 'preparing'))).toBe(true);
  });

  it('tracks each order on its own', () => {
    const gate = createVersionGate();
    expect(gate.accept(moved('a', 5, 'ready'))).toBe(true);
    expect(gate.accept(placed('b', 1))).toBe(true);
  });

  it('always passes events that are not about an order', () => {
    const gate = createVersionGate();
    const event: EngineEvent = { type: 'menu.changed', stall_id: 's1', updated_at: '2026-12-20T00:00:00Z' };
    expect(gate.accept(event)).toBe(true);
    expect(gate.accept(event)).toBe(true);
  });

  it('reports a gap when versions were skipped', () => {
    const gate = createVersionGate();
    gate.accept(placed('a', 1));
    expect(gate.hasGap(moved('a', 2, 'accepted'))).toBe(false);
    expect(gate.hasGap(moved('a', 4, 'ready'))).toBe(true);
  });
});

describe('UT-CORE-14 event bus across channel objects', () => {
  it('delivers a published event to a subscriber on another channel object', async () => {
    const name = `test-${Math.random()}`;
    const publisher = createPublisher(name);
    const subscriber = createSubscriber(name);
    closers.push(publisher.close, subscriber.close);

    const received = new Promise<EngineEvent>((resolve) => subscriber.subscribe((event) => resolve(event)));
    publisher.publish(placed('a', 1));
    await expect(received).resolves.toMatchObject({ type: 'order.placed', order: { id: 'a' } });
  });

  it('never shows an earlier status after a later one, even out of order', () => {
    const subscriber = createSubscriber(`test-${Math.random()}`);
    closers.push(subscriber.close);
    const seen: string[] = [];
    subscriber.subscribe((event) => seen.push('order' in event ? event.order.status : event.type));
    subscriber.deliver(moved('a', 3, 'preparing'));
    subscriber.deliver(moved('a', 2, 'accepted'));
    subscriber.deliver(moved('a', 4, 'ready'));
    expect(seen).toEqual(['preparing', 'ready']);
  });

  it('ignores messages that are not engine events', () => {
    const subscriber = createSubscriber(`test-${Math.random()}`);
    closers.push(subscriber.close);
    const listener = vi.fn();
    subscriber.subscribe(listener);
    subscriber.deliver({ type: 'order.placed' } as unknown as EngineEvent);
    subscriber.deliver({ hello: 'world' } as unknown as EngineEvent);
    expect(listener).not.toHaveBeenCalled();
    expect(isEngineEvent(placed('a', 1))).toBe(true);
    expect(isEngineEvent({ type: 'centre.reset' })).toBe(true);
  });

  it('keeps delivering when one listener throws', () => {
    const subscriber = createSubscriber(`test-${Math.random()}`);
    closers.push(subscriber.close);
    const queued = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation(() => {});
    const good = vi.fn();
    subscriber.subscribe(() => {
      throw new Error('broken view');
    });
    subscriber.subscribe(good);
    subscriber.deliver(placed('a', 1));
    expect(good).toHaveBeenCalledOnce();
    expect(queued).toHaveBeenCalledOnce();
  });
});
