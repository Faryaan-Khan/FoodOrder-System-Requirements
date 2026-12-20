import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { duration, ease, exitFactor } from './tokens';
import { useCalmMotion } from './useMotionPreference';

type Props = {
  /** Changes whenever the visible page changes, usually the pathname. */
  routeKey: string;
  children: ReactNode;
};

/**
 * Page change: the old page is wiped up, the new one wiped down, both with
 * clip-path so nothing reflows. Reduced motion gets a 120ms cross-fade.
 * The incoming page never blocks input while it animates.
 */
export function RouteTransition({ routeKey, children }: Props) {
  const calm = useCalmMotion();
  const enter = { duration: duration.route, ease: ease.inOut };
  const exit = { duration: duration.route * exitFactor, ease: ease.inOut };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        data-route-key={routeKey}
        initial={calm ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
        animate={
          calm
            ? { opacity: 1, transition: { duration: duration.tap } }
            : { clipPath: 'inset(0 0 0% 0)', transition: enter }
        }
        exit={
          calm
            ? { opacity: 0, transition: { duration: duration.tap } }
            : { clipPath: 'inset(0 0 100% 0)', transition: exit }
        }
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
