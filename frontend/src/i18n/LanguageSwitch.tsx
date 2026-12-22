import { AnimatePresence, motion } from 'motion/react';
import { duration, ease, useCalmMotion } from '../motion';
import { useI18n } from './I18nProvider';
import type { Language } from './messages';
import styles from './LanguageSwitch.module.css';

const other: Record<Language, Language> = { en: 'ms', ms: 'en' };
const short = { en: 'language.en', ms: 'language.ms' } as const;
const name = { en: 'language.enName', ms: 'language.msName' } as const;

/**
 * One button in the header of every screen that shows the language in use,
 * EN or BM, and turns into the other on a tap (FR22). The words change in
 * place: the page, the cart and anything typed stay. The old word slides up
 * and out while the new one rises in, moving only by transform and opacity
 * (NFR02); with reduced motion they simply swap.
 */
export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  const calm = useCalmMotion();
  const next = other[language];
  const move = { duration: duration.tap, ease: ease.out };
  return (
    <button
      type="button"
      className={styles.switch}
      lang={language}
      // The visible word leads the name, so "click EN" or "click BM" works by voice (WCAG 2.5.3).
      aria-label={`${t(short[language])}, ${t(name[language])}. ${t('language.switchTo', { language: t(name[next]) })}`}
      onClick={() => setLanguage(next)}
    >
      <span className={styles.window} aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={language}
            className={styles.word}
            initial={calm ? { opacity: 0 } : { y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={calm ? { opacity: 0, transition: { duration: 0 } } : { y: '-100%', opacity: 0 }}
            transition={calm ? { duration: 0 } : move}
          >
            {t(short[language])}
          </motion.span>
        </AnimatePresence>
      </span>
    </button>
  );
}
