import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Checkout() {
  const t = useT();
  return (
    <Screen title={t('screen.checkout')} requirements={['FR05', 'FR09', 'FR11']}>
      <p>{t('screen.checkoutText')}</p>
    </Screen>
  );
}
