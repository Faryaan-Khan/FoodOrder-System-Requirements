import styles from './HandTag.module.css';

type Word = 'Tutup' | 'Habis' | 'Baru' | 'Siap';

/**
 * A word written at the stall in ballpoint: Tutup (closed), Habis (sold out),
 * Baru (new) or Siap (done). It is always followed by the same thing in plain English,
 * so screen readers skip the handwriting.
 */
export function HandTag({ word }: { word: Word }) {
  return (
    <span className={styles.tag} aria-hidden="true">
      {word}
    </span>
  );
}
