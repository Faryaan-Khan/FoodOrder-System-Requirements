import type { EngineCore } from './engine';
import { createRpcClient, exposeRpc, type AsyncApi } from './rpc';

export type EngineClient = EngineCore & { dispose(): void };

/**
 * Starts the engine for this tab: in a dedicated Web Worker where the browser
 * has one, otherwise on the main thread over a MessageChannel (tests, very
 * old browsers). Either way the app talks to it through the same RPC client.
 */
export async function startEngine(): Promise<EngineClient> {
  if (typeof Worker === 'function') {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'engine' });
    const client = createRpcClient<EngineCore>(worker);
    return {
      ...bind(client),
      dispose() {
        client.dispose();
        worker.terminate();
      },
    };
  }
  return startInThread();
}

export async function startInThread(
  deps?: Parameters<typeof import('./engine').createEngine>[0],
): Promise<EngineClient> {
  const { createEngine } = await import('./engine');
  const engine = await createEngine(deps);
  const channel = new MessageChannel();
  const stop = exposeRpc(engine as unknown as AsyncApi, channel.port1);
  const client = createRpcClient<EngineCore>(channel.port2);
  return {
    ...bind(client),
    dispose() {
      client.dispose();
      stop();
      channel.port1.close();
      channel.port2.close();
    },
  };
}

/** Copies the proxy's methods onto a plain object so spreading works. */
function bind(client: EngineCore & { dispose(): void }): EngineCore & { dispose(): void } {
  return { health: () => client.health(), dispose: () => client.dispose() };
}
