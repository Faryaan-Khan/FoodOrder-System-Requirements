import type { CentreStatus } from '../engine/contract';
import { useEngineData } from './useEngineData';

/**
 * Whether this browser has a centre yet (FR21). Until an administrator exists,
 * the app opens on the set-up screen. Reloads when the sample centre is
 * removed, in this tab or another. Pass the location key to ask again on
 * every visit, as the set-up screen does.
 */
export function useCentreStatus(visit = '') {
  return useEngineData<CentreStatus>(
    `centre-status${visit && `:${visit}`}`,
    (engine) => engine.getCentreStatus(),
    (event) => event.type === 'centre.reset' || event.type === 'stall.changed',
  );
}
