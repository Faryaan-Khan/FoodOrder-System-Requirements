import { useEffect, useState } from 'react';
import { useEngineState } from '../app/EngineProvider';

export type SampleCentreState = 'checking' | 'loading' | 'ready' | 'failed';

/** Engines whose centre is known to have stalls, so coming back to the list doesn't check again. */
const checked = new WeakSet<object>();

/**
 * AS-06: until first-run set-up arrives (FR21, v0.4.0), the first visit loads
 * the sample stalls and menus, so the live site has a catalogue to browse.
 * A browser that already has stalls is left alone. Another tab may load them
 * at the same moment; its refusal just means the stalls are there.
 */
export function useSampleCentre(): SampleCentreState {
  const state = useEngineState();
  const engine = state.status === 'ready' ? state.engine : null;
  const [status, setStatus] = useState<SampleCentreState>(() => (engine && checked.has(engine) ? 'ready' : 'checking'));

  useEffect(() => {
    if (!engine || checked.has(engine)) return;
    let live = true;
    (async () => {
      const centre = await engine.getCentreStatus();
      if (centre.has_stalls || centre.has_admin) return 'ready';
      if (live) setStatus('loading');
      try {
        await engine.loadSampleCentre();
      } catch (error) {
        const again = await engine.getCentreStatus();
        if (!again.has_stalls) throw error;
      }
      return 'ready';
    })().then(
      (next) => {
        checked.add(engine);
        if (live) setStatus(next as SampleCentreState);
      },
      () => live && setStatus('failed'),
    );
    return () => {
      live = false;
    };
  }, [engine]);

  return state.status === 'failed' ? 'failed' : status;
}
