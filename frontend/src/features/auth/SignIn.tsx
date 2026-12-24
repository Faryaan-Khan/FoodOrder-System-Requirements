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
import { Screen } from '../../screens/Screen';
import styles from './SignIn.module.css';

const ROLE_NAMES: Record<Role, string> = {
  customer: 'Customer',
  kitchen: 'Kitchen staff',
  owner: 'Stall owner',
  admin: 'Administrator',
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
      setErrors(
        formErrors(error, {
          email_taken: "We couldn't create an account with these details. If you've signed up before, sign in instead.",
        }),
      );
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
      title={registering ? 'Create your account' : 'Sign in'}
      requirements={['FR01', 'FR21', 'NFR05']}
      plaque={{
        size: 'title',
        meta: <p>{registering ? 'To keep your addresses and orders.' : 'Welcome back.'}</p>,
      }}
    >
      <div className={styles.layout}>
        <div>
          <ul className={styles.tabs} aria-label="Sign in or create an account">
            {tab(paths.signIn, 'Sign in', !registering)}
            {tab(paths.register, 'Create account', registering)}
          </ul>
          <form ref={formRef} className={form.form} onSubmit={submit} noValidate>
            {errors.form && (
              <p role="alert" className={form.problem}>
                {errors.form}
              </p>
            )}
            {registering && (
              <Field label="Your name" name="name" autoComplete="name" required error={errors.fields.name} />
            )}
            <Field
              ref={emailRef}
              label="Email"
              name="email"
              type="email"
              autoComplete={registering ? 'email' : 'username'}
              required
              error={errors.fields.email}
            />
            <Field
              ref={passwordRef}
              label="Password"
              name="password"
              type="password"
              autoComplete={registering ? 'new-password' : 'current-password'}
              hint={registering ? 'At least 8 characters.' : undefined}
              required
              error={errors.fields.password}
            />
            {!registering && (
              <label className={form.checkbox}>
                <input type="checkbox" name="remember" />
                Keep me signed in on this device
              </label>
            )}
            <button type="submit" className={form.primary} disabled={busy || !ready}>
              {busy
                ? registering
                  ? 'Creating your account…'
                  : 'Signing in…'
                : registering
                  ? 'Create account'
                  : 'Sign in'}
            </button>
          </form>
          {registering && <p className={styles.switch}>We only ask for your name, email and a password.</p>}
        </div>

        {samples.data && samples.data.length > 0 && (
          <section aria-labelledby="samples-heading">
            <h2 id="samples-heading" className={form.sectionTitle}>
              Sample sign-ins
            </h2>
            <p className={form.lead}>
              The sample centre is loaded in this browser, so you can sign in as any of these people. They only work
              here.
            </p>
            <ul className={styles.samples}>
              {samples.data.map((login) => (
                <li key={login.email}>
                  <span className={styles.who}>
                    {login.name} <span className={styles.role}>· {ROLE_NAMES[login.role]}</span>
                    {login.stall_name && <span className={styles.role}>, {login.stall_name}</span>}
                  </span>
                  <span className={styles.detail}>
                    {login.email} · {login.password}
                  </span>
                  <button
                    type="button"
                    className={form.text}
                    onClick={() => fillSample(login)}
                    aria-label={`Use ${login.name}'s sign-in, ${ROLE_NAMES[login.role]}`}
                  >
                    Use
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
