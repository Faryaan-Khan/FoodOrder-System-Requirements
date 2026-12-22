import { afterEach, describe, expect, it, vi } from 'vitest';
import en from './messages.en.json';
import ms from './messages.ms.json';
import { initialLanguage, translate } from './I18nProvider';

afterEach(() => {
  localStorage.removeItem('fos:language');
  vi.unstubAllGlobals();
});

const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('CT-I18N-01 message files (NFR14)', () => {
  it('hold the same keys in English and Bahasa Melayu', () => {
    expect(Object.keys(ms).sort()).toEqual(Object.keys(en).sort());
  });

  it('fill every key with text and keep the same placeholders', () => {
    for (const [key, text] of Object.entries(en)) {
      const malay = (ms as Record<string, string>)[key]!;
      expect(text.trim(), key).not.toBe('');
      expect(malay.trim(), key).not.toBe('');
      expect(holes(malay), key).toEqual(holes(text));
    }
  });
});

describe('translate (FR22)', () => {
  it('fills placeholders and picks the one or other form by count', () => {
    expect(translate('en', 'home.openCount', { count: 1 })).toBe('1 stall is open.');
    expect(translate('en', 'home.openCount', { count: 3 })).toBe('3 stalls are open.');
    expect(translate('ms', 'home.openCount', { count: 3 })).toBe('3 gerai dibuka.');
    expect(translate('ms', 'status.opens', { time: '7:00 PG' })).toBe('Buka pukul 7:00 PG');
  });
});

describe('first visit (FR22)', () => {
  it('follows a Malay browser and falls back to English for any other language', () => {
    vi.stubGlobal('navigator', { languages: ['ms-MY', 'en'], language: 'ms-MY' });
    expect(initialLanguage()).toBe('ms');
    vi.stubGlobal('navigator', { languages: ['zh-CN'], language: 'zh-CN' });
    expect(initialLanguage()).toBe('en');
  });

  it('keeps a choice made on this device over the browser language', () => {
    vi.stubGlobal('navigator', { languages: ['en-GB'], language: 'en-GB' });
    localStorage.setItem('fos:language', 'ms');
    expect(initialLanguage()).toBe('ms');
  });
});
