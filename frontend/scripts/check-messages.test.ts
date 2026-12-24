import { describe, expect, it } from 'vitest';
// @ts-expect-error the check is a plain Node script with no type declarations
import { checkMessages } from './check-messages.mjs';

const check = checkMessages as (en: Record<string, string>, ms: Record<string, string>) => string[];

describe('UT-WEB-03 message file check (NFR14)', () => {
  it('passes two tables with the same keys, text and placeholders', () => {
    expect(check({ a: 'Hi {name}' }, { a: 'Hai {name}' })).toEqual([]);
  });

  it('names a key that is only in English', () => {
    expect(check({ a: 'A', b: 'B' }, { a: 'A' })).toEqual(['messages.ms.json is missing "b"']);
  });

  it('names a key that is only in Malay', () => {
    expect(check({ a: 'A' }, { a: 'A', c: 'C' })).toEqual(['messages.en.json is missing "c"']);
  });

  it('names a value that is empty or only spaces', () => {
    expect(check({ a: 'A' }, { a: '   ' })).toEqual(['messages.ms.json has no text for "a"']);
  });

  it('names placeholders that differ between the languages', () => {
    expect(check({ a: '{count} stalls' }, { a: '{n} gerai' })).toEqual([
      '"a" uses {count} in English but {n} in Malay',
    ]);
  });
});
