import { Screen } from './Screen';

export default function Order() {
  return (
    <Screen title="Order" requirements={['FR06', 'FR12', 'FR19']}>
      <p>Live status of one order.</p>
    </Screen>
  );
}
