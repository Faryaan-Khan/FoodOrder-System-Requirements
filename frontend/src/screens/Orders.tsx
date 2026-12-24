import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Orders() {
  const t = useT();
  return (
    <Screen title={t('screen.orders')} requirements={['FR10', 'FR19']}>
      <p>{t('screen.ordersText')}</p>
    </Screen>
  );
}
