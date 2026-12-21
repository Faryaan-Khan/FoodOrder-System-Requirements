import { useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { duration, ease } from './tokens';
import { gsapIfLoaded, syncGsapMotion } from './gsap';
import { applyMotionAttribute, useCalmMotion } from './useMotionPreference';

/**
 * Wraps the app so every Motion component follows the effective motion
 * preference and shares the default transition.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const calm = useCalmMotion();

  useEffect(() => {
    applyMotionAttribute();
    // Only re-syncs GSAP if something already loaded it.
    void gsapIfLoaded()?.then(syncGsapMotion);
  }, [calm]);

  return (
    <MotionConfig reducedMotion={calm ? 'always' : 'never'} transition={{ duration: duration.base, ease: ease.out }}>
      {children}
    </MotionConfig>
  );
}
