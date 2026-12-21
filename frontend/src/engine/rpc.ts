/**
 * Typed request/response over postMessage, used between React (main thread)
 * and the engine worker. Every method of the exposed object must be async and
 * take and return structured-cloneable values.
 */

type AnyAsyncFn = (...args: never[]) => Promise<unknown>;
export type AsyncApi = { [name: string]: AnyAsyncFn };

/** The minimum of MessagePort / Worker / DedicatedWorkerGlobalScope we rely on. */
export interface Port {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  start?: () => void;
}

type Request = { rpc: 'req'; id: number; method: string; args: unknown[] };
type Response =
  { rpc: 'res'; id: number; ok: true; value: unknown } | { rpc: 'res'; id: number; ok: false; error: SerializedError };

export type SerializedError = { name: string; message: string; code?: string; data?: unknown };

/** Errors keep their name, message and an optional machine-readable code across the boundary. */
export class RemoteError extends Error {
  readonly code?: string;
  readonly data?: unknown;
  constructor(error: SerializedError) {
    super(error.message);
    this.name = error.name;
    this.code = error.code;
    this.data = error.data;
  }
}

function serializeError(error: unknown): SerializedError {
  if (error instanceof Error) {
    const extra = error as Error & { code?: unknown; data?: unknown };
    return {
      name: error.name,
      message: error.message,
      code: typeof extra.code === 'string' ? extra.code : undefined,
      data: extra.data,
    };
  }
  return { name: 'Error', message: String(error) };
}

/** Serves `impl` on `port`. Returns a function that stops serving. */
export function exposeRpc(impl: AsyncApi, port: Port): () => void {
  const onMessage = async (event: MessageEvent) => {
    const message = event.data as Request | undefined;
    if (!message || message.rpc !== 'req') return;
    let response: Response;
    try {
      const fn = Object.hasOwn(impl, message.method) ? impl[message.method] : undefined;
      if (typeof fn !== 'function')
        throw Object.assign(new Error(`Unknown method ${message.method}`), { code: 'unknown_method' });
      const value = await (fn as (...a: unknown[]) => Promise<unknown>).apply(impl, message.args);
      response = { rpc: 'res', id: message.id, ok: true, value };
    } catch (error) {
      response = { rpc: 'res', id: message.id, ok: false, error: serializeError(error) };
    }
    port.postMessage(response);
  };
  port.addEventListener('message', onMessage);
  port.start?.();
  return () => port.removeEventListener('message', onMessage);
}

/** Builds a proxy whose methods forward to the other side of `port`. */
export function createRpcClient<T extends object>(
  port: Port,
  options: { timeoutMs?: number } = {},
): T & { dispose(): void } {
  let nextId = 1;
  const pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void; timer?: ReturnType<typeof setTimeout> }
  >();

  const onMessage = (event: MessageEvent) => {
    const message = event.data as Response | undefined;
    if (!message || message.rpc !== 'res') return;
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    if (call.timer) clearTimeout(call.timer);
    if (message.ok) call.resolve(message.value);
    else call.reject(new RemoteError(message.error));
  };
  port.addEventListener('message', onMessage);
  port.start?.();

  const dispose = () => {
    port.removeEventListener('message', onMessage);
    for (const call of pending.values()) {
      if (call.timer) clearTimeout(call.timer);
      call.reject(new Error('RPC client disposed'));
    }
    pending.clear();
  };

  return new Proxy({ dispose } as T & { dispose(): void }, {
    get(_target, prop) {
      if (prop === 'dispose') return dispose;
      // Not a thenable: lets the proxy be returned from async functions safely.
      if (prop === 'then' || typeof prop === 'symbol') return undefined;
      return (...args: unknown[]) =>
        new Promise((resolve, reject) => {
          const id = nextId++;
          const timer =
            options.timeoutMs !== undefined
              ? setTimeout(() => {
                  pending.delete(id);
                  reject(Object.assign(new Error(`RPC ${prop} timed out`), { code: 'timeout' }));
                }, options.timeoutMs)
              : undefined;
          pending.set(id, { resolve, reject, timer });
          port.postMessage({ rpc: 'req', id, method: prop, args } satisfies Request);
        });
    },
    has: (target, prop) => prop in target,
  });
}
