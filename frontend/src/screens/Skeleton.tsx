import { useEffect, useState } from 'react';
import { useEngineState } from '../app/EngineProvider';
import type { EngineInfo } from '../engine/orderEngine';
import { useT } from '../i18n';
import { Screen } from './Screen';

/**
 * v0.2.0 walking skeleton: proves React, the engine worker, the Rust core in
 * WebAssembly and IndexedDB work together. The stall list and the sample
 * centre arrive with the v0.3.0 browse screens.
 */
export default function Skeleton() {
  const state = useEngineState();
  const t = useT();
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
    <Screen title={t('engineCheck.title')} requirements={['NFR08', 'NFR09']}>
      <section aria-labelledby="engine-heading">
        <h2 id="engine-heading">{t('engineCheck.heading')}</h2>
        <p role="status" data-testid="engine-status">
          {starting && t('engineCheck.starting')}
          {info && t('engineCheck.ready')}
        </p>
        {state.status === 'failed' && <p role="alert">{t('engineCheck.failed', { message: state.error.message })}</p>}
        {error && <p role="alert">{error}</p>}
        {info && (
          <dl>
            <dt>{t('engineCheck.runsIn')}</dt>
            <dd>{info.host === 'worker' ? t('engineCheck.worker') : t('engineCheck.mainThread')}</dd>
            <dt>{t('engineCheck.rules')}</dt>
            <dd>{info.core.kind === 'wasm' ? t('engineCheck.wasm') : t('engineCheck.double')}</dd>
            <dt>{t('engineCheck.version')}</dt>
            <dd>{info.core.version ?? t('engineCheck.notBuilt')}</dd>
            <dt>{t('engineCheck.price')}</dt>
            <dd data-testid="core-price">{info.core.sample_price ?? t('engineCheck.notInBuild')}</dd>
            <dt>{t('engineCheck.storage')}</dt>
            <dd>{t('engineCheck.storageValue', { version: info.storage.schema_version })}</dd>
          </dl>
        )}
      </section>
    </Screen>
  );
}
