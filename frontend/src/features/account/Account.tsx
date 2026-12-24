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
import { useT, type MessageKey } from '../../i18n';
import { Screen } from '../../screens/Screen';
import { SignedIn } from '../auth/SignedIn';
import styles from './Account.module.css';

const ROLE_NAMES: Record<Role, MessageKey> = {
  customer: 'role.customer',
  kitchen: 'role.kitchen',
  owner: 'role.owner',
  admin: 'role.admin',
};

/** The signed-in person's own page: addresses, password, sign out, and deleting the account (FR01, FR11, NFR05). */
export default function Account() {
  const t = useT();
  return <SignedIn title={t('account.title')}>{(session) => <AccountPage session={session} />}</SignedIn>;
}

function AccountPage({ session }: { session: Session }) {
  const { account } = session;
  const engine = useEngineState();
  const { setSession, leaving } = useSession();
  const navigate = useNavigate();
  const customer = account.role === 'customer';
  const t = useT();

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
      narrow
      title={account.name}
      documentTitle={t('account.title')}
      requirements={['FR01', 'FR11', 'FR21', 'NFR05']}
      plaque={{
        size: 'title',
        meta: (
          <>
            <p>{t(ROLE_NAMES[account.role])}</p>
            <p>{account.email}</p>
          </>
        ),
      }}
    >
      {account.must_change_password ? (
        <section aria-labelledby="password-heading">
          <h2 id="password-heading" className={form.sectionTitle}>
            {t('account.choosePassword')}
          </h2>
          <p className={form.lead}>{t('account.tempPassword')}</p>
          <PasswordForm />
        </section>
      ) : (
        <>
          {customer && <AddressSummary accountId={account.id} />}
          {customer && (
            <section className={form.section} aria-labelledby="orders-heading">
              <h2 id="orders-heading" className={form.sectionTitle}>
                {t('screen.orders')}
              </h2>
              <Link to={paths.orders} className={form.secondary}>
                {t('account.seeOrders')}
              </Link>
            </section>
          )}
          <section className={form.section} aria-labelledby="password-heading">
            <h2 id="password-heading" className={form.sectionTitle}>
              {t('account.password')}
            </h2>
            <PasswordForm />
          </section>
          {account.role === 'admin' && <SampleCentre />}
          {customer && (
            <section className={form.section} aria-labelledby="delete-heading">
              <h2 id="delete-heading" className={form.sectionTitle}>
                {t('account.deleteHeading')}
              </h2>
              <p className={form.lead}>{t('account.deleteLead')}</p>
              <Link to={paths.deleteAccount} className={form.textDanger}>
                {t('account.deleteLink')}
              </Link>
            </section>
          )}
        </>
      )}
      <div className={styles.signOut}>
        <button type="button" className={form.secondary} onClick={signOut}>
          {t('account.signOut')}
        </button>
      </div>
    </Screen>
  );
}

function AddressSummary({ accountId }: { accountId: string }) {
  const addresses = useEngineData(`addresses:${accountId}`, (e) => e.listAddresses());
  const list = addresses.data ?? [];
  const main = list.find((a) => a.is_default);
  const t = useT();
  return (
    <section aria-labelledby="addresses-heading">
      <h2 id="addresses-heading" className={form.sectionTitle}>
        {t('account.addresses')}
      </h2>
      {addresses.data &&
        (main ? (
          <p className={styles.summary}>
            <strong>{t('account.yourDefault', { label: main.label })}</strong>
            {main.line1}, {main.postcode} {main.city}
            {list.length > 1 && t('account.moreSaved', { n: list.length - 1 })}
          </p>
        ) : (
          <p className={styles.summary}>{t('account.noAddresses')}</p>
        ))}
      <Link to={paths.addresses} className={form.secondary}>
        {list.length > 0 ? t('account.manageAddresses') : t('account.addAddress')}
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
  const t = useT();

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
      setErrors(formErrors(error, t, { invalid_credentials: 'account.wrongCurrent' }));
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
          {t('account.passwordChanged')}
        </p>
      )}
      <Field
        label={t('account.currentPassword')}
        name="current"
        type="password"
        autoComplete="current-password"
        required
        error={errors.fields.current_password}
      />
      <Field
        label={t('account.newPassword')}
        name="next"
        type="password"
        autoComplete="new-password"
        hint={t('field.passwordHint')}
        required
        error={errors.fields.new_password}
      />
      <button type="submit" className={form.primary} disabled={busy}>
        {busy ? t('account.changing') : t('account.changePassword')}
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
  const t = useT();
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
      setProblem(formErrors(error, t).form);
    }
  }

  return (
    <section className={form.section} aria-labelledby="sample-heading">
      <h2 id="sample-heading" className={form.sectionTitle}>
        {t('account.sampleHeading')}
      </h2>
      <p className={form.lead}>{t('account.sampleLead')}</p>
      {problem && (
        <p role="alert" className={form.problem}>
          {problem}
        </p>
      )}
      {asking ? (
        <div className={styles.confirm} role="group" aria-labelledby="sample-confirm">
          <p id="sample-confirm">{t('account.sampleConfirm')}</p>
          <div className={form.actions}>
            <button type="button" className={form.danger} onClick={remove}>
              {t('account.removeSample')}
            </button>
            <button type="button" className={form.text} onClick={() => setAsking(false)}>
              {t('account.keepIt')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={form.secondary} onClick={() => setAsking(true)}>
          {t('account.removeSampleAsk')}
        </button>
      )}
    </section>
  );
}
