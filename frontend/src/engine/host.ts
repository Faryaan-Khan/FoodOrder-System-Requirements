import type { EngineError, EngineEvent, OrderEngine } from './contract';
import type { EngineDeps, HostEngine } from './engine';
import type { DiagnosticOperations, FirstRunOperations } from './orderEngine';
import { createSubscriber } from './eventBus';
import { createRpcClient, exposeRpc, RemoteError, type AsyncApi } from './rpc';
import { readToken, writeToken } from './session';
import type { WorkerNotice } from './worker';

/** What the views use: the contract's OrderEngine and the first-run operations, plus cleanup. */
export type EngineClient = Omit<OrderEngine, 'subscribe'> &
  FirstRunOperations &
  DiagnosticOperations & {
    /** Like OrderEngine.subscribe, with `centre.reset` included (see contract.ts). */
    subscribe(listener: (event: EngineEvent) => void): () => void;
    dispose(): void;
  };

/** Errors from the engine reach the views as this: an Error that is also an EngineError. */
export class EngineErrorResponse extends Error implements EngineError {
  readonly code: EngineError['code'];
  readonly field_errors?: EngineError['field_errors'];
  readonly pricing?: EngineError['pricing'];
  readonly current?: EngineError['current'];

  constructor(error: EngineError) {
    super(error.message);
    this.name = 'EngineError';
    this.code = error.code;
    this.field_errors = error.field_errors;
    this.pricing = error.pricing;
    this.current = error.current;
  }
}

export function isEngineError(error: unknown): error is EngineErrorResponse {
  return error instanceof EngineErrorResponse;
}

function toEngineError(error: unknown): EngineErrorResponse {
  if (error instanceof RemoteError) {
    const data = (error.data ?? {}) as Omit<EngineError, 'code' | 'message'>;
    return new EngineErrorResponse({
      code: (error.code as EngineError['code']) ?? 'internal',
      message: error.message,
      ...data,
    });
  }
  return new EngineErrorResponse({ code: 'internal', message: 'Something went wrong. Please try again.' });
}

/**
 * Wraps the RPC proxy: every call maps errors to EngineErrorResponse, and
 * `subscribe` is served on the main thread from the fos-events channel, with
 * the per-order version gate (NFR11).
 */
function makeClient(
  remote: HostEngine & { dispose(): void },
  onDispose: () => void,
  channelName?: string,
): EngineClient {
  const subscriber = createSubscriber(channelName);
  const subscribe: EngineClient['subscribe'] = (listener) =>
    subscriber.subscribe((event: EngineEvent) => listener(event));
  // A removed centre ends every session (FR21): forget this tab's token too.
  subscriber.subscribe((event: EngineEvent) => {
    if (event.type !== 'centre.reset') return;
    writeToken(null, false);
    void remote.attachSession(null).catch(() => {});
  });

  return new Proxy({} as EngineClient, {
    get(_target, prop) {
      if (prop === 'subscribe') return subscribe;
      if (prop === 'dispose')
        return () => {
          subscriber.close();
          remote.dispose();
          onDispose();
        };
      if (typeof prop !== 'string' || prop === 'then' || prop === 'attachSession' || prop === 'tickDelivery') {
        return undefined;
      }
      return async (...args: unknown[]) => {
        try {
          return await (remote as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[prop]!(...args);
        } catch (error) {
          throw toEngineError(error);
        }
      };
    },
  });
}

/**
 * Starts the engine for this tab in a dedicated Web Worker and hands it the
 * tab's session token. Token changes from the worker are stored here, because
 * workers can't use sessionStorage.
 */
export async function startEngine(): Promise<EngineClient> {
  if (typeof Worker !== 'function') throw new Error('This browser does not support Web Workers.');
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'order-engine' });
  const onNotice = (event: MessageEvent) => {
    const notice = event.data as WorkerNotice | undefined;
    if (notice?.kind === 'token') writeToken(notice.token, notice.remember);
  };
  worker.addEventListener('message', onNotice);
  const remote = createRpcClient<HostEngine>(worker);
  await remote.attachSession(readToken());
  return makeClient(remote, () => {
    worker.removeEventListener('message', onNotice);
    worker.terminate();
  });
}

/**
 * Runs the engine on the main thread over a MessageChannel, with the same
 * RPC path as the worker. Used by tests and for debugging.
 */
export async function startInThread(
  deps: Omit<EngineDeps, 'publish' | 'onToken'> & { channelName?: string },
): Promise<EngineClient & { tickDelivery(): Promise<number> }> {
  const { createEngine } = await import('./engine');
  const { createPublisher } = await import('./eventBus');
  const publisher = createPublisher(deps.channelName);
  const engine = await createEngine({ ...deps, publish: publisher.publish, onToken: (t, r) => writeToken(t, r) });
  await engine.attachSession(readToken());
  const channel = new MessageChannel();
  const stop = exposeRpc(engine as unknown as AsyncApi, channel.port1);
  const remote = createRpcClient<HostEngine>(channel.port2);
  const client = makeClient(
    remote,
    () => {
      stop();
      publisher.close();
      channel.port1.close();
      channel.port2.close();
    },
    deps.channelName,
  );
  return new Proxy(client, {
    get: (target, prop, receiver) =>
      prop === 'tickDelivery' ? engine.tickDelivery : Reflect.get(target, prop, receiver),
  }) as EngineClient & { tickDelivery(): Promise<number> };
}
