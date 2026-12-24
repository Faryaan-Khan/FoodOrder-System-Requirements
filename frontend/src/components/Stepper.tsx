import { useState } from 'react';
import { motion } from 'motion/react';
import { duration, ease, useCalmMotion } from '../motion';
import styles from './Stepper.module.css';

type Props = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** What each button does, read out by screen readers: "One more Teh tarik". */
  less: string;
  more: string;
  /** The number with its meaning, for screen readers. */
  label: string;
};

/** Minus, a number, plus. The new number comes in from the side of the button that was pressed. */
export function Stepper({ value, min, max, onChange, less, more, label }: Props) {
  const calm = useCalmMotion();
  const [shown, setShown] = useState({ value, up: true, changed: false });
  if (shown.value !== value) setShown({ value, up: value > shown.value, changed: true });
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <span aria-hidden="true">−</span>
      </button>
      <span className={styles.value} aria-live="polite">
        <motion.span
          key={value}
          className={styles.number}
          initial={shown.changed && !calm ? { y: shown.up ? 8 : -8, opacity: 0 } : false}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: duration.quick, ease: ease.out }}
        >
          {value}
        </motion.span>
      </span>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
