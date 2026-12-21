import { Screen } from './Screen';

export default function Checkout() {
  return (
    <Screen title="Checkout" requirements={['FR05', 'FR09', 'FR11']}>
      <p>Address, payment and placing the order.</p>
    </Screen>
  );
}
