import { Screen } from './Screen';

export default function Stall() {
  return (
    <Screen title="Stall menu" requirements={['FR03', 'FR13']}>
      <p>The stall's dishes, grouped by section.</p>
    </Screen>
  );
}
