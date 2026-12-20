/**
 * Time source for the engine. Everything time-based (order timestamps,
 * simulated kitchen and delivery steps) goes through a Clock so tests can
 * control time and the demo can run faster than real life.
 */
export interface Clock {
  /** Milliseconds since the epoch, in the clock's own timeline. */
  now(): number;
  /** Runs `fn` after `ms` of clock time. Returns a cancel function. */
  after(ms: number, fn: () => void): () => void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

/**
 * Demo clock: clock time runs `speed` times faster than wall time, starting
 * from the wall time at creation. Speed 30 turns a 15-minute cook into 30 s.
 */
export function scaledClock(speed: number, base: Clock = systemClock): Clock {
  if (!(speed > 0)) throw new RangeError('speed must be positive');
  const startWall = base.now();
  return {
    now: () => startWall + (base.now() - startWall) * speed,
    after: (ms, fn) => base.after(ms / speed, fn),
  };
}

/** Test clock: time moves only when `advance` is called. */
export function manualClock(start = 0): Clock & { advance(ms: number): void; pending(): number } {
  let current = start;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 1;
  return {
    now: () => current,
    after(ms, fn) {
      const id = nextId++;
      timers.push({ at: current + ms, fn, id });
      return () => {
        timers = timers.filter((t) => t.id !== id);
      };
    },
    advance(ms) {
      const target = current + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers = timers.filter((t) => t.id !== due.id);
        current = due.at;
        due.fn();
      }
      current = target;
    },
    pending: () => timers.length,
  };
}
