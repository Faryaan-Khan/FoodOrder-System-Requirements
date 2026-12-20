import { describe, expect, it, vi } from 'vitest';
import { manualClock, scaledClock } from './clock';

describe('manual clock', () => {
  it('runs due timers in time order as it advances', () => {
    const clock = manualClock(1000);
    const calls: string[] = [];
    clock.after(300, () => calls.push(`b@${clock.now()}`));
    clock.after(100, () => calls.push(`a@${clock.now()}`));
    clock.advance(200);
    expect(calls).toEqual(['a@1100']);
    clock.advance(200);
    expect(calls).toEqual(['a@1100', 'b@1300']);
    expect(clock.now()).toBe(1400);
  });

  it('cancels timers', () => {
    const clock = manualClock();
    const fn = vi.fn();
    const cancel = clock.after(10, fn);
    cancel();
    clock.advance(20);
    expect(fn).not.toHaveBeenCalled();
    expect(clock.pending()).toBe(0);
  });
});

describe('scaled clock', () => {
  it('runs clock time faster than wall time', () => {
    const wall = manualClock(0);
    const fast = scaledClock(30, wall);
    wall.advance(1000);
    expect(fast.now()).toBe(30_000);
  });

  it('fires timers after the scaled wall delay', () => {
    const wall = manualClock(0);
    const fast = scaledClock(60, wall);
    const fn = vi.fn();
    fast.after(60_000, fn); // one clock minute
    wall.advance(999);
    expect(fn).not.toHaveBeenCalled();
    wall.advance(1);
    expect(fn).toHaveBeenCalledOnce();
  });

  it('refuses a non-positive speed', () => {
    expect(() => scaledClock(0)).toThrow(RangeError);
  });
});
