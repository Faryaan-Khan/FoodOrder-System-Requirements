import { isEngineError, type EngineErrorResponse } from '../engine/host';

/** What a form shows after a refused engine call: one line for the form, one per field. */
export type FormErrors = { form?: string; fields: Record<string, string> };

export const noErrors: FormErrors = { fields: {} };

/**
 * Plain words for each field the engine can refuse. The engine says which
 * field failed; the view says how to fix it, the same way on every form.
 */
const FIELD_HELP: Record<string, string> = {
  name: 'Enter your name, up to 80 characters.',
  email: 'Enter an email address, like aisyah@example.com.',
  password: 'Use at least 8 characters.',
  new_password: 'Use at least 8 characters, different from your current password.',
  label: 'Give the address a name, like Hostel or Office.',
  line1: 'Enter the street address.',
  postcode: 'Use the 5-digit postcode, like 50450.',
  city: 'Enter the town or city.',
  line2: 'Keep this line to 120 characters.',
};

/** Turns a refused engine call into form errors. Anything that isn't an engine error is rethrown. */
export function formErrors(error: unknown, overrides: Partial<Record<string, string>> = {}): FormErrors {
  if (!isEngineError(error)) throw error;
  const e: EngineErrorResponse = error;
  const fields: Record<string, string> = {};
  for (const f of e.field_errors ?? []) fields[f.field] = overrides[f.field] ?? FIELD_HELP[f.field] ?? f.message;
  const form = overrides[e.code] ?? (Object.keys(fields).length > 0 ? 'Check the fields marked below.' : e.message);
  return { form, fields };
}
