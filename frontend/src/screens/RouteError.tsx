import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { paths } from '../app/paths';
import { useT } from '../i18n';

/** Shown when a screen fails to load or throws while rendering. */
export default function RouteError() {
  const error = useRouteError();
  const t = useT();
  const message = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : t('routeError.text');
  return (
    <main id="main" style={{ padding: 'var(--sp-5) var(--gutter)' }}>
      <h1>{t('routeError.title')}</h1>
      <p role="alert">{message}</p>
      <p>
        <Link to={paths.home}>{t('common.backToStalls')}</Link>
      </p>
    </main>
  );
}
