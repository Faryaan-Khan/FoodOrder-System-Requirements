import { systemClock, type Clock } from './clock';
import { openDatabase, transact, type DbSchema } from './storage';

/**
 * Engine running inside the worker. It owns storage and the event bus; order
 * decisions come from the Rust core (fos-engine, WebAssembly) once the engine
 * contract in docs/design/api/engine-api.ts lands. Until then it exposes the
 * plumbing calls the app shell needs.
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
        { name: 'by_email', keyPath: 'email', unique: true },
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
        { name: 'by_stall_status', keyPath: ['stall_id', 'status'] },
      ],
    },
    { name: 'idempotency', keyPath: 'key' },
    { name: 'counters', keyPath: 'key' },
  ],
};

export type EngineHealth = { ready: true; schemaVersion: number; startedAt: number; now: number };

export interface EngineCore {
  health(): Promise<EngineHealth>;
}

export type EngineDeps = {
  clock?: Clock;
  indexedDB?: IDBFactory;
};

export async function createEngine(deps: EngineDeps = {}): Promise<EngineCore> {
  const clock = deps.clock ?? systemClock;
  const db = await openDatabase(ENGINE_SCHEMA, deps.indexedDB ?? indexedDB);
  const startedAt = clock.now();

  await transact(db, 'meta', 'readwrite', async (tx) => {
    const existing = await tx.get<{ key: string; value: number }>('meta', 'created_at');
    if (!existing) await tx.put('meta', { key: 'created_at', value: startedAt });
  });

  return {
    async health() {
      return { ready: true, schemaVersion: ENGINE_SCHEMA.version, startedAt, now: clock.now() };
    },
  };
}
