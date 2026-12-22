import type { ReactNode } from 'react';
import { formatSen } from '../lib/money';
import styles from './PriceLine.module.css';

type Props = {
  name: ReactNode;
  sen: number;
  /** Add-ons read "+RM 1.00". */
  plus?: boolean;
  className?: string;
};

/**
 * A name and its price joined by a dotted leader, like a kopitiam menu board.
 * The price always shows RM and two decimals (NFR10); a long name wraps and
 * the price stays on its first line.
 */
export function PriceLine({ name, sen, plus = false, className }: Props) {
  return (
    <span className={`${styles.line} ${className ?? ''}`}>
      <span className={styles.name}>{name}</span>
      <span className={styles.leader} aria-hidden="true" />
      <span className={styles.price}>
        {plus ? '+' : ''}
        {formatSen(sen)}
      </span>
    </span>
  );
}
