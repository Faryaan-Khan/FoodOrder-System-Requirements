import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Redirect } from '../../components/Redirect';
import { useIsPresent } from 'motion/react';
import { paths } from '../../app/paths';
import { useSession } from '../../app/SessionProvider';
import type { Session } from '../../engine/contract';
import { useT } from '../../i18n';
import { Screen } from '../../screens/Screen';

/**
 * Renders its children for a signed-in tab. Signed out, it sends the person to
 * sign in and brings them back here afterwards.
 */
export function SignedIn({ title, children }: { title: string; children: (session: Session) => ReactNode }) {
  const { status, session, isLeaving } = useSession();
  const t = useT();
  const location = useLocation();
  // A page that is fading out after signing out must not send anyone anywhere.
  const present = useIsPresent();
  if (status === 'checking' || (!session && (!present || isLeaving))) {
    return (
      <Screen narrow title={title}>
        <p role="status" className="visually-hidden">
          {t('auth.checking')}
        </p>
      </Screen>
    );
  }
  if (!session) return <Redirect to={paths.signIn} replace state={{ from: location.pathname }} />;
  return children(session);
}
