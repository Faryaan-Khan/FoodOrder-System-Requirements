import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { paths } from '../app/paths';

/** Shown when a screen fails to load or throws while rendering. */
export default function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'Something went wrong on this page.';
  return (
    <main id="main" style={{ padding: 'var(--sp-5) var(--gutter)' }}>
      <h1>Sorry, that didn't work</h1>
      <p role="alert">{message}</p>
      <p>
        <Link to={paths.home}>Back to the stalls</Link>
      </p>
    </main>
  );
}
