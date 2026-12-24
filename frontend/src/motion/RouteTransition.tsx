import { Component, createRef, useState, type ReactNode, type Ref } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { duration, ease } from './tokens';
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
   * itself. The old page still fades out on top. 'fade' is for Back and
   * Forward: the page is already where you left it, so it doesn't move.
   */
  enter?: 'slide' | 'fade' | 'shared';
  children: ReactNode;
};

/** The new page waits this long, so the two pages' words are never both readable. */
const HANDOVER_S = 0.06;

/**
 * Page change. The new page mounts at once and takes clicks and keys right
 * away; the old page leaves on top of it, inert, so it can't be clicked while
 * it fades. The old page is nearly gone before the new one shows, and it stays
 * where it was on screen. Only opacity and transform animate (NFR02). Reduced
 * motion gets a short cross-fade.
 */
export function RouteTransition({ routeKey, visit = 0, enter = 'slide', children }: Props) {
  return (
    <HoldLeavingPage visit={`${visit}:${routeKey}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <Page key={`${visit}:${routeKey}`} routeKey={routeKey} enter={enter}>
          {children}
        </Page>
      </AnimatePresence>
    </HoldLeavingPage>
  );
}

/**
 * A new page opens at the top and Back returns to an old scroll position, but
 * the page fading out sits in the same document and would jump along. This
 * moves it by as much as the document scrolled, so it fades where the eye left
 * it. It is a class because only getSnapshotBeforeUpdate can read the scroll
 * position before the new page changes it.
 */
class HoldLeavingPage extends Component<{ visit: string; children: ReactNode }> {
  private box = createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate(before: { visit: string }): number | null {
    return before.visit === this.props.visit ? null : window.scrollY;
  }

  // Runs after the pages inside and the scroll restoration before it have set the scroll position.
  override componentDidUpdate(_before: unknown, _state: unknown, scrolledFrom: number | null) {
    if (scrolledFrom === null) return;
    const moved = window.scrollY - scrolledFrom;
    if (moved === 0) return;
    for (const page of this.box.current?.querySelectorAll<HTMLElement>('[data-route-key][inert]') ?? []) {
      const held = Number(page.dataset.held ?? 0) + moved;
      page.dataset.held = String(held);
      // On the content, not the page itself: Motion pins the page and would take the move back.
      for (const content of page.children) (content as HTMLElement).style.translate = `0 ${held}px`;
    }
  }

  override render() {
    return <div ref={this.box}>{this.props.children}</div>;
  }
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
  const [arrival] = useState(() => (calm && entering !== 'fade' ? 'fade' : entering));
  const present = useIsPresent();
  const enter = calm
    ? { duration: duration.tap, ease: ease.out }
    : { duration: duration.route, ease: ease.out, delay: arrival === 'shared' ? 0 : HANDOVER_S };
  const exit = { duration: calm ? duration.tap : duration.leave, ease: ease.out };

  return (
    <motion.div
      ref={ref}
      data-route-key={routeKey}
      inert={!present}
      // Keeps the screen's margins inside, as they are once the page is pinned to leave: without it, it jumps by them.
      style={{ display: 'flow-root' }}
      initial={arrival === 'shared' ? { opacity: 1, y: 0 } : { opacity: 0, y: arrival === 'slide' ? 12 : 0 }}
      animate={{ opacity: 1, y: 0, transition: enter }}
      exit={{ opacity: 0, transition: exit }}
    >
      {children}
    </motion.div>
  );
}
