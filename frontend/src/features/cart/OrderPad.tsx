import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { animate, AnimatePresence, motion, useIsPresent } from 'motion/react';
import { PriceLine } from '../../components/PriceLine';
import { useT } from '../../i18n';
import { formatSen } from '../../lib/money';
import { duration, ease, useCalmMotion, usePinLeaving } from '../../motion';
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
  const pad = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  usePinLeaving(list);
  useClosingUp(pad, lines.map((line) => line.id).join());
  return (
    <div ref={pad} className={carbon ? `${styles.pad} ${styles.carbon}` : styles.pad}>
      <div className={styles.paper} data-paper="" aria-hidden="true" />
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
        <ul ref={list} className={styles.lines} aria-label={label}>
          <AnimatePresence initial={false}>
            {lines.map((line) => (
              <Row key={line.id}>
                <Written line={line} />
              </Row>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {children && (
        <div className={styles.money} data-slides="">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * When a dish is written or taken off, everything under it slides to its new
 * place and the paper grows or shrinks with it, in place of jumping. Only
 * transforms move (NFR02); with reduced motion the new layout just shows.
 */
function useClosingUp(pad: RefObject<HTMLDivElement | null>, written: string) {
  const calm = useCalmMotion();
  const last = useRef<{ written: string; height: number; tops: Map<Element, number> }>(null);
  // Every render, because a note or a new language also changes where things are.
  useLayoutEffect(() => {
    const el = pad.current;
    if (!el) return;
    const before = last.current;
    const parts = [...el.querySelectorAll<HTMLElement>('[data-slides]:not([inert])')];
    // Offsets ignore transforms and scrolling, so a move still running doesn't disturb them.
    const now = { written, height: el.offsetHeight, tops: new Map(parts.map((part) => [part, topIn(el, part)])) };
    last.current = now;
    if (calm || !before || before.written === written || before.height === 0 || now.height === 0) return;
    const timing = { duration: duration.quick, ease: ease.out };
    for (const [part, top] of now.tops) {
      const was = before.tops.get(part);
      if (was !== undefined && was !== top) animate(part, { y: [was - top, 0] }, timing);
    }
    const paper = el.querySelector('[data-paper]');
    if (paper) animate(paper, { scaleY: [before.height / now.height, 1] }, timing);
  });
}

function topIn(box: HTMLElement, part: HTMLElement): number {
  let top = 0;
  for (let el: Element | null = part; el instanceof HTMLElement && el !== box; el = el.offsetParent)
    top += el.offsetTop;
  return top;
}

/** One dish. Taken off, it fades where it was while the dishes under it close the gap. */
function Row({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return (
    <motion.li
      data-slides=""
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: duration.tap, ease: ease.out }}
      aria-hidden={present ? undefined : true}
      inert={!present}
    >
      {children}
    </motion.li>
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
