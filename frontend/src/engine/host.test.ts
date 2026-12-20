import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { manualClock } from './clock';
import { startInThread } from './host';

describe('engine host', () => {
  it('starts in-thread and answers over RPC', async () => {
    const clock = manualClock(Date.UTC(2026, 11, 20));
    const engine = await startInThread({ clock, indexedDB: new IDBFactory() });
    const health = await engine.health();
    expect(health).toMatchObject({ ready: true, schemaVersion: 1, now: Date.UTC(2026, 11, 20) });
    engine.dispose();
  });
});
