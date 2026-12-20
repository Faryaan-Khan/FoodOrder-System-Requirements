import { Screen } from './Screen';

export default function Admin() {
  return (
    <Screen title="Manage" requirements={['FR16', 'FR17', 'FR18']}>
      <p>Menu, opening hours and stalls.</p>
    </Screen>
  );
}
