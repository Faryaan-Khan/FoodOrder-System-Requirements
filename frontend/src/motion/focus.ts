/**
 * Moves keyboard focus to the new page's heading after an in-app navigation,
 * so screen reader and keyboard users start at the top of the new content.
 * Call it from an effect that runs after the new page has rendered.
 */
export function focusPageHeading(routeKey: string, root: ParentNode = document): boolean {
  const page = Array.from(root.querySelectorAll<HTMLElement>('[data-route-key]')).find(
    (el) => el.dataset.routeKey === routeKey,
  );
  const heading = page?.querySelector<HTMLElement>('h1');
  if (!heading) return false;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  // The page's scroll position is set by scroll restoration; focus must not move it.
  heading.focus({ preventScroll: true });
  return true;
}
