import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useEngineState } from '../../app/EngineProvider';
import { paths } from '../../app/paths';
import { useSession } from '../../app/SessionProvider';
import type { Session } from '../../engine/contract';
import { Field } from '../../components/Field';
import form from '../../components/Form.module.css';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { formErrors, noErrors, type FormErrors } from '../../lib/formErrors';
import { Screen } from '../../screens/Screen';
import { SignedIn } from '../auth/SignedIn';
import styles from './DeleteAccount.module.css';

/**
 * Deleting a customer account (NFR05, PDPA 2010). The page says what goes and
 * what stays before asking for the password, the one step that confirms it.
 */
export default function DeleteAccount() {
  const [deleted, setDeleted] = useState<string | null>(null);
  if (deleted !== null) {
    return (
      <Screen title="Your account is deleted" requirements={['NFR05']} plaque={{ size: 'title' }}>
        <p className={form.lead}>
          {deleted}'s account, sign-in, addresses and cart are gone from this browser. Past orders stay with the stalls
          as placed by “Deleted customer”.
        </p>
        <Link to={paths.home} className={form.primary}>
          Back to the stalls
        </Link>
      </Screen>
    );
  }
  return (
    <SignedIn title="Delete your account">
      {(session) => <DeletePage session={session} onDeleted={setDeleted} />}
    </SignedIn>
  );
}

function DeletePage({ session, onDeleted }: { session: Session; onDeleted: (name: string) => void }) {
  const engine = useEngineState();
  const { setSession, leaving } = useSession();
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const formRef = useFocusFirstError(errors);
  const [busy, setBusy] = useState(false);
  const { account } = session;

  if (account.role !== 'customer') {
    return (
      <Screen title="Delete your account" requirements={['NFR05']} plaque={{ size: 'title' }}>
        <p className={form.lead}>
          Staff and administrator accounts are removed by the centre's administrator, not from here.
        </p>
        <Link to={paths.account}>Back to your account</Link>
      </Screen>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (engine.status !== 'ready') return;
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    setBusy(true);
    setErrors(noErrors);
    leaving();
    try {
      await engine.engine.deleteAccount(password);
      onDeleted(account.name);
      setSession(null);
    } catch (error) {
      const e = formErrors(error, { invalid_credentials: "That isn't your password." });
      setErrors({ fields: { password: e.form ?? '' } });
      setBusy(false);
    }
  }

  return (
    <Screen
      title="Delete your account"
      requirements={['NFR05']}
      plaque={{
        size: 'title',
        meta: (
          <p>
            {account.name} · {account.email}
          </p>
        ),
      }}
    >
      <p className={form.lead}>This can't be undone.</p>
      <div className={styles.what}>
        <section className={styles.goes} aria-labelledby="goes-heading">
          <h2 id="goes-heading">Deleted now</h2>
          <ul>
            <li>Your account and sign-in</li>
            <li>Your saved addresses</li>
            <li>Your cart</li>
          </ul>
        </section>
        <section className={styles.stays} aria-labelledby="stays-heading">
          <h2 id="stays-heading">Kept by the stalls</h2>
          <ul>
            <li>Your past orders: the dishes, amounts and times only</li>
            <li>Shown as placed by “Deleted customer”, with no name, email or address</li>
          </ul>
        </section>
      </div>
      <form ref={formRef} className={form.form} onSubmit={submit} noValidate>
        <Field
          label="Your password"
          name="password"
          type="password"
          autoComplete="current-password"
          hint="To confirm it's you."
          required
          error={errors.fields.password}
        />
        <div className={form.actions}>
          <button type="submit" className={form.danger} disabled={busy}>
            {busy ? 'Deleting…' : 'Delete my account'}
          </button>
          <Link to={paths.account} className={form.text}>
            Keep my account
          </Link>
        </div>
      </form>
    </Screen>
  );
}
