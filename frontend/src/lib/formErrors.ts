import { isEngineError, type EngineErrorResponse } from '../engine/host';
import type { MessageKey, Translate } from '../i18n';

/** What a form shows after a refused engine call: one line for the form, one per field. */
export type FormErrors = { form?: string; fields: Record<string, string> };

export const noErrors: FormErrors = { fields: {} };

/**
 * Plain words for each field the engine can refuse. The engine says which
 * field failed; the view says how to fix it, the same way on every form.
 */
const FIELD_HELP: Record<string, MessageKey> = {
  name: 'help.name',
  email: 'help.email',
  password: 'help.password',
  new_password: 'help.new_password',
  label: 'help.label',
  line1: 'help.line1',
  postcode: 'help.postcode',
  city: 'help.city',
  line2: 'help.line2',
};

/** Form lines for engine refusals, in the chosen language; anything else shows the engine's own words. */
const CODE_MESSAGE: Record<string, MessageKey> = {
  unauthenticated: 'error.unauthenticated',
  forbidden: 'error.forbidden',
  not_found: 'error.not_found',
  invalid_credentials: 'error.invalid_credentials',
  offline: 'error.offline',
  storage_failure: 'error.storage_failure',
  internal: 'error.internal',
  version_conflict: 'error.version_conflict',
  email_taken: 'error.email_taken',
  item_unavailable: 'error.item_unavailable',
  stall_closed: 'error.stall_closed',
  option_rules_violated: 'error.option_rules_violated',
  quantity_out_of_range: 'error.quantity_out_of_range',
};

/**
 * Turns a refused engine call into form errors. `overrides` maps a field or
 * an error code to the words this form uses instead. Anything that isn't an
 * engine error is rethrown.
 */
export function formErrors(
  error: unknown,
  t: Translate,
  overrides: Partial<Record<string, MessageKey>> = {},
): FormErrors {
  if (!isEngineError(error)) throw error;
  const e: EngineErrorResponse = error;
  const fields: Record<string, string> = {};
  for (const f of e.field_errors ?? []) {
    const key = overrides[f.field] ?? FIELD_HELP[f.field];
    fields[f.field] = key ? t(key) : f.message;
  }
  const key = overrides[e.code] ?? (Object.keys(fields).length > 0 ? 'form.checkFields' : CODE_MESSAGE[e.code]);
  return { form: key ? t(key) : e.message, fields };
}
