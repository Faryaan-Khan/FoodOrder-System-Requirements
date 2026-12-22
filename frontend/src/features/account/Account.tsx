import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useEngineState } from '../../app/EngineProvider';
import { paths } from '../../app/paths';
import { useSession } from '../../app/SessionProvider';
import type { Role, Session } from '../../engine/contract';
import { Field } from '../../components/Field';
import form from '../../components/Form.module.css';
import { useCentreStatus } from '../../hooks/useCentreStatus';
import { forgetEngineData, useEngineData } from '../../hooks/useEngineData';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { HandTag } from '../../components/HandTag';
import { formErrors, noErrors, type FormErrors } from '../../lib/formErrors';
import { Screen } from '../../screens/Screen';
import { SignedIn } from '../auth/SignedIn';
import styles from './Account.module.css';

const ROLE_NAMES: Record<Role, string> = {
  customer: 'Customer',
  kitchen: 'Kitchen staff',
  owner: 'Stall owner',
  admin: 'Administrator',
};

/** The signed-in person's own page: addresses, password, sign out, and deleting the account (FR01, FR11, NFR05). */
export default function Account() {
  return <SignedIn title="Your account">{(session) => <AccountPage session={session} />}</SignedIn>;
}

function AccountPage({ session }: { session: Session }) {
  const { account } = session;
  const engine = useEngineState();
  const { setSession, leaving } = useSession();
  const navigate = useNavigate();
  const customer = account.role === 'customer';

  async function signOut() {
    if (engine.status !== 'ready') return;
    leaving();
    try {
      await engine.engine.signOut();
    } finally {
      setSession(null);
      void navigate(paths.home);
    }
  }

  return (
    <Screen
      title={account.name}
      documentTitle="Your account"
      requirements={['FR01', 'FR11', 'FR21', 'NFR05']}
      plaque={{
        size: 'title',
        meta: (
          <p>
            {ROLE_NAMES[account.role]} · {account.email}
          </p>
        ),
      }}
    >
      {account.must_change_password ? (
        <section aria-labelledby="password-heading">
          <h2 id="password-heading" className={form.sectionTitle}>
            Choose your own password
          </h2>
          <p className={form.lead}>Your account was made with a temporary password. Choose your own to carry on.</p>
          <PasswordForm />
        </section>
      ) : (
        <>
          {customer && <AddressSummary accountId={account.id} />}
          <section className={form.section} aria-labelledby="password-heading">
            <h2 id="password-heading" className={form.sectionTitle}>
              Password
            </h2>
            <PasswordForm />
          </section>
          {account.role === 'admin' && <SampleCentre />}
          {customer && (
            <section className={form.section} aria-labelledby="delete-heading">
              <h2 id="delete-heading" className={form.sectionTitle}>
                Delete your account
              </h2>
              <p className={form.lead}>
                Removes your account, addresses and cart from this browser. Stalls keep your past orders without your
                name, email or address.
              </p>
              <Link to={paths.deleteAccount} className={form.textDanger}>
                Delete my account
              </Link>
            </section>
          )}
        </>
      )}
      <div className={styles.signOut}>
        <button type="button" className={form.secondary} onClick={signOut}>
          Sign out
        </button>
      </div>
    </Screen>
  );
}

function AddressSummary({ accountId }: { accountId: string }) {
  const addresses = useEngineData(`addresses:${accountId}`, (e) => e.listAddresses());
  const list = addresses.data ?? [];
  const main = list.find((a) => a.is_default);
  return (
    <section aria-labelledby="addresses-heading">
      <h2 id="addresses-heading" className={form.sectionTitle}>
        Delivery addresses
      </h2>
      {addresses.data &&
        (main ? (
          <p className={styles.summary}>
            <strong>{main.label}, your default</strong>
            {main.line1}, {main.postcode} {main.city}
            {list.length > 1 && ` · ${list.length - 1} more saved`}
          </p>
        ) : (
          <p className={styles.summary}>No addresses saved yet.</p>
        ))}
      <Link to={paths.addresses} className={form.secondary}>
        {list.length > 0 ? 'Manage addresses' : 'Add an address'}
      </Link>
    </section>
  );
}

function PasswordForm() {
  const engine = useEngineState();
  const { setSession } = useSession();
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const formRef = useFocusFirstError(errors);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (engine.status !== 'ready') return;
    const target = event.currentTarget;
    const data = new FormData(target);
    setBusy(true);
    setErrors(noErrors);
    setSaved(false);
    try {
      const session = await engine.engine.changePassword(
        String(data.get('current') ?? ''),
        String(data.get('next') ?? ''),
      );
      setSession(session);
      setSaved(true);
      target.reset();
    } catch (error) {
      setErrors(formErrors(error, { invalid_credentials: "That isn't your current password." }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} className={form.form} onSubmit={submit} noValidate>
      {errors.form && (
        <p role="alert" className={form.problem}>
          {errors.form}
        </p>
      )}
      {saved && (
        <p role="status" className={form.done}>
          <HandTag word="Siap" />
          Password changed. Other devices signed in to this account will need to sign in again.
        </p>
      )}
      <Field
        label="Current password"
        name="current"
        type="password"
        autoComplete="current-password"
        required
        error={errors.fields.current_password}
      />
      <Field
        label="New password"
        name="next"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters."
        required
        error={errors.fields.new_password}
      />
      <button type="submit" className={form.primary} disabled={busy}>
        {busy ? 'Changing…' : 'Change password'}
      </button>
    </form>
  );
}

/** FR21 fit 7: the administrator can remove the sample centre, which deletes every sample record. */
function SampleCentre() {
  const centre = useCentreStatus();
  const engine = useEngineState();
  const { setSession, leaving } = useSession();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (!centre.data?.sample_loaded) return null;

  async function remove() {
    if (engine.status !== 'ready') return;
    leaving();
    try {
      await engine.engine.removeSampleCentre();
      forgetEngineData(engine.engine);
      setSession(null);
      void navigate(paths.setUp, { replace: true });
    } catch (error) {
      setProblem(formErrors(error).form);
    }
  }

  return (
    <section className={form.section} aria-labelledby="sample-heading">
      <h2 id="sample-heading" className={form.sectionTitle}>
        Sample centre
      </h2>
      <p className={form.lead}>This browser is running the sample centre. Remove it to set up your own.</p>
      {problem && (
        <p role="alert" className={form.problem}>
          {problem}
        </p>
      )}
      {asking ? (
        <div className={styles.confirm} role="group" aria-labelledby="sample-confirm">
          <p id="sample-confirm">
            This deletes every sample stall, menu, account and order in this browser, and signs everyone out. It can't
            be undone.
          </p>
          <div className={form.actions}>
            <button type="button" className={form.danger} onClick={remove}>
              Remove sample centre
            </button>
            <button type="button" className={form.text} onClick={() => setAsking(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={form.secondary} onClick={() => setAsking(true)}>
          Remove sample centre…
        </button>
      )}
    </section>
  );
}
