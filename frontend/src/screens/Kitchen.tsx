import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Kitchen() {
  const t = useT();
  return (
    <Screen title={t('screen.kitchen')} requirements={['FR14', 'FR15']}>
      <p>{t('screen.kitchenText')}</p>
    </Screen>
  );
}
