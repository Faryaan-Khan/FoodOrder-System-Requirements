import { useEffect, useRef } from 'react';
import type { FormErrors } from '../lib/formErrors';

/**
 * After a refused submit, moves focus to the first field marked invalid, so
 * keyboard and screen reader users land where the fix is. Attach the returned
 * ref to the form.
 */
export function useFocusFirstError(errors: FormErrors) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (Object.keys(errors.fields).length === 0) return;
    ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
  return ref;
}
