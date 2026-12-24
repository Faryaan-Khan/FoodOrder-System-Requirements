/**
 * Motion tokens. Every animation reads its timing from here (and the matching
 * CSS custom properties in tokens.css) so the interface moves with one rhythm.
 * Values in seconds, as Motion expects.
 */
export const duration = {
  tap: 0.12,
  quick: 0.22,
  base: 0.42,
  roll: 0.55,
  /** The old page's fade, over before the new one is halfway in. */
  leave: 0.14,
  route: 0.45,
} as const;

/** Cubic-bezier curves as [x1, y1, x2, y2]. No bounce or elastic curves. */
export const ease = {
  snap: [0.2, 0.9, 0.1, 1],
  out: [0.16, 1, 0.3, 1],
  inOut: [0.65, 0, 0.35, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Exits run at about 70% of the entrance time. */
export const exitFactor = 0.7;

export const spring = {
  /** Controls: steppers, toggles. Critically damped, so no overshoot. */
  ui: { type: 'spring', stiffness: 520, damping: 46, mass: 0.8 },
  /** Sheets and drawers. */
  sheet: { type: 'spring', stiffness: 300, damping: 36 },
} as const;

/** List stagger, capped so long lists never wait. */
export const stagger = { step: 0.03, maxItems: 8 } as const;

export function staggerDelay(index: number): number {
  return Math.min(index, stagger.maxItems) * stagger.step;
}
