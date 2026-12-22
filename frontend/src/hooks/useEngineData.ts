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
 * Loads data from the engine and keeps it fresh: it reloads when `key`
 * changes and whenever an engine event passes `refreshOn`. Stale responses
 * from an earlier key are ignored.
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
        (data) => live && setResult({ key, data }),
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
  return {
    data: current ? result.data : undefined,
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
