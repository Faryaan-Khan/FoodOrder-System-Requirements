import { systemClock, type Clock } from './clock';
import type { EngineEvent, FosCore } from './contract';
import { createHostEngine, type HostDeps, type HostEngine } from './orderEngine';
import { addSampleArt } from './sampleCentreSeed';
import { openDatabase, transact, type DbSchema } from './storage';

/**
 * IndexedDB layout for the engine host. Bump `version` and add to `stores`
 * when the layout changes; openDatabase only adds what is missing.
 */
export const ENGINE_SCHEMA: DbSchema = {
  name: 'fos',
  version: 1,
  stores: [
    { name: 'meta', keyPath: 'key' },
    {
      name: 'accounts',
      keyPath: 'id',
      indexes: [
        { name: 'by_email', keyPath: 'email_key', unique: true },
        { name: 'by_stall', keyPath: 'stall_id' },
      ],
    },
    { name: 'credentials', keyPath: 'account_id' },
    { name: 'sessions', keyPath: 'token', indexes: [{ name: 'by_account', keyPath: 'account_id' }] },
    { name: 'addresses', keyPath: 'id', indexes: [{ name: 'by_account', keyPath: 'account_id' }] },
    { name: 'stalls', keyPath: 'id' },
    { name: 'menus', keyPath: 'stall_id' },
    { name: 'settings', keyPath: 'key' },
    { name: 'carts', keyPath: 'device' },
    {
      name: 'orders',
      keyPath: 'id',
      indexes: [
        { name: 'by_customer', keyPath: 'customer_id' },
        { name: 'by_status', keyPath: 'status' },
        { name: 'by_stall_status', keyPath: ['stall_id', 'status'] },
      ],
    },
    { name: 'idempotency', keyPath: 'key' },
    { name: 'counters', keyPath: 'key' },
  ],
};

export type EngineDeps = {
  core: FosCore;
  clock?: Clock;
  indexedDB?: IDBFactory;
  publish: (event: EngineEvent) => void;
  onToken?: (token: string | null, remember: boolean) => void;
  iterations?: number;
  online?: () => boolean;
  info?: HostDeps['info'];
};

/** Opens storage and returns the host engine. An empty browser starts at the first-run screen. */
export async function createEngine(deps: EngineDeps): Promise<HostEngine> {
  const clock = deps.clock ?? systemClock;
  const db = await openDatabase(ENGINE_SCHEMA, deps.indexedDB ?? indexedDB);
  await transact(db, ['meta', 'stalls'], 'readwrite', (tx) => addSampleArt(tx, clock.now()));
  return createHostEngine({
    db,
    core: deps.core,
    clock,
    publish: deps.publish,
    onToken: deps.onToken,
    iterations: deps.iterations,
    online: deps.online,
    info: deps.info,
  });
}

export type { HostEngine };
