import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Redirect } from '../../components/Redirect';
import { motion } from 'motion/react';
import { useEngineState } from '../../app/EngineProvider';
import { paths } from '../../app/paths';
import { useSession } from '../../app/SessionProvider';
import type { Role, SampleLogin } from '../../engine/contract';
import { Field } from '../../components/Field';
import form from '../../components/Form.module.css';
import { useEngineData } from '../../hooks/useEngineData';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { formErrors, noErrors, type FormErrors } from '../../lib/formErrors';
import { duration, ease, useCalmMotion } from '../../motion';
import { useT, type MessageKey } from '../../i18n';
import { Screen } from '../../screens/Screen';
import styles from './SignIn.module.css';

const ROLE_NAMES: Record<Role, MessageKey> = {
  customer: 'role.customer',
  kitchen: 'role.kitchen',
  owner: 'role.owner',
  admin: 'role.admin',
};

/** Where to go once signed in: back to the page that asked, or the stall list. */
function returnTo(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : paths.home;
}

/**
 * Sign in and Create account (FR01). One form with two tabs, so someone who
 * picked the wrong one keeps what they typed. While the sample centre is
 * loaded, its sign-ins are listed beside the form (FR21).
 */
export default function SignIn() {
  const [params] = useSearchParams();
  const registering = params.get('mode') === 'register';
  const { session, status, setSession } = useSession();
  const engine = useEngineState();
  const location = useLocation();
  const navigate = useNavigate();
  const calm = useCalmMotion();
  const t = useT();
  const samples = useEngineData('sample-logins', (e) => e.getSampleLogins());
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const formRef = useFocusFirstError(errors);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [justSignedIn, setJustSignedIn] = useState(false);

  if (status === 'ready' && session && !justSignedIn) return <Redirect to={paths.account} replace />;
  const ready = engine.status === 'ready' ? engine.engine : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    setBusy(true);
    setErrors(noErrors);
    try {
      const next = registering
        ? await ready.register({ name: String(data.get('name') ?? '').trim(), email, password })
        : await ready.signIn({ email, password, remember: data.get('remember') === 'on' });
      setJustSignedIn(true);
      setSession(next);
      void navigate(returnTo(location.state), { replace: true });
    } catch (error) {
      // FR01 fit 2: never say whether an account with that email exists.
      setErrors(formErrors(error, t, { email_taken: 'error.email_taken' }));
      setBusy(false);
    }
  }

  function fillSample(login: SampleLogin) {
    if (registering) void navigate(paths.signIn, { replace: true, state: location.state });
    // The inputs are uncontrolled; fill them and move on to the button.
    queueMicrotask(() => {
      if (emailRef.current) emailRef.current.value = login.email;
      if (passwordRef.current) passwordRef.current.value = login.password;
      setErrors(noErrors);
      passwordRef.current?.form?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus();
    });
  }

  const tab = (to: string, label: string, current: boolean) => (
    <li>
      <Link to={to} replace state={location.state} aria-current={current ? 'page' : undefined}>
        {label}
        {current && (
          <motion.span
            layoutId="auth-tab-line"
            className={styles.line}
            transition={calm ? { duration: 0 } : { duration: duration.quick, ease: ease.out }}
          />
        )}
      </Link>
    </li>
  );

  return (
    <Screen
      narrow
      title={registering ? t('auth.createTitle') : t('auth.signInTitle')}
      requirements={['FR01', 'FR21', 'NFR05']}
      plaque={{
        size: 'title',
        meta: <p>{registering ? t('auth.createLead') : t('auth.signInLead')}</p>,
      }}
    >
      <div className={styles.layout}>
        <div>
          <ul className={styles.tabs} aria-label={t('auth.tabsLabel')}>
            {tab(paths.signIn, t('auth.tabSignIn'), !registering)}
            {tab(paths.register, t('auth.tabCreate'), registering)}
          </ul>
          <form ref={formRef} className={form.form} onSubmit={submit} noValidate>
            {errors.form && (
              <p role="alert" className={form.problem}>
                {errors.form}
              </p>
            )}
            {registering && (
              <Field label={t('field.yourName')} name="name" autoComplete="name" required error={errors.fields.name} />
            )}
            <Field
              ref={emailRef}
              label={t('field.email')}
              name="email"
              type="email"
              autoComplete={registering ? 'email' : 'username'}
              required
              error={errors.fields.email}
            />
            <Field
              ref={passwordRef}
              label={t('field.password')}
              name="password"
              type="password"
              autoComplete={registering ? 'new-password' : 'current-password'}
              hint={registering ? t('field.passwordHint') : undefined}
              required
              error={errors.fields.password}
            />
            {!registering && (
              <label className={form.checkbox}>
                <input type="checkbox" name="remember" />
                {t('auth.remember')}
              </label>
            )}
            <button type="submit" className={form.primary} disabled={busy || !ready}>
              {busy
                ? registering
                  ? t('auth.creating')
                  : t('auth.signingIn')
                : registering
                  ? t('auth.create')
                  : t('auth.signIn')}
            </button>
          </form>
          {registering && <p className={styles.switch}>{t('auth.onlyAsk')}</p>}
        </div>

        {samples.data && samples.data.length > 0 && (
          <section aria-labelledby="samples-heading">
            <h2 id="samples-heading" className={form.sectionTitle}>
              {t('auth.samplesHeading')}
            </h2>
            <p className={form.lead}>{t('auth.samplesLead')}</p>
            <ul className={styles.samples}>
              {samples.data.map((login) => (
                <li key={login.email}>
                  <span className={styles.who}>{login.name}</span>
                  <span className={styles.role}>
                    {login.stall_name
                      ? t('auth.sampleRoleAt', { role: t(ROLE_NAMES[login.role]), stall: login.stall_name })
                      : t(ROLE_NAMES[login.role])}
                  </span>
                  <span className={styles.detail}>
                    <span data-sample="email">{login.email}</span>
                    <span data-sample="password">{t('auth.samplePassword', { password: login.password })}</span>
                  </span>
                  <button
                    type="button"
                    className={form.text}
                    onClick={() => fillSample(login)}
                    aria-label={t('auth.useLabel', { name: login.name, role: t(ROLE_NAMES[login.role]) })}
                  >
                    {t('auth.use')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Screen>
  );
}
