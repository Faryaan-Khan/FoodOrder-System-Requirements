import { Link } from 'react-router';
import { paths } from '../app/paths';
import { Screen } from './Screen';

export default function NotFound() {
  return (
    <Screen title="Page not found">
      <p>
        That page isn't here. <Link to={paths.home}>Back to the stalls</Link>
      </p>
    </Screen>
  );
}
