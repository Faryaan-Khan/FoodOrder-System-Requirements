import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { focusPageHeading, RouteTransition } from '../motion';
import { useEngineState } from './EngineProvider';
import { paths } from './paths';
import styles from './Layout.module.css';

const nav = [
  { to: paths.home, label: 'Engine', end: true },
  { to: paths.stalls, label: 'Stalls' },
  { to: paths.cart, label: 'Cart' },
  { to: paths.orders, label: 'Orders' },
];

/** Customer shell: skip link, header, one main landmark, route transitions. */
export function Layout() {
  const location = useLocation();
  const engine = useEngineState();
  const night = location.pathname.startsWith(paths.kitchen) || location.pathname.startsWith(paths.admin);
  const firstLoad = useRef(true);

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
        Skip to content
      </a>
      <header className={styles.header}>
        <NavLink to={paths.home} className={styles.brand}>
          Food Order
        </NavLink>
        <nav aria-label="Main">
          <ul className={styles.nav}>
            {nav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? styles.active : undefined)}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      {engine.status === 'failed' && (
        <p role="alert" className={styles.alert}>
          The ordering system couldn't start in this browser. Try reloading, or a different browser if you're in private
          browsing.
        </p>
      )}
      <main id="main" tabIndex={-1} className={styles.main}>
        <RouteTransition routeKey={location.pathname}>
          <Outlet />
        </RouteTransition>
      </main>
    </div>
  );
}
