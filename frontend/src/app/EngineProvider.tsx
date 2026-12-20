import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { startEngine, type EngineClient } from '../engine/host';

type EngineState =
  { status: 'starting' } | { status: 'ready'; engine: EngineClient } | { status: 'failed'; error: Error };

const EngineContext = createContext<EngineState>({ status: 'starting' });

type Props = {
  children: ReactNode;
  /** Tests pass a ready engine; the app starts its own worker. */
  engine?: EngineClient;
  start?: () => Promise<EngineClient>;
};

/** Starts the engine worker for this tab and shares it with every screen. */
export function EngineProvider({ children, engine, start = startEngine }: Props) {
  const [state, setState] = useState<EngineState>(engine ? { status: 'ready', engine } : { status: 'starting' });

  useEffect(() => {
    if (engine) return;
    let live = true;
    let started: EngineClient | undefined;
    start().then(
      (client) => {
        started = client;
        if (live) setState({ status: 'ready', engine: client });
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
