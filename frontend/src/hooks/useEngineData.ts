import { useCallback, useEffect, useRef, useState } from 'react';
import type { EngineEvent } from '../engine/contract';
import { useEngineState } from '../app/EngineProvider';
import type { EngineClient } from '../engine/host';
import { isEngineError, type EngineErrorResponse } from '../engine/host';

export type DataState<T> = {
  data: T | undefined;
  error: EngineErrorResponse | undefined;
  loading: boolean;
  reload: () => void;
};

/**
 * The last data each key loaded, per engine. A page you come back to (Back to
 * the stall list, back to a menu) draws at once from it while it loads again,
 * so the page has its full height when the scroll position is restored.
 */
const remembered = new WeakMap<EngineClient, Map<string, unknown>>();

/** Search results get a key per query; only the latest few are worth keeping. */
const REMEMBER_AT_MOST = 20;

/**
 * Drops everything remembered for an engine. Call it when the whole centre
 * changes under the screens: set-up, the sample centre loading, or its removal.
 */
export function forgetEngineData(engine: EngineClient) {
  remembered.delete(engine);
}

/**
 * Loads data from the engine and keeps it fresh: it reloads when `key`
 * changes and whenever an engine event passes `refreshOn`. Stale responses
 * from an earlier key are ignored. Until the first response for a key, it
 * gives the last data that key loaded, if any.
 */
export function useEngineData<T>(
  key: string | null,
  load: (engine: EngineClient) => Promise<T>,
  refreshOn: (event: EngineEvent) => boolean = () => false,
): DataState<T> {
  const state = useEngineState();
  const engine = state.status === 'ready' ? state.engine : null;
  const [result, setResult] = useState<{ key: string | null; data?: T; error?: EngineErrorResponse }>({ key: null });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  const refreshRef = useRef(refreshOn);
  useEffect(() => {
    loadRef.current = load;
    refreshRef.current = refreshOn;
  });

  useEffect(() => {
    if (!engine || key === null) return;
    let live = true;
    const run = () =>
      loadRef.current(engine).then(
        (data) => {
          if (!live) return;
          let byKey = remembered.get(engine);
          if (!byKey) remembered.set(engine, (byKey = new Map()));
          byKey.delete(key); // re-inserted last, so the oldest key is first
          byKey.set(key, data);
          if (byKey.size > REMEMBER_AT_MOST) byKey.delete(byKey.keys().next().value!);
          setResult({ key, data });
        },
        (error: unknown) =>
          live &&
          setResult({
            key,
            error: isEngineError(error) ? error : (error as EngineErrorResponse),
          }),
      );
    void run();
    const unsubscribe = engine.subscribe((event) => {
      if (refreshRef.current(event)) void run();
    });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [engine, key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = result.key === key;
  const last = engine && key !== null ? (remembered.get(engine)?.get(key) as T | undefined) : undefined;
  return {
    data: current ? (result.error ? undefined : (result.data ?? last)) : last,
    error: current ? result.error : undefined,
    loading: key !== null && (!current || (result.data === undefined && result.error === undefined)),
    reload,
  };
}

/** Runs an engine action, tracking its own pending state and error. */
export function useEngineAction() {
  const state = useEngineState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<EngineErrorResponse | undefined>();

  const run = useCallback(
    async <R>(action: (engine: EngineClient) => Promise<R>): Promise<R | undefined> => {
      if (state.status !== 'ready') return undefined;
      setPending(true);
      setError(undefined);
      try {
        return await action(state.engine);
      } catch (e) {
        setError(isEngineError(e) ? e : undefined);
        if (!isEngineError(e)) throw e;
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [state],
  );

  return { run, pending, error, clearError: () => setError(undefined) };
}
