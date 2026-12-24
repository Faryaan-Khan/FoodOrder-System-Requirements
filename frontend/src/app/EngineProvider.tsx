import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { startEngine, type EngineClient } from '../engine/host';
import { forgetEngineData } from '../hooks/useEngineData';

type EngineState =
  | { status: 'starting' }
  | {
      status: 'ready';
      engine: EngineClient;
      /** Counts centre.reset events, so screens reload (FR21). */ resets: number;
    }
  | { status: 'failed'; error: Error };

const EngineContext = createContext<EngineState>({ status: 'starting' });

type Props = {
  children: ReactNode;
  /** Tests pass a ready engine; the app starts its own worker. */
  engine?: EngineClient;
  start?: () => Promise<EngineClient>;
};

/** Starts the engine worker for this tab and shares it with every screen. */
export function EngineProvider({ children, engine, start = startEngine }: Props) {
  const [state, setState] = useState<EngineState>(
    engine ? { status: 'ready', engine, resets: 0 } : { status: 'starting' },
  );
  const ready = state.status === 'ready' ? state.engine : null;

  useEffect(() => {
    if (!ready) return;
    return ready.subscribe((event) => {
      if (event.type !== 'centre.reset') return;
      forgetEngineData(ready);
      setState((current) => (current.status === 'ready' ? { ...current, resets: current.resets + 1 } : current));
    });
  }, [ready]);

  useEffect(() => {
    if (engine) return;
    let live = true;
    let started: EngineClient | undefined;
    start().then(
      (client) => {
        started = client;
        if (live) setState({ status: 'ready', engine: client, resets: 0 });
        else client.dispose();
      },
      (error: unknown) =>
        live && setState({ status: 'failed', error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      live = false;
      started?.dispose();
    };
  }, [engine, start]);

  return <EngineContext.Provider value={state}>{children}</EngineContext.Provider>;
}

export function useEngineState(): EngineState {
  return useContext(EngineContext);
}

/** For screens that render only once the engine is up. */
export function useEngine(): EngineClient {
  const state = useEngineState();
  if (state.status !== 'ready') throw new Error('Engine is not ready yet');
  return state.engine;
}
