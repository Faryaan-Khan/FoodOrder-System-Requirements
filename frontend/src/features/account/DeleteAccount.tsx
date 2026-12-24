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
import { useT } from '../../i18n';
import { Screen } from '../../screens/Screen';
import { SignedIn } from '../auth/SignedIn';
import styles from './DeleteAccount.module.css';

/**
 * Deleting a customer account (NFR05, PDPA 2010). The page says what goes and
 * what stays before asking for the password, the one step that confirms it.
 */
export default function DeleteAccount() {
  const [deleted, setDeleted] = useState<string | null>(null);
  const t = useT();
  if (deleted !== null) {
    return (
      <Screen narrow title={t('delete.doneTitle')} requirements={['NFR05']} plaque={{ size: 'title' }}>
        <p className={form.lead}>{t('delete.doneText', { name: deleted })}</p>
        <Link to={paths.home} className={form.primary}>
          {t('common.backToStalls')}
        </Link>
      </Screen>
    );
  }
  return (
    <SignedIn title={t('delete.title')}>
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
  const t = useT();

  if (account.role !== 'customer') {
    return (
      <Screen narrow title={t('delete.title')} requirements={['NFR05']} plaque={{ size: 'title' }}>
        <p className={form.lead}>{t('delete.staff')}</p>
        <Link to={paths.account}>{t('delete.backAccount')}</Link>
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
      const e = formErrors(error, t, { invalid_credentials: 'delete.wrongPassword' });
      setErrors({ fields: { password: e.form ?? '' } });
      setBusy(false);
    }
  }

  return (
    <Screen
      narrow
      title={t('delete.title')}
      requirements={['NFR05']}
      plaque={{
        size: 'title',
        meta: (
          <>
            <p>{account.name}</p>
            <p>{account.email}</p>
          </>
        ),
      }}
    >
      <p className={form.lead}>{t('delete.cantUndo')}</p>
      <div className={styles.what}>
        <section className={styles.goes} aria-labelledby="goes-heading">
          <h2 id="goes-heading">{t('delete.goesHeading')}</h2>
          <ul>
            <li>{t('delete.goes1')}</li>
            <li>{t('delete.goes2')}</li>
            <li>{t('delete.goes3')}</li>
          </ul>
        </section>
        <section className={styles.stays} aria-labelledby="stays-heading">
          <h2 id="stays-heading">{t('delete.staysHeading')}</h2>
          <ul>
            <li>{t('delete.stays1')}</li>
            <li>{t('delete.stays2')}</li>
          </ul>
        </section>
      </div>
      <form ref={formRef} className={form.form} onSubmit={submit} noValidate>
        <Field
          label={t('delete.yourPassword')}
          name="password"
          type="password"
          autoComplete="current-password"
          hint={t('delete.confirmHint')}
          required
          error={errors.fields.password}
        />
        <div className={form.actions}>
          <button type="submit" className={form.danger} disabled={busy}>
            {busy ? t('delete.deleting') : t('delete.submit')}
          </button>
          <Link to={paths.account} className={form.text}>
            {t('delete.keep')}
          </Link>
        </div>
      </form>
    </Screen>
  );
}
