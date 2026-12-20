import { useEffect, useState } from 'react';
import { useEngineState } from '../app/EngineProvider';
import type { StallSummary } from '../engine/contract';
import type { EngineInfo } from '../engine/orderEngine';
import { Screen } from './Screen';

/** Core functions the stall list needs; the v0.2.0 core does not have them yet. */
const STALL_LIST_NEEDS = ['stall_summary', 'rank_stalls'];

/**
 * v0.2.0 walking skeleton: proves React, the engine worker, the Rust core in
 * WebAssembly and IndexedDB work together. Feature screens replace it from
 * v0.3.0.
 */
export default function Skeleton() {
  const state = useEngineState();
  const engine = state.status === 'ready' ? state.engine : null;
  const resets = state.status === 'ready' ? state.resets : 0;
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const [stalls, setStalls] = useState<StallSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canListStalls = info ? STALL_LIST_NEEDS.every((name) => info.core.functions.includes(name)) : false;

  useEffect(() => {
    if (!engine) return;
    let live = true;
    engine
      .getEngineInfo()
      .then(async (i) => {
        if (!live) return;
        setInfo(i);
        if (!STALL_LIST_NEEDS.every((name) => i.core.functions.includes(name))) return;
        const s = await engine.listStalls();
        if (live) setStalls(s);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [engine, resets]);

  const loadSample = async () => {
    if (!engine) return;
    setLoading(true);
    setError(null);
    try {
      await engine.loadSampleCentre();
      setStalls(await engine.listStalls());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen title="Food Order: engine check" requirements={['NFR08', 'NFR09']}>
      <section aria-labelledby="engine-heading">
        <h2 id="engine-heading">Engine</h2>
        {state.status === 'starting' && <p role="status">Starting the engine…</p>}
        {state.status === 'failed' && <p role="alert">The engine could not start: {state.error.message}</p>}
        {info && (
          <dl>
            <dt>Runs in</dt>
            <dd>{info.host === 'worker' ? 'A Web Worker in this tab' : 'The main thread'}</dd>
            <dt>Order rules</dt>
            <dd>
              {info.core.kind === 'wasm' ? 'Rust core compiled to WebAssembly, loaded' : 'Test double'}
              {info.core.version && `, version ${info.core.version}`}
            </dd>
            <dt>Core functions in this build</dt>
            <dd>{info.core.functions.length}</dd>
            {info.core.sample_price && (
              <>
                <dt>Price formatted by the core</dt>
                <dd>{info.core.sample_price}</dd>
              </>
            )}
            <dt>Storage</dt>
            <dd>IndexedDB in this browser, schema version {info.storage.schema_version}</dd>
          </dl>
        )}
      </section>
      <section aria-labelledby="centre-heading">
        <h2 id="centre-heading">Stalls in this browser</h2>
        {error && <p role="alert">{error}</p>}
        {info && !canListStalls && <p>Stalls, menus and orders arrive with the v0.3.0 core.</p>}
        {stalls && stalls.length === 0 && (
          <>
            <p>No stalls yet. The sample centre has six.</p>
            <button type="button" onClick={loadSample} disabled={loading || !engine}>
              {loading ? 'Loading the sample centre…' : 'Load sample centre'}
            </button>
          </>
        )}
        {stalls && stalls.length > 0 && (
          <ul aria-label="Stalls">
            {stalls.map((stall) => (
              <li key={stall.id}>{stall.name}</li>
            ))}
          </ul>
        )}
      </section>
    </Screen>
  );
}
