import type { ReactNode } from 'react';
import { bareAmount } from '../lib/labels';
import styles from './PriceLine.module.css';

type Props = {
  name: ReactNode;
  sen: number;
  /** Struck-through and labelled when the stall has run out (FR13). */
  soldOut?: boolean;
  className?: string;
};

/** A dish and its price joined by a dotted leader, like a kopitiam menu board. */
export function PriceLine({ name, sen, soldOut = false, className }: Props) {
  return (
    <span className={[styles.line, soldOut ? styles.soldOut : '', className ?? ''].join(' ')}>
      <span className={styles.name}>{name}</span>
      <span className={styles.leader} aria-hidden="true" />
      <span className={styles.price}>
        {soldOut ? (
          'Habis'
        ) : (
          <>
            <span className="visually-hidden">RM </span>
            {bareAmount(sen)}
          </>
        )}
      </span>
    </span>
  );
}
