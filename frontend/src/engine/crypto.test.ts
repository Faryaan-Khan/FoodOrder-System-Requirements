// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ITERATIONS, hashPassword, needsRehash, verifyPassword } from './crypto';

// Low iteration count keeps the suite fast; the format and logic are the same.
const FAST = 1_000;

describe('UT-AUTH-02 password hashing', () => {
  it('uses the contract iteration count by default', () => {
    expect(DEFAULT_ITERATIONS).toBe(310_000);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('nasi lemak 123', FAST);
    expect(stored).toMatch(/^pbkdf2-sha256\$1000\$[\w-]{22}\$[\w-]{43}$/);
    await expect(verifyPassword('nasi lemak 123', stored)).resolves.toBe(true);
    await expect(verifyPassword('nasi lemak 124', stored)).resolves.toBe(false);
  });

  it('salts every hash differently', async () => {
    const [a, b] = await Promise.all([hashPassword('same', FAST), hashPassword('same', FAST)]);
    expect(a).not.toBe(b);
  });

  it('treats composed and decomposed accents as the same password', async () => {
    const stored = await hashPassword('kopi\u00e9', FAST);
    await expect(verifyPassword('kopie\u0301', stored)).resolves.toBe(true);
  });

  it('rejects malformed stored values instead of throwing', async () => {
    await expect(verifyPassword('x', 'plain-text')).resolves.toBe(false);
    await expect(verifyPassword('x', 'pbkdf2-sha256$abc$salt$hash')).resolves.toBe(false);
  });

  it('flags hashes below the current iteration count', async () => {
    const stored = await hashPassword('x', FAST);
    expect(needsRehash(stored)).toBe(true);
    expect(needsRehash(stored, FAST)).toBe(false);
  });
});
