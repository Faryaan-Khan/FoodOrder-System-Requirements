import { Navigate, type NavigateProps } from 'react-router';
import { useIsPresent } from 'motion/react';

/**
 * `<Navigate>` for a page. A page fading out after a navigation still renders
 * with the new location for a moment; it must not send anyone anywhere then.
 */
export function Redirect(props: NavigateProps) {
  return useIsPresent() ? <Navigate {...props} /> : null;
}
