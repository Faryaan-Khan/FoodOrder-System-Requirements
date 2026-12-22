import { motion } from 'motion/react';
import { duration, ease, useCalmMotion } from '../motion';
import styles from './Plate.module.css';

type Props = {
  name: string;
  imageUrl: string | null;
  size: 'row' | 'header';
  /** Shared between the stall row and the stall header, so the plate grows from one into the other. */
  layoutId?: string;
};

/** Up to two initials from a stall name: "Kak Nor's Nasi Lemak" -> "KN". */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/**
 * The stall's enamel plate with a green rim: its photo, or its initials in
 * kopi brown when it has none. Never a stock picture or a cuisine icon.
 */
export function Plate({ name, imageUrl, size, layoutId }: Props) {
  const calm = useCalmMotion();
  return (
    <motion.span
      className={`${styles.plate} ${styles[size]}`}
      layoutId={calm ? undefined : layoutId}
      // One plate makes the move: the one it leaves is hidden, not cross-faded.
      layoutCrossfade={false}
      transition={{ duration: duration.route, ease: ease.inOut }}
      aria-hidden="true"
    >
      {imageUrl ? <img src={imageUrl} alt="" className={styles.photo} /> : <span>{initials(name)}</span>}
    </motion.span>
  );
}
