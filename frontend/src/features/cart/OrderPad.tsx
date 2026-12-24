import type { ReactNode } from 'react';
import { PriceLine } from '../../components/PriceLine';
import { useT } from '../../i18n';
import { formatSen } from '../../lib/money';
import styles from './OrderPad.module.css';

export type PadLine = {
  id: string;
  name: string;
  options: string[];
  quantity: number;
  total: number;
  note?: string | null;
  /** A line that can't be ordered any more shows why instead of its price. */
  problem?: ReactNode;
  controls?: ReactNode;
};

type Totals = { subtotal_sen: number; delivery_fee_sen: number; service_fee_sen: number; total_sen: number };

/**
 * The stall's order pad: ruled paper with the order written on it in
 * ballpoint and the money in print. `carbon` is the blue copy that stays once
 * the top sheet is torn off.
 */
export function OrderPad({
  title,
  titleId,
  stallName,
  lines,
  label,
  carbon = false,
  children,
}: {
  title: ReactNode;
  titleId: string;
  stallName?: string;
  lines: PadLine[];
  /** Names the list of dishes for screen readers. */
  label: string;
  carbon?: boolean;
  /** The money, under the written lines. */
  children?: ReactNode;
}) {
  return (
    <div className={carbon ? `${styles.pad} ${styles.carbon}` : styles.pad}>
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title} tabIndex={-1}>
          {title}
        </h2>
        {stallName && (
          <p className={styles.stall} translate="no">
            {stallName}
          </p>
        )}
      </div>
      {lines.length > 0 && (
        <ul className={styles.lines} aria-label={label}>
          {lines.map((line) => (
            <li key={line.id}>
              <Written line={line} />
            </li>
          ))}
        </ul>
      )}
      {children && <div className={styles.money}>{children}</div>}
    </div>
  );
}

function Written({ line }: { line: PadLine }) {
  const t = useT();
  return (
    <>
      <div className={styles.dish}>
        <p className={styles.written} translate="no">
          {line.quantity} {line.name}
        </p>
        {line.problem ? null : <span className={styles.price}>{formatSen(line.total)}</span>}
      </div>
      {line.options.length > 0 && (
        <p className={styles.options} translate="no">
          {line.options.join(', ')}
        </p>
      )}
      {line.note && <p className={styles.options}>{t('cart.noteLine', { note: line.note })}</p>}
      {line.problem && <p className={styles.problem}>{line.problem}</p>}
      {line.controls}
    </>
  );
}

/** Subtotal, both fees and the total, as the engine worked them out (FR05). */
export function PadTotals({ totals }: { totals: Totals }) {
  const t = useT();
  return (
    <>
      <PriceLine name={t('cart.subtotal')} sen={totals.subtotal_sen} />
      <PriceLine name={t('cart.deliveryFee')} sen={totals.delivery_fee_sen} />
      <PriceLine name={t('cart.serviceFee')} sen={totals.service_fee_sen} />
      <PriceLine name={t('cart.total')} sen={totals.total_sen} className={styles.total} />
    </>
  );
}
