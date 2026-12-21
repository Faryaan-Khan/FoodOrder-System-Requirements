import type { gsap as Gsap } from 'gsap';
import { prefersReducedMotion } from './useMotionPreference';

let loading: Promise<typeof Gsap> | null = null;

/**
 * GSAP is only for timeline-heavy pieces (the landing page), so it loads on
 * first use and stays out of the app bundle. With calm motion on, every
 * timeline finishes at once and lands in its end state.
 */
export function loadGsap(): Promise<typeof Gsap> {
  loading ??= import('gsap').then(({ gsap }) => {
    gsap.defaults({ ease: 'expo.out', duration: 0.6 });
    syncGsapMotion(gsap);
    return gsap;
  });
  return loading;
}

export function syncGsapMotion(gsap: typeof Gsap): void {
  gsap.globalTimeline.timeScale(prefersReducedMotion() ? 1000 : 1);
}

/** The GSAP promise if something already asked for it, without loading it. */
export function gsapIfLoaded(): Promise<typeof Gsap> | null {
  return loading;
}
