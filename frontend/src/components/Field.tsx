import { useId, useState, type InputHTMLAttributes, type Ref } from 'react';
import { useT } from '../i18n';
import styles from './Field.module.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> & {
  label: string;
  hint?: string;
  /** Shown under the field in red, and read out with it. */
  error?: string;
  ref?: Ref<HTMLInputElement>;
};

/** A labelled text field. The hint and any error are tied to the input for screen readers. */
export function Field({ label, hint, error, type = 'text', ref, ...input }: Props) {
  const id = useId();
  const t = useT();
  const [shown, setShown] = useState(false);
  const password = type === 'password';
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {hint && (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      )}
      <span className={error ? `${styles.control} ${styles.invalid}` : styles.control}>
        <input
          {...input}
          ref={ref}
          id={id}
          type={password && shown ? 'text' : type}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {password && (
          <button type="button" className={styles.reveal} onClick={() => setShown((s) => !s)}>
            {shown ? t('field.hide') : t('field.show')}
            <span className="visually-hidden"> {label.toLowerCase()}</span>
          </button>
        )}
      </span>
      {error && (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
