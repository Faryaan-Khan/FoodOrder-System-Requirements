/// <reference lib="webworker" />
import { createEngine, type HostEngine } from './engine';
import { createPublisher } from './eventBus';
import { coreVersion, loadCore } from './loadCore';
import { exposeRpc, type AsyncApi, type Port } from './rpc';

/**
 * Worker entry: one engine per tab. Calls that arrive while the engine is
 * still loading the core and opening storage wait for it instead of being
 * dropped. Token changes go back to the main thread, which stores them.
 */
declare const self: DedicatedWorkerGlobalScope;

export type WorkerNotice = { kind: 'token'; token: string | null; remember: boolean };

const TICK_MS = 1000;

const ready: Promise<HostEngine> = (async () => {
  const core = await loadCore();
  const publisher = createPublisher();
  const engine = await createEngine({
    core,
    indexedDB: await storageFactory(),
    publish: publisher.publish,
    onToken: (token, remember) => self.postMessage({ kind: 'token', token, remember } satisfies WorkerNotice),
    info: { host: 'worker', core: { kind: 'wasm', version: coreVersion() } },
  });
  // Simulated delivery provider: every open tab applies due steps (engine-api.md).
  setInterval(() => void engine.tickDelivery().catch(() => {}), TICK_MS);
  return engine;
})();

/**
 * The browser's IndexedDB. A build with VITE_STORAGE_FALLBACK=memory (the
 * single-file preview) keeps data in memory for the tab when the page's frame
 * blocks IndexedDB; every other build leaves this branch out.
 */
async function storageFactory(): Promise<IDBFactory | undefined> {
  if (import.meta.env.VITE_STORAGE_FALLBACK !== 'memory') return undefined;
  try {
    if (typeof indexedDB !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const probe = indexedDB.open('fos-probe');
        probe.onsuccess = () => {
          probe.result.close();
          resolve();
        };
        probe.onerror = () => reject(probe.error);
      });
      return indexedDB;
    }
  } catch {
    /* blocked: fall through to memory */
  }
  const { IDBFactory: MemoryFactory } = await import('fake-indexeddb');
  return new MemoryFactory();
}

const lazy = new Proxy({} as AsyncApi, {
  get:
    (_target, method: string) =>
    async (...args: unknown[]) => {
      const engine = (await ready) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      const fn = Object.hasOwn(engine, method) ? engine[method] : undefined;
      if (typeof fn !== 'function') throw Object.assign(new Error(`Unknown method ${method}`), { code: 'internal' });
      return fn(...args);
    },
});

// exposeRpc checks Object.hasOwn on the served object; the proxy answers for every name.
exposeRpc(
  new Proxy(lazy, { has: () => true, getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }) }),
  self as unknown as Port,
);
