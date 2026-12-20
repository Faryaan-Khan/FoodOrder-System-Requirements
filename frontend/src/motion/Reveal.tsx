import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { duration, ease } from './tokens';
import { useCalmMotion } from './useMotionPreference';

type Props = {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Reveal in discrete steps instead of a smooth wipe (0 = smooth). */
  steps?: number;
  from?: 'top' | 'bottom';
};

const stepped = (n: number) => (t: number) => Math.round(t * n) / n;

/**
 * Wipes content into view with a clip-path, which stays on the compositor.
 * Under reduced motion it becomes a short cross-fade.
 */
export function Reveal({ children, className, delay = 0, steps = 0, from = 'top' }: Props) {
  const calm = useCalmMotion();
  const hidden = from === 'top' ? 'inset(0 0 100% 0)' : 'inset(100% 0 0 0)';

  return (
    <motion.div
      className={className}
      initial={calm ? { opacity: 0 } : { clipPath: hidden }}
      animate={calm ? { opacity: 1 } : { clipPath: 'inset(0 0 0% 0)' }}
      transition={
        calm
          ? { duration: duration.tap, delay }
          : { duration: duration.base, ease: steps > 0 ? stepped(steps) : ease.out, delay }
      }
    >
      {children}
    </motion.div>
  );
}
