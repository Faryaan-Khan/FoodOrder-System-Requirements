/// <reference lib="webworker" />
import { createEngine, type EngineCore } from './engine';
import { exposeRpc, type AsyncApi, type Port } from './rpc';

/**
 * Worker entry. Calls that arrive while the engine is still opening storage
 * wait for it instead of being dropped.
 */
const ready = createEngine();

const lazy = new Proxy({} as AsyncApi, {
  get:
    (_target, method: string) =>
    async (...args: unknown[]) => {
      const engine = (await ready) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      const fn = engine[method];
      if (typeof fn !== 'function')
        throw Object.assign(new Error(`Unknown method ${method}`), { code: 'unknown_method' });
      return fn.apply(engine, args);
    },
  has: () => true,
  getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
});

exposeRpc(lazy, self as unknown as Port);

export type { EngineCore };
