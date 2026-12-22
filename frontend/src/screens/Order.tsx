import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Order() {
  const t = useT();
  return (
    <Screen title={t('screen.order')} requirements={['FR06', 'FR12', 'FR19']}>
      <p>{t('screen.orderText')}</p>
    </Screen>
  );
}
