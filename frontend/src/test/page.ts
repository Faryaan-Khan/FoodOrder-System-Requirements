import { within } from '@testing-library/react';

/** The page that is current, not one still leaving after a navigation. */
export function page() {
  return within(document.querySelector<HTMLElement>('[data-route-key]:not([inert])')!);
}
