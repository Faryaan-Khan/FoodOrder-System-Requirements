import type { FosCore } from '../../engine/contract';
import { loadCore } from '../../engine/loadCore';

export type CardInput = { number: string; expiry: string; cvv: string };
export type CardField = keyof CardInput;

type Checks = Pick<FosCore, 'luhn_valid' | 'card_expiry_valid'>;
let core: Promise<Checks> | undefined;

/**
 * The card rules from the Rust core, loaded on this page and not reached
 * through the engine worker, so card details never leave the form (FR09,
 * NFR04). Loaded the first time someone picks card; a failed load is tried again.
 */
export function loadCardChecks(): Promise<Checks> {
  core ??= loadCore().catch((error: unknown) => {
    core = undefined;
    throw error;
  });
  return core;
}

/** The fields that don't look like a card, in the order they are shown. Format only: no card is charged. */
export async function badCardFields({ number, expiry, cvv }: CardInput, now = new Date()): Promise<CardField[]> {
  const checks = await loadCardChecks();
  const [, month, year] = /^\s*(\d{1,2})\s*\/\s*(\d{2}|\d{4})\s*$/.exec(expiry) ?? [];
  const bad: CardField[] = [];
  if (!checks.luhn_valid(number)) bad.push('number');
  if (!month || !year || !checks.card_expiry_valid(Number(month), Number(year), now.toISOString())) bad.push('expiry');
  if (!/^\d{3,4}$/.test(cvv.trim())) bad.push('cvv');
  return bad;
}
