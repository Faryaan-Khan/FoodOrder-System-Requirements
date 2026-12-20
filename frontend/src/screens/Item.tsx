import { Screen } from './Screen';

export default function Item() {
  return (
    <Screen title="Dish" requirements={['FR13', 'FR04']}>
      <p>Choices, quantity and a note to the stall.</p>
    </Screen>
  );
}
