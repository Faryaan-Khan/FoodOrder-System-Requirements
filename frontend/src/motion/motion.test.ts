import { describe, expect, it } from 'vitest';
import { duration, ease, staggerDelay } from './tokens';
import { prefersReducedMotion, setMotionSetting } from './useMotionPreference';

describe('motion tokens', () => {
  it('caps list stagger at eight items', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBeCloseTo(0.09);
    expect(staggerDelay(40)).toBe(staggerDelay(8));
  });

  it('has no easing that overshoots (no bounce)', () => {
    for (const [, , y1, , y2] of Object.entries(ease).map(([k, v]) => [k, ...v] as const)) {
      expect(y1).toBeLessThanOrEqual(1);
      expect(y2).toBeLessThanOrEqual(1);
    }
  });

  it('keeps taps faster than page changes', () => {
    expect(duration.tap).toBeLessThan(duration.quick);
    expect(duration.quick).toBeLessThan(duration.route);
  });
});

describe('motion preference', () => {
  it('follows the in-app setting over the device', () => {
    setMotionSetting('reduced');
    expect(prefersReducedMotion()).toBe(true);
    setMotionSetting('full');
    expect(prefersReducedMotion()).toBe(false);
    setMotionSetting('system');
    expect(prefersReducedMotion()).toBe(false); // test device does not ask for less
  });
});
