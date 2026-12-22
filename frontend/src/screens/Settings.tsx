import { Link } from 'react-router';
import { paths } from '../app/paths';
import { setMotionSetting, useMotionSetting, type MotionSetting } from '../motion';
import { useT, type MessageKey } from '../i18n';
import { Screen } from './Screen';

const choices: { value: MotionSetting; label: MessageKey; hint: MessageKey }[] = [
  { value: 'system', label: 'settings.system', hint: 'settings.systemHint' },
  { value: 'reduced', label: 'settings.reduced', hint: 'settings.reducedHint' },
  { value: 'full', label: 'settings.full', hint: 'settings.fullHint' },
];

export default function Settings() {
  const current = useMotionSetting();
  const t = useT();
  return (
    <Screen title={t('settings.title')}>
      <fieldset>
        <legend>{t('settings.animation')}</legend>
        {choices.map((choice) => (
          <div key={choice.value} style={{ minHeight: 'var(--tap)' }}>
            <input
              type="radio"
              id={`motion-${choice.value}`}
              name="motion"
              value={choice.value}
              checked={current === choice.value}
              aria-describedby={`motion-${choice.value}-hint`}
              onChange={() => setMotionSetting(choice.value)}
            />{' '}
            <label htmlFor={`motion-${choice.value}`}>{t(choice.label)}</label>
            <p id={`motion-${choice.value}-hint`} style={{ color: 'var(--fg-muted)' }}>
              {t(choice.hint)}
            </p>
          </div>
        ))}
      </fieldset>
      <p style={{ marginTop: 'var(--sp-5)' }}>
        <Link to={paths.engine}>{t('settings.engineLink')}</Link>
      </p>
    </Screen>
  );
}
