import type { StallSummary } from '../engine/contract';

/**
 * Router state a stall row hands to the stall page, so the page can draw its
 * header (name, plate, cuisine, rating, delivery) on the first frame, while the
 * menu is still loading, and the plate can grow from the row into the header
 * in one move.
 */
export type SharedPlateState = { sharedPlate: StallSummary };

/** The stall a row handed over, if `state` holds one for `stallId`. */
export function sharedStall(state: unknown, stallId?: string): StallSummary | null {
  if (!state || typeof state !== 'object' || !('sharedPlate' in state)) return null;
  const stall = (state as SharedPlateState).sharedPlate;
  if (!stall || typeof stall !== 'object' || typeof stall.id !== 'string' || typeof stall.name !== 'string') {
    return null;
  }
  return stallId === undefined || stall.id === stallId ? stall : null;
}
