import { Link } from 'react-router';
import { paths } from '../app/paths';
import { setMotionSetting, useMotionSetting, type MotionSetting } from '../motion';
import { useT, type MessageKey } from '../i18n';
import { Screen } from './Screen';
import styles from './Settings.module.css';

const choices: { value: MotionSetting; label: MessageKey; hint: MessageKey }[] = [
  { value: 'system', label: 'settings.system', hint: 'settings.systemHint' },
  { value: 'reduced', label: 'settings.reduced', hint: 'settings.reducedHint' },
  { value: 'full', label: 'settings.full', hint: 'settings.fullHint' },
];

export default function Settings() {
  const current = useMotionSetting();
  const t = useT();
  return (
    <Screen narrow title={t('settings.title')} plaque={{ size: 'title' }}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('settings.animation')}</legend>
        {choices.map((choice) => (
          <div key={choice.value} className={styles.choice}>
            <input
              type="radio"
              id={`motion-${choice.value}`}
              className={styles.radio}
              name="motion"
              value={choice.value}
              checked={current === choice.value}
              aria-describedby={`motion-${choice.value}-hint`}
              onChange={() => setMotionSetting(choice.value)}
            />
            <label htmlFor={`motion-${choice.value}`} className={styles.label}>
              {t(choice.label)}
            </label>
            <p id={`motion-${choice.value}-hint`} className={styles.hint}>
              {t(choice.hint)}
            </p>
          </div>
        ))}
      </fieldset>
      <p className={styles.more}>
        <Link to={paths.engine}>{t('settings.engineLink')}</Link>
      </p>
    </Screen>
  );
}
