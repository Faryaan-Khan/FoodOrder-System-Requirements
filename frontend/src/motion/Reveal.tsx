import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { duration, ease, staggerDelay } from './tokens';
import { useCalmMotion } from './useMotionPreference';

type Props = {
  children: ReactNode;
  className?: string;
  /** Position in a list; the delay grows with it and is capped (see staggerDelay). */
  index?: number;
  from?: 'below' | 'above';
};

/**
 * Brings content into view with opacity and a short slide. Only opacity and
 * transform animate, which every browser composites without repainting
 * (NFR02). Under reduced motion it becomes a short cross-fade.
 */
export function Reveal({ children, className, index = 0, from = 'below' }: Props) {
  const calm = useCalmMotion();
  const offset = from === 'below' ? 12 : -12;

  return (
    <motion.div
      className={className}
      initial={calm ? { opacity: 0 } : { opacity: 0, y: offset }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: calm ? duration.tap : duration.base,
        ease: ease.out,
        delay: calm ? 0 : staggerDelay(index),
      }}
    >
      {children}
    </motion.div>
  );
}
