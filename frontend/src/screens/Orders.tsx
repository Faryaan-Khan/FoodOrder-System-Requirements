import { Screen } from './Screen';

export default function Orders() {
  return (
    <Screen title="Your orders" requirements={['FR10', 'FR19']}>
      <p>Past and current orders.</p>
    </Screen>
  );
}
