import { Screen } from './Screen';

export default function Home() {
  return (
    <Screen title="Stalls" requirements={['FR02', 'FR03', 'FR07']}>
      <p>Every stall in the centre, open ones first.</p>
    </Screen>
  );
}
