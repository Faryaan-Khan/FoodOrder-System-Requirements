import styles from './HandTag.module.css';

type Word = 'Tutup' | 'Habis' | 'Baru' | 'Siap';

/**
 * A word written at the stall in ballpoint: Tutup (closed), Habis (sold out),
 * Baru (new) or Siap (done). It stays in Malay in both languages, as the
 * stall wrote it, and is always followed by the same thing in plain words in
 * the chosen language, so screen readers skip the handwriting.
 */
export function HandTag({ word }: { word: Word }) {
  return (
    // Kept in Malay in both languages, as the stall wrote it (his choice, FR22), so it is marked not to translate.
    <span className={styles.tag} aria-hidden="true" lang="ms" translate="no">
      {word}
    </span>
  );
}
