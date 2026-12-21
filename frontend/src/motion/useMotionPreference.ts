import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const STORAGE_KEY = 'motion-preference';

export type MotionSetting = 'system' | 'reduced' | 'full';

const listeners = new Set<() => void>();

function readSetting(): MotionSetting {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'reduced' || value === 'full' ? value : 'system';
  } catch {
    return 'system';
  }
}

function systemPrefersReduced(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

/** Non-React check, for GSAP timelines and canvas loops. */
export function prefersReducedMotion(): boolean {
  const setting = readSetting();
  return setting === 'reduced' || (setting === 'system' && systemPrefersReduced());
}

/** In-app override (a Settings toggle) on top of the OS preference. */
export function setMotionSetting(setting: MotionSetting): void {
  try {
    if (setting === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, setting);
  } catch {
    /* storage blocked: the OS setting still applies */
  }
  applyMotionAttribute();
  for (const listener of listeners) listener();
}

/** Mirrors the effective preference onto <html data-motion> so CSS can follow it. */
export function applyMotionAttribute(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = prefersReducedMotion() ? 'reduced' : 'full';
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;
  const onChange = () => {
    applyMotionAttribute();
    listener();
  };
  media?.addEventListener('change', onChange);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener('change', onChange);
  };
}

/**
 * True when motion should be calm: the OS asks for reduced motion, or the
 * visitor turned it off in the app. Calm motion swaps movement for short
 * fades; it never removes feedback.
 */
export function useCalmMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

export function useMotionSetting(): MotionSetting {
  return useSyncExternalStore(subscribe, readSetting, () => 'system');
}
