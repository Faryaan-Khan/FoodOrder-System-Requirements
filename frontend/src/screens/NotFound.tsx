import { Link } from 'react-router';
import { paths } from '../app/paths';
import { useT } from '../i18n';
import { Screen } from './Screen';

export default function NotFound() {
  const t = useT();
  return (
    <Screen title={t('notFound.title')}>
      <p>
        {t('notFound.text')} <Link to={paths.home}>{t('common.backToStalls')}</Link>
      </p>
    </Screen>
  );
}
