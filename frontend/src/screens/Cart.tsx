import { Screen } from './Screen';

export default function Cart() {
  return (
    <Screen title="Cart" requirements={['FR04', 'FR05', 'FR08']}>
      <p>Your dishes, fees and total.</p>
    </Screen>
  );
}
