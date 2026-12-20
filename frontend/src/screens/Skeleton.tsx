import { useEffect, useState } from 'react';
import { useEngineState } from '../app/EngineProvider';
import type { EngineInfo } from '../engine/orderEngine';
import { Screen } from './Screen';

/**
 * v0.2.0 walking skeleton: proves React, the engine worker, the Rust core in
 * WebAssembly and IndexedDB work together. The stall list and the sample
 * centre arrive with the v0.3.0 browse screens.
 */
export default function Skeleton() {
  const state = useEngineState();
  const engine = state.status === 'ready' ? state.engine : null;
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!engine) return;
    let live = true;
    engine.getEngineInfo().then(
      (i) => live && setInfo(i),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [engine]);

  const starting = state.status === 'starting' || (state.status === 'ready' && !info && !error);

  return (
    <Screen title="Food Order: engine check" requirements={['NFR08', 'NFR09']}>
      <section aria-labelledby="engine-heading">
        <h2 id="engine-heading">Engine</h2>
        <p role="status" data-testid="engine-status">
          {starting && 'Starting the engine…'}
          {info && 'Engine ready'}
        </p>
        {state.status === 'failed' && <p role="alert">The engine could not start: {state.error.message}</p>}
        {error && <p role="alert">{error}</p>}
        {info && (
          <dl>
            <dt>Runs in</dt>
            <dd>{info.host === 'worker' ? 'A Web Worker in this tab' : 'The main thread'}</dd>
            <dt>Order rules</dt>
            <dd>{info.core.kind === 'wasm' ? 'Rust core compiled to WebAssembly, loaded' : 'Test double'}</dd>
            <dt>Engine version</dt>
            <dd>{info.core.version ?? 'Not built'}</dd>
            <dt>Price formatted by the Rust core</dt>
            <dd data-testid="core-price">{info.core.sample_price ?? 'Not in this build'}</dd>
            <dt>Storage</dt>
            <dd>IndexedDB in this browser, schema version {info.storage.schema_version}</dd>
          </dl>
        )}
      </section>
    </Screen>
  );
}
