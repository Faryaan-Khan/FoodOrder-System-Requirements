import { useState, type ReactNode, type Ref } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { duration, ease, exitFactor } from './tokens';
import { useCalmMotion } from './useMotionPreference';

type Props = {
  /** Changes whenever the visible page changes, usually the pathname. */
  routeKey: string;
  /**
   * Counts page changes. Going back to a page that is still fading out starts
   * it afresh instead of bringing the leaving one back with its old state.
   */
  visit?: number;
  /**
   * 'shared' when an element carries over from the old page (the stall plate):
   * the new page then appears in place with no fade or slide of its own, so the
   * shared element stays solid and on its path, and the page fades the rest
   * itself. The old page still fades out on top.
   */
  enter?: 'slide' | 'shared';
  children: ReactNode;
};

/**
 * Page change. The new page mounts at once and takes clicks and keys right
 * away; the old page leaves on top of it, inert, so it can't be clicked while
 * it fades. Only opacity and transform animate (NFR02). Reduced motion gets a
 * short cross-fade.
 */
export function RouteTransition({ routeKey, visit = 0, enter = 'slide', children }: Props) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <Page key={`${visit}:${routeKey}`} routeKey={routeKey} enter={enter}>
        {children}
      </Page>
    </AnimatePresence>
  );
}

/**
 * popLayout takes the leaving page out of the flow (absolute, at its measured
 * size) so only the new page takes layout space (NFR01). It reaches the DOM
 * element through the ref React 19 passes as a prop, so the ref must land on
 * the motion element.
 */
function Page({ routeKey, enter: entering, children, ref }: Props & { ref?: Ref<HTMLDivElement> }) {
  const calm = useCalmMotion();
  // Read once, when the page mounts: only its entrance depends on it.
  const [shared] = useState(() => entering === 'shared' && !calm);
  const present = useIsPresent();
  const enter = { duration: calm ? duration.tap : duration.route, ease: ease.out };
  const exit = { duration: calm ? duration.tap : duration.route * exitFactor, ease: ease.inOut };

  return (
    <motion.div
      ref={ref}
      data-route-key={routeKey}
      inert={!present}
      initial={shared ? { opacity: 1, y: 0 } : calm ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0, transition: enter }}
      exit={calm ? { opacity: 0, transition: exit } : { opacity: 0, y: -8, transition: exit }}
    >
      {children}
    </motion.div>
  );
}
