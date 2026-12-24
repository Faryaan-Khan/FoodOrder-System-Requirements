import { useLayoutEffect, type RefObject } from 'react';

/**
 * Keeps items that are fading out of a list where they were, out of the flow,
 * so the rest can close up at once. For lists inside an AnimatePresence, which
 * marks a leaving item inert. Motion's own popLayout does this with a style
 * tag, and the site's Content Security Policy blocks those, so it had no
 * effect on the live site. The list must be positioned.
 */
export function usePinLeaving(list: RefObject<HTMLElement | null>) {
  // Every render: a leaving item is still in the flow here, before the first paint without it.
  useLayoutEffect(() => {
    const items = [...(list.current?.children ?? [])].filter((item) => item instanceof HTMLElement);
    for (const back of items.filter((item) => item.dataset.pinned && !item.inert)) {
      delete back.dataset.pinned;
      Object.assign(back.style, { position: '', top: '', left: '', width: '' });
    }
    // All read before any is moved, because moving one shifts the next.
    const leaving = items
      .filter((item) => item.inert && !item.dataset.pinned)
      .map((item) => ({ item, top: item.offsetTop, left: item.offsetLeft, width: item.offsetWidth }));
    for (const { item, top, left, width } of leaving) {
      item.dataset.pinned = 'true';
      Object.assign(item.style, { position: 'absolute', top: `${top}px`, left: `${left}px`, width: `${width}px` });
    }
  });
}
