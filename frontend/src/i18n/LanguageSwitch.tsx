import { useI18n } from './I18nProvider';
import type { Language } from './messages';
import styles from './LanguageSwitch.module.css';

const choices: {
  value: Language;
  short: 'language.en' | 'language.ms';
  name: 'language.enName' | 'language.msName';
}[] = [
  { value: 'en', short: 'language.en', name: 'language.enName' },
  { value: 'ms', short: 'language.ms', name: 'language.msName' },
];

/**
 * English or Bahasa Melayu, in the header of every screen (FR22). Switching
 * changes the words in place: the page, the cart and anything typed stay.
 */
export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div className={styles.switch} role="group" aria-label={t('language.label')}>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          lang={c.value}
          className={styles.choice}
          aria-pressed={language === c.value}
          aria-label={t(c.name)}
          onClick={() => setLanguage(c.value)}
        >
          {t(c.short)}
        </button>
      ))}
    </div>
  );
}
