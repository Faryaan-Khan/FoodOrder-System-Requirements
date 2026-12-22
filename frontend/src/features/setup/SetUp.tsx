import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Redirect } from '../../components/Redirect';
import { useEngineState } from '../../app/EngineProvider';
import { paths } from '../../app/paths';
import { useSession } from '../../app/SessionProvider';
import { Field } from '../../components/Field';
import form from '../../components/Form.module.css';
import { useCentreStatus } from '../../hooks/useCentreStatus';
import { forgetEngineData } from '../../hooks/useEngineData';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { formErrors, noErrors, type FormErrors } from '../../lib/formErrors';
import { Screen } from '../../screens/Screen';
import styles from './SetUp.module.css';

/**
 * First run (FR21). Nothing is set up in this browser, so there is no server
 * to ask: either load the sample centre to look around, or set up a real one
 * and become its administrator.
 */
export default function SetUp() {
  // Asked again on every visit: another tab may have set up the centre meanwhile.
  const location = useLocation();
  const [visit] = useState(() => location.key);
  const centre = useCentreStatus(visit);
  const engine = useEngineState();
  const { setSession } = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'sample' | 'setup' | null>(null);
  const [sampleError, setSampleError] = useState<string>();
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const formRef = useFocusFirstError(errors);

  if (centre.data?.has_admin) return <Redirect to={paths.home} replace />;

  const ready = engine.status === 'ready' ? engine.engine : null;

  async function loadSample() {
    if (!ready) return;
    setBusy('sample');
    setSampleError(undefined);
    try {
      await ready.loadSampleCentre();
      forgetEngineData(ready);
      void navigate(paths.home, { replace: true });
    } catch (error) {
      setSampleError(
        formErrors(error, { forbidden: 'This browser already has a centre. Open the stall list to see it.' }).form,
      );
      setBusy(null);
    }
  }

  async function setUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const data = new FormData(event.currentTarget);
    setBusy('setup');
    setErrors(noErrors);
    try {
      const session = await ready.setUpCentre({
        name: String(data.get('name') ?? '').trim(),
        email: String(data.get('email') ?? '').trim(),
        password: String(data.get('password') ?? ''),
      });
      forgetEngineData(ready);
      setSession(session);
      void navigate(paths.home, { replace: true });
    } catch (error) {
      setErrors(formErrors(error, { forbidden: 'This browser already has a centre. Open the stall list to see it.' }));
      setBusy(null);
    }
  }

  return (
    <Screen
      title="Open your hawker centre"
      documentTitle="Set up"
      requirements={['FR21', 'FR01', 'NFR05']}
      plaque={{ size: 'display', meta: <p>Nothing is set up in this browser yet.</p> }}
    >
      <p className={styles.lead}>
        Everything you add stays in this browser. Another browser or phone starts empty, with this same choice.
      </p>
      <div className={styles.choices}>
        <section className={styles.choice} aria-labelledby="sample-heading">
          <h2 id="sample-heading">Try the sample centre</h2>
          <p>
            Six stalls with their menus, and a sign-in for a customer, a cook, a stall owner and the administrator, so
            you can look around from every side. The administrator can remove it later.
          </p>
          {sampleError && (
            <p role="alert" className={form.problem}>
              {sampleError} <Link to={paths.home}>Stall list</Link>
            </p>
          )}
          <button type="button" className={form.primary} onClick={loadSample} disabled={busy !== null || !ready}>
            {busy === 'sample' ? 'Loading the sample centre…' : 'Load sample centre'}
          </button>
        </section>

        <section className={styles.choice} aria-labelledby="setup-heading">
          <h2 id="setup-heading">Set up your centre</h2>
          <p>Start with no stalls. You become the centre's administrator and add the stalls yourself.</p>
          <form ref={formRef} className={form.form} onSubmit={setUp} noValidate>
            {errors.form && (
              <p role="alert" className={form.problem}>
                {errors.form}
              </p>
            )}
            <Field label="Your name" name="name" autoComplete="name" required error={errors.fields.name} />
            <Field label="Email" name="email" type="email" autoComplete="email" required error={errors.fields.email} />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              hint="At least 8 characters."
              required
              error={errors.fields.password}
            />
            <button type="submit" className={form.secondary} disabled={busy !== null || !ready}>
              {busy === 'setup' ? 'Setting up…' : 'Set up and sign in'}
            </button>
          </form>
        </section>
      </div>
    </Screen>
  );
}
