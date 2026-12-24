import { useState, type FormEvent } from 'react';
import type { Address, AddressInput } from '../../engine/contract';
import { Field } from '../../components/Field';
import form from '../../components/Form.module.css';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { formErrors, noErrors, type FormErrors } from '../../lib/formErrors';
import { useT } from '../../i18n';
import styles from './AddressBook.module.css';

/** Adds or edits one delivery address (FR11), in the address book and at checkout. */
export function AddressForm({
  title,
  address,
  firstOne = false,
  onSave,
  onCancel,
}: {
  title: string;
  address?: Address;
  firstOne?: boolean;
  onSave: (input: AddressInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const formRef = useFocusFirstError(errors);
  const [busy, setBusy] = useState(false);
  const t = useT();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    setBusy(true);
    setErrors(noErrors);
    try {
      await onSave({
        label: text('label'),
        line1: text('line1'),
        line2: text('line2') || null,
        postcode: text('postcode'),
        city: text('city'),
        make_default: data.get('make_default') === 'on',
      });
    } catch (error) {
      setErrors(formErrors(error, t));
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} className={form.form} onSubmit={submit} noValidate aria-label={title}>
      <h2 className={styles.formTitle}>{title}</h2>
      {errors.form && (
        <p role="alert" className={form.problem}>
          {errors.form}
        </p>
      )}
      <Field
        label={t('addr.fieldLabel')}
        name="label"
        hint={t('addr.fieldLabelHint')}
        defaultValue={address?.label}
        required
        error={errors.fields.label}
      />
      <Field
        label={t('addr.line1')}
        name="line1"
        autoComplete="address-line1"
        defaultValue={address?.line1}
        required
        error={errors.fields.line1}
      />
      <Field
        label={t('addr.line2')}
        name="line2"
        autoComplete="address-line2"
        hint={t('addr.line2Hint')}
        defaultValue={address?.line2 ?? ''}
        error={errors.fields.line2}
      />
      <div className={styles.postcode}>
        <Field
          label={t('addr.postcode')}
          name="postcode"
          autoComplete="postal-code"
          inputMode="numeric"
          maxLength={5}
          defaultValue={address?.postcode}
          required
          error={errors.fields.postcode}
        />
      </div>
      <Field
        label={t('addr.city')}
        name="city"
        autoComplete="address-level2"
        defaultValue={address?.city}
        required
        error={errors.fields.city}
      />
      {!firstOne && !address?.is_default && (
        <label className={form.checkbox}>
          <input type="checkbox" name="make_default" />
          {t('addr.useDefault')}
        </label>
      )}
      <div className={form.actions}>
        <button type="submit" className={form.primary} disabled={busy}>
          {busy ? t('addr.saving') : t('addr.save')}
        </button>
        <button type="button" className={form.text} onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}
