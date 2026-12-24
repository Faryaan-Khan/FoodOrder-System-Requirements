import { useState } from 'react';
import { createBrowserRouter, createHashRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { I18nProvider } from '../i18n';
import { MotionProvider } from '../motion';
import { EngineProvider } from './EngineProvider';
import { routes } from './routes';

export function App() {
  const [router] = useState(() =>
    import.meta.env.VITE_ROUTER === 'hash'
      ? createHashRouter(routes)
      : createBrowserRouter(routes, { basename: basename() }),
  );
  return (
    <I18nProvider>
      <MotionProvider>
        <EngineProvider>
          <RouterProvider router={router} />
        </EngineProvider>
      </MotionProvider>
    </I18nProvider>
  );
}

/**
 * The path the app is served under. Works for an absolute base
 * (VITE_BASE_PATH=/foodorder-system-requirements/ on GitHub Pages, / on other
 * hosts) and for a relative one (./), which resolves against the page address.
 */
function basename(): string {
  const path = new URL(import.meta.env.BASE_URL, window.location.href).pathname.replace(/\/$/, '');
  return path || '/';
}
