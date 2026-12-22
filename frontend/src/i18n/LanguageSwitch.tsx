import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ease, useCalmMotion } from '../motion';
import { useI18n } from './I18nProvider';
import type { Language } from './messages';
import styles from './LanguageSwitch.module.css';

const other: Record<Language, Language> = { en: 'ms', ms: 'en' };
const short = { en: 'language.en', ms: 'language.ms' } as const;
const name = { en: 'language.enName', ms: 'language.msName' } as const;
/** The letters' slide, from the spec: 8px and 180ms, transform and opacity only (NFR02). */
const SLIDE_PX = 8;
const SLIDE_S = 0.18;

/**
 * One button in the header of every screen (FR22). It shows the language you
 * are reading in, EN or BM, and turns into the other when pressed. The words
 * change in place: the page, the cart and anything typed stay. The old letters
 * slide up and fade while the new ones rise in; with reduced motion they swap.
 * A plain button, not a toggle: it does one thing each press.
 */
export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  const calm = useCalmMotion();
  const hintId = useId();
  const next = other[language];
  // Said once after a switch, not on the first load.
  const [said, setSaid] = useState('');
  const switched = useRef(false);
  useEffect(() => {
    if (switched.current) setSaid(t(name[language]));
  }, [language, t]);

  return (
    <>
      <button
        type="button"
        className={styles.switch}
        // The visible letters lead the name, so "click BM" works by voice (WCAG 2.5.3).
        aria-label={`${t(short[language])}, ${t(name[language])}`}
        aria-describedby={hintId}
        title={t('language.switchTo', { language: t(name[next]) })}
        onClick={() => {
          switched.current = true;
          setLanguage(next);
        }}
      >
        <span className={styles.window} aria-hidden="true">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={language}
              lang={language}
              className={styles.word}
              initial={calm ? false : { y: SLIDE_PX, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={calm ? { opacity: 0, transition: { duration: 0 } } : { y: -SLIDE_PX, opacity: 0 }}
              transition={calm ? { duration: 0 } : { duration: SLIDE_S, ease: ease.out }}
            >
              {t(short[language])}
            </motion.span>
          </AnimatePresence>
        </span>
      </button>
      <span id={hintId} hidden>
        {t('language.switchTo', { language: t(name[next]) })}
      </span>
      <span className="visually-hidden" aria-live="polite">
        {said}
      </span>
    </>
  );
}
