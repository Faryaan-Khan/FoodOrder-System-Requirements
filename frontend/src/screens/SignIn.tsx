import { Screen } from './Screen';

export default function SignIn() {
  return (
    <Screen title="Sign in" requirements={['FR01']}>
      <p>Sign in or create an account.</p>
    </Screen>
  );
}
