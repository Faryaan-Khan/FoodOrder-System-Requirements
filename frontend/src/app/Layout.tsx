import { useEffect, useRef, useState } from 'react';
import { NavLink, ScrollRestoration, useLocation, useNavigationType, useOutlet } from 'react-router';
import { focusPageHeading, RouteTransition } from '../motion';
import { useEngineState } from './EngineProvider';
import { SessionProvider, useSession } from './SessionProvider';
import { CartLink } from '../features/cart/CartLink';
import { CartProvider } from '../features/cart/CartProvider';
import { sharedStall } from '../lib/sharedPlate';
import { LanguageSwitch, useT, type MessageKey } from '../i18n';
import { paths } from './paths';
import { preloadScreens } from './screens';
import styles from './Layout.module.css';

const nav: { to: string; label: MessageKey; end?: boolean }[] = [
  { to: paths.home, label: 'nav.stalls', end: true },
  { to: paths.settings, label: 'nav.settings' },
];

/** Account when signed in, Sign in when not; nothing until the tab knows which. */
function AccountLink() {
  const { status, session } = useSession();
  const t = useT();
  if (status === 'checking') return null;
  const to = session ? paths.account : paths.signIn;
  return (
    <li>
      <NavLink to={to} className={({ isActive }) => (isActive ? styles.active : undefined)}>
        {session ? t('nav.account') : t('nav.signIn')}
      </NavLink>
    </li>
  );
}

/** Customer shell: skip link, header, one main landmark, route transitions. Knows who is signed in. */
export function Layout() {
  return (
    <SessionProvider>
      <CartProvider>
        <Shell />
      </CartProvider>
    </SessionProvider>
  );
}

function Shell() {
  const location = useLocation();
  const navigation = useNavigationType();
  // The element for this location, captured now: a leaving page keeps showing
  // its own screen while it fades, instead of re-rendering the new route.
  const outlet = useOutlet();
  const engine = useEngineState();
  const t = useT();
  const night = location.pathname.startsWith(paths.kitchen) || location.pathname.startsWith(paths.admin);
  const firstLoad = useRef(true);
  // Each change of page is a new visit, even back to a page still fading out.
  const [visit, setVisit] = useState({ path: location.pathname, n: 0 });
  if (visit.path !== location.pathname) setVisit({ path: location.pathname, n: visit.n + 1 });

  // The first tap on a link should move at once, not wait for that screen to download.
  useEffect(() => preloadScreens(), []);

  // After an in-app navigation, focus the new page's heading. The first load
  // is left alone: the browser already starts at the top of the page.
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    focusPageHeading(location.pathname);
  }, [location.pathname]);

  return (
    <div className={styles.shell} data-surface={night ? 'night' : 'paper'}>
      <a className={styles.skip} href="#main">
        {t('nav.skip')}
      </a>
      <header className={styles.header}>
        <NavLink to={paths.home} className={styles.brand}>
          {t('app.name')}
        </NavLink>
        <nav aria-label={t('nav.main')} className={styles.navArea}>
          <ul className={styles.nav}>
            {nav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? styles.active : undefined)}
                >
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
            <AccountLink />
            <CartLink activeClass={styles.active} />
          </ul>
          <LanguageSwitch />
        </nav>
      </header>
      {engine.status === 'failed' && (
        <p role="alert" className={styles.alert}>
          {t('engine.failed')}
        </p>
      )}
      {/* New pages open at the top; Back and Forward return to where you were. */}
      <ScrollRestoration />
      <main id="main" tabIndex={-1} className={styles.main}>
        <RouteTransition
          routeKey={location.pathname}
          visit={visit.n}
          enter={
            navigation === 'POP' ? 'fade' : navigation === 'PUSH' && sharedStall(location.state) ? 'shared' : 'slide'
          }
        >
          {outlet}
        </RouteTransition>
      </main>
    </div>
  );
}
