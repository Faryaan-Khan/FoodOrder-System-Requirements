import type { StallSummary } from '../engine/contract';

/** Where the tapped row's plate was on screen, in viewport pixels. */
export type PlateRect = { x: number; y: number; width: number; height: number };

/**
 * Router state a stall row hands to the stall page, so the page can draw its
 * header (name, plate, cuisine, rating, delivery) on the first frame, while the
 * menu is still loading, and the plate can grow from where it was on screen.
 *
 * The stall is as it was when the row was tapped. It only fills the header
 * until the menu arrives; nothing that decides ordering (open, closed, paused)
 * may rely on it alone.
 */
export type SharedPlateState = { sharedPlate: StallSummary; from?: PlateRect };

/** The stall a row handed over, if `state` holds one for `stallId`. */
export function sharedStall(state: unknown, stallId?: string): StallSummary | null {
  if (!state || typeof state !== 'object' || !('sharedPlate' in state)) return null;
  const stall = (state as SharedPlateState).sharedPlate;
  if (!stall || typeof stall !== 'object' || typeof stall.id !== 'string' || typeof stall.name !== 'string') {
    return null;
  }
  return stallId === undefined || stall.id === stallId ? stall : null;
}

/** The on-screen box the plate left from, if `state` holds a usable one. */
export function plateFrom(state: unknown): PlateRect | null {
  if (!sharedStall(state)) return null;
  const from = (state as SharedPlateState).from;
  if (!from || typeof from !== 'object') return null;
  const { x, y, width, height } = from;
  const ok = [x, y, width, height].every((n) => typeof n === 'number' && Number.isFinite(n));
  return ok && width > 0 && height > 0 ? { x, y, width, height } : null;
}
