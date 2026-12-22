import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Admin() {
  const t = useT();
  return (
    <Screen title={t('screen.admin')} requirements={['FR16', 'FR17', 'FR18']}>
      <p>{t('screen.adminText')}</p>
    </Screen>
  );
}
