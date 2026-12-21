import { describe, expect, it } from 'vitest';
import { formatSen } from './money';

describe('UT-CORE-09 formatSen (NFR10)', () => {
  it.each([
    [0, 'RM 0.00'],
    [5, 'RM 0.05'],
    [50, 'RM 0.50'],
    [1290, 'RM 12.90'],
    [99_999, 'RM 999.99'],
    [1_234_500, 'RM 12,345.00'],
  ])('%i sen is %s', (sen, text) => {
    expect(formatSen(sen)).toBe(text);
  });
});
