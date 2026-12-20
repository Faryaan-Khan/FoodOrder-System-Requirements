import { describe, expect, it } from 'vitest';
import { formatSen } from './money';

describe('formatSen', () => {
  it.each([
    [0, 'RM 0.00'],
    [50, 'RM 0.50'],
    [1250, 'RM 12.50'],
    [99_999, 'RM 999.99'],
    [1_234_500, 'RM 12,345.00'],
  ])('%i sen is %s', (sen, text) => {
    expect(formatSen(sen)).toBe(text);
  });
});
