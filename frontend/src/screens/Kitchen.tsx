import { Screen } from './Screen';

export default function Kitchen() {
  return (
    <Screen title="Kitchen" requirements={['FR14', 'FR15']}>
      <p>Orders for this stall, oldest first.</p>
    </Screen>
  );
}
