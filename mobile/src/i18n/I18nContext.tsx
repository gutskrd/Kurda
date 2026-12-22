import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fromRight, interpolate, isRTL, plainDigits } from './format.js';
import { deviceLocale, getSavedLocale, setSavedLocale } from './localePref.js';
import { catalogue, type Locale, type TranslationKey } from './translations.js';
import { figureDigits, plusFirst } from '@kurda/shared';
import { ArabicScript, OwnDigits } from '../theme/Text';

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** The saved choice has been read, so `locale` is no longer the opening default. */
  ready: boolean;
  /** Someone chose this language on this phone, rather than it following the device. */
  chosen: boolean;
  rtl: boolean;
  /** Translate a key with optional `{name}` interpolation. */
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  /** A finished figure (a clock, "3/10", "40%") in the reader's digits. A plain number inside a Text is written so already. */
  digits: (figure: number | string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * App-wide language: the saved choice, else the device locale mapped to a supported language, else English. `t`
 * falls back through English to the key, so a partly translated catalogue never shows blanks. A language's strings
 * are read in the render that chooses it (`catalogue` is synchronous), so no screen shows a key while one loads.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');
  const [ready, setReady] = useState(false);
  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    let active = true;
    void getSavedLocale().then((saved) => {
      if (!active) return;
      setLocaleState(saved ?? deviceLocale());
      setChosen(saved !== null);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    setChosen(true);
    setReady(true);
    void setSavedLocale(next);
  }, []);

  const t = useMemo(() => {
    const own = catalogue(locale);
    const english = catalogue('en');
    const digits = plainDigits(locale);
    const signed = plusFirst(locale);
    const line = (key: TranslationKey, vars?: Record<string, string | number>) => signed(interpolate(own[key] ?? english[key] ?? key, vars, digits));
    // In a right-to-left language a line that opens on a Latin name still runs from the right.
    return isRTL(locale) ? (key: TranslationKey, vars?: Record<string, string | number>) => fromRight(line(key, vars)) : line;
  }, [locale]);

  const digits = useMemo(() => figureDigits(locale), [locale]);
  const value = useMemo<I18nValue>(() => ({ locale, setLocale, ready, chosen, rtl: isRTL(locale), t, digits }), [locale, setLocale, ready, chosen, t, digits]);

  // The right-to-left languages here are the Arabic-script ones, which every Text sets larger.
  return (
    <I18nContext.Provider value={value}>
      <ArabicScript.Provider value={value.rtl}>
        <OwnDigits.Provider value={digits}>{children}</OwnDigits.Provider>
      </ArabicScript.Provider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
