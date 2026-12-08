import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { interpolate, isRTL, plainDigits } from './format.js';
import { deviceLocale, getSavedLocale, setSavedLocale } from './localePref.js';
import { catalogue, type Locale, type TranslationKey } from './translations.js';
import { ArabicScript } from '../theme/Text';

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  rtl: boolean;
  /** Translate a key with optional `{name}` interpolation. */
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * App-wide language: the saved choice, else the device locale mapped to a supported language, else English. `t`
 * falls back through English to the key, so a partly translated catalogue never shows blanks. A language's strings
 * are read in the render that chooses it (`catalogue` is synchronous), so no screen shows a key while one loads.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    let active = true;
    void getSavedLocale().then((saved) => {
      if (active) setLocaleState(saved ?? deviceLocale());
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    void setSavedLocale(next);
  }, []);

  const t = useMemo(() => {
    const own = catalogue(locale);
    const english = catalogue('en');
    const digits = plainDigits(locale);
    return (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(own[key] ?? english[key] ?? key, vars, digits);
  }, [locale]);

  const value = useMemo<I18nValue>(() => ({ locale, setLocale, rtl: isRTL(locale), t }), [locale, setLocale, t]);

  // The right-to-left languages here are the Arabic-script ones, which every Text sets larger.
  return (
    <I18nContext.Provider value={value}>
      <ArabicScript.Provider value={value.rtl}>{children}</ArabicScript.Provider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
