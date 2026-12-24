import { useT } from '../i18n';
import { Screen } from './Screen';

export default function Cart() {
  const t = useT();
  return (
    <Screen title={t('screen.cart')} requirements={['FR04', 'FR05', 'FR08']}>
      <p>{t('screen.cartText')}</p>
    </Screen>
  );
}
