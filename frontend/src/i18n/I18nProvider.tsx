import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { messages, type Language, type MessageKey } from './messages';

/**
 * The app's language (FR22, NFR14). English or Bahasa Melayu, switched from
 * every screen without a reload. The choice is kept on this device; a first
 * visit follows the browser's language. Names that stalls type in (stalls,
 * dishes, cuisines) are shown as entered.
 */
const STORAGE_KEY = 'fos:language';

export type Vars = Record<string, string | number>;
export type Translate = (key: MessageKey, vars?: Vars) => string;

type I18n = {
  language: Language;
  /** BCP 47 tag for dates and the page's lang attribute. */
  locale: 'en-MY' | 'ms-MY';
  setLanguage: (language: Language) => void;
  t: Translate;
};

export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ms') return saved;
  } catch {
    /* storage blocked: fall back to the browser's language */
  }
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  return preferred[0]?.toLowerCase().startsWith('ms') ? 'ms' : 'en';
}

/** Fills {name} placeholders. A `count` var picks the ".one" or ".other" form when the key has them. */
export function translate(language: Language, key: MessageKey, vars?: Vars): string {
  const table = messages[language] as Record<string, string>;
  let text = table[key];
  if (vars && typeof vars.count === 'number') {
    const form = vars.count === 1 ? 'one' : 'other';
    text = table[`${key}.${form}`] ?? text;
  }
  if (text === undefined) text = key;
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text;
}

const Context = createContext<I18n | null>(null);

export function I18nProvider({ children, language: forced }: { children: ReactNode; language?: Language }) {
  const [language, setState] = useState<Language>(() => forced ?? initialLanguage());
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    setState(next);
  }, []);

  const t = useCallback<Translate>((key, vars) => translate(language, key, vars), [language]);
  const value = useMemo(() => ({ language, locale, setLanguage, t }), [language, locale, setLanguage, t]) as I18n;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The current language and its translate function. Outside a provider it is English, for tests and tools. */
export function useI18n(): I18n {
  return (
    useContext(Context) ?? {
      language: 'en',
      locale: 'en-MY',
      setLanguage: () => {},
      t: (key, vars) => translate('en', key, vars),
    }
  );
}

export const useT = (): Translate => useI18n().t;
