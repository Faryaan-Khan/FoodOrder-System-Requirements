/**
 * The engine contract lives in docs/design/api/engine-api.ts and is the single
 * source of truth for the shapes shared by the views, the engine host and the
 * Rust core. Import contract types from here.
 */
export type * from '../../../docs/design/api/engine-api';
export { FINAL_STATUSES } from '../../../docs/design/api/engine-api';

import type { EngineEvent as ContractEngineEvent } from '../../../docs/design/api/engine-api';

/**
 * Every event the host publishes. `centre.reset` (FR21) is in the contract
 * update that adds first run; it is listed here until that update merges.
 */
export type EngineEvent = ContractEngineEvent | { type: 'centre.reset' };
