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
import { useT } from '../../i18n';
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
  const t = useT();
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
      setSampleError(formErrors(error, t, { forbidden: 'setup.alreadyHasCentre' }).form);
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
      setErrors(formErrors(error, t, { forbidden: 'setup.alreadyHasCentre' }));
      setBusy(null);
    }
  }

  return (
    <Screen
      narrow
      title={t('setup.title')}
      documentTitle={t('setup.documentTitle')}
      requirements={['FR21', 'FR01', 'NFR05']}
      plaque={{ size: 'display', meta: <p>{t('setup.nothingYet')}</p> }}
    >
      <p className={styles.lead}>{t('setup.lead')}</p>
      <div className={styles.choices}>
        <section className={styles.choice} aria-labelledby="sample-heading">
          <h2 id="sample-heading">{t('setup.sampleHeading')}</h2>
          <p>{t('setup.sampleText')}</p>
          {sampleError && (
            <p role="alert" className={form.problem}>
              {sampleError} <Link to={paths.home}>{t('setup.stallList')}</Link>
            </p>
          )}
          <button type="button" className={form.primary} onClick={loadSample} disabled={busy !== null || !ready}>
            {busy === 'sample' ? t('setup.loadingSample') : t('setup.loadSample')}
          </button>
        </section>

        <section className={styles.choice} aria-labelledby="setup-heading">
          <h2 id="setup-heading">{t('setup.ownHeading')}</h2>
          <p>{t('setup.ownText')}</p>
          <form ref={formRef} className={form.form} onSubmit={setUp} noValidate>
            {errors.form && (
              <p role="alert" className={form.problem}>
                {errors.form}
              </p>
            )}
            <Field label={t('field.yourName')} name="name" autoComplete="name" required error={errors.fields.name} />
            <Field
              label={t('field.email')}
              name="email"
              type="email"
              autoComplete="email"
              required
              error={errors.fields.email}
            />
            <Field
              label={t('field.password')}
              name="password"
              type="password"
              autoComplete="new-password"
              hint={t('field.passwordHint')}
              required
              error={errors.fields.password}
            />
            <button type="submit" className={form.secondary} disabled={busy !== null || !ready}>
              {busy === 'setup' ? t('setup.settingUp') : t('setup.submit')}
            </button>
          </form>
        </section>
      </div>
    </Screen>
  );
}
