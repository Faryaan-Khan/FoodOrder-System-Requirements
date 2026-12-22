import { useT } from '../i18n';
import styles from './HandTag.module.css';

type Word = 'Tutup' | 'Habis' | 'Baru' | 'Siap';

/**
 * A word written at the stall in ballpoint: Tutup (closed), Habis (sold out),
 * Baru (new) or Siap (done). It stays in Malay in both languages, as the
 * stall wrote it, so it is marked lang="ms" and translate="no". Screen
 * readers skip the handwriting and hear its meaning in the chosen language,
 * which follows it in a visually hidden span.
 */
export function HandTag({ word }: { word: Word }) {
  const t = useT();
  return (
    <>
      <span className={styles.tag} aria-hidden="true" lang="ms" translate="no">
        {word}
      </span>
      <span className="visually-hidden">{t(`handTag.${word}`)} </span>
    </>
  );
}
