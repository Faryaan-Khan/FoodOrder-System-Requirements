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

/** Minus, a number, plus. */
export function Stepper({ value, min, max, onChange, less, more, label }: Props) {
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <span aria-hidden="true">−</span>
      </button>
      <span className={styles.value} aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
