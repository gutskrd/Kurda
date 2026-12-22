import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_LOCALE, figureDigits, localeDir, numberText, plusFirst, type AppLocale } from '@kurda/shared';
import type { Catalogue, MessageKey } from './en';
import { LOCALE_STORAGE_KEY, isSlice, loadCatalogue, readyCatalogue, resolveLocale, wholeCatalogue } from './catalogues';

/** A message lookup, as `useT` returns; modules without React take one as a parameter. */
export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

interface I18n {
  locale: AppLocale;
  /** Look up a message, falling back to English, then to the key itself. */
  t: Translate;
  /** Remember a choice locally. Persisting it to an account is the caller's job. */
  setLocale: (next: AppLocale) => void;
  /**
   * While the front page draws from its slice of the language (catalogues.ts), fetches the rest and draws from it;
   * resolves once it does, the same promise each time. Null once the whole catalogue is drawn from (heldLocation.ts).
   */
  wholeText: (() => Promise<void>) | null;
}

const Ctx = createContext<I18n | null>(null);

/** The whole context; throws outside a provider, since a `setLocale` that silently does nothing is worse. */
export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

/**
 * Just the lookup, which falls back to English without a provider. Leaf primitives such as `Loading` and `ErrorState`
 * use it, and an error boundary above the provider must be able to render them.
 */
export function useT(): I18n['t'] {
  const ctx = useContext(Ctx);
  return ctx ? ctx.t : englishOnly;
}

/**
 * A lookup over one catalogue, falling back to English where it has been fetched and then to the key itself, so a
 * missing one is obvious. Exported for code outside React, such as tests reading real catalogue text. Given the
 * catalogue's language, a number is written in its digits (Soranî's own, a German decimal comma), ungrouped so a year
 * or a count reads as before.
 */
export function translator(catalogue: Catalogue, locale?: AppLocale): I18n['t'] {
  const digits = locale ? plainDigits(locale) : String;
  const signed = plusFirst(locale ?? DEFAULT_LOCALE);
  return (key, vars) => {
    const template = catalogue[key] ?? readyCatalogue('en')?.[key] ?? key;
    if (!vars) return signed(template);
    return signed(
      template.replace(/\{(\w+)\}/g, (whole, name: string) => {
        if (!(name in vars)) return whole;
        const value = vars[name];
        return typeof value === 'number' ? digits(value) : String(value);
      }),
    );
  };
}

function plainDigits(locale: AppLocale): (n: number) => string {
  return (n) => numberText(n, locale, { useGrouping: false, maximumFractionDigits: 20 });
}

/** What `useT` answers with outside a provider: English, or the reader's own language while English is not here. */
export const englishOnly: I18n['t'] = (key, vars) => translator(readyCatalogue('en') ?? readyCatalogue(resolveLocale()) ?? {})(key, vars);

/**
 * The current language, for `Intl` and `toLocale*` formatting such as month names and clocks. Like `useT`, it works
 * without a provider.
 */
export function useLocale(): AppLocale {
  return useContext(Ctx)?.locale ?? DEFAULT_LOCALE;
}

/** Writes a count or a finished figure (a clock, "3/10", "40%") in the reader's digits; words from `t` are written so already. */
export function useDigits(): (figure: number | string) => string {
  const locale = useLocale();
  return useMemo(() => figureDigits(locale), [locale]);
}

/** The app's name, never translated. */
export const APP_NAME = 'Hevalo';

/**
 * The interface language: this device's last choice, else the browser's language, else English, with the account's
 * choice applied by `AccountLocale`. Catalogues are fetched (catalogues.ts), and a language chosen in Settings shows
 * once it has arrived.
 */
export function I18nProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [locale, setLocaleState] = useState<AppLocale>(resolveLocale);
  const [catalogue, setCatalogue] = useState<Catalogue>(() => readyCatalogue(resolveLocale()) ?? readyCatalogue('en') ?? {});

  // The rest of a language drawn from its front-page slice, fetched once per language.
  const rest = useRef<{ locale: AppLocale; promise: Promise<void> } | null>(null);
  const fetchRest = useCallback((): Promise<void> => {
    if (rest.current?.locale === locale) return rest.current.promise;
    const promise: Promise<void> = loadCatalogue(locale).then((next) => {
      if (rest.current?.promise === promise) setCatalogue(next);
    });
    rest.current = { locale, promise };
    return promise;
  }, [locale]);

  /**
   * Keeps the catalogue in step with the choice: synchronous when already loaded, as on first render after `main.tsx`
   * preloads it, and awaited after a change in Settings. The front page's slice is drawn first, and the rest fetched
   * once the page has loaded and the browser is idle, so it never competes with the page's own first download.
   */
  useEffect(() => {
    const whole = wholeCatalogue(locale);
    if (whole) {
      setCatalogue(whole);
      return;
    }
    const slice = readyCatalogue(locale);
    if (slice) {
      setCatalogue(slice);
      // A visitor saving data, or on a slow connection, fetches the rest only on leaving the front page (heldLocation.ts).
      return sparingData() ? undefined : afterLoad(() => void fetchRest());
    }
    let cancelled = false;
    void loadCatalogue(locale).then((next) => {
      if (!cancelled) setCatalogue(next);
    });
    return () => {
      cancelled = true;
    };
  }, [locale, fetchRest]);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // it still applies for this session; only the memory of it is lost
    }
  }, []);

  /*
   * Sets the document's `lang` (screen reader voice, hyphenation), `dir` (right-to-left scripts) and translated meta
   * description. Inside the app the title is just the app's name; public pages set their own title and description
   * through `usePageMeta`, which goes through this effect because a parent's effects run after its children's.
   */
  const [page, setPage] = useState<PageMeta | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = localeDir(locale);

    document.title = page?.title ?? APP_NAME;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', page?.description ?? translator(catalogue)('app.description'));
  }, [locale, catalogue, page]);

  const partial = isSlice(catalogue);
  const value = useMemo<I18n>(
    () => ({ locale, setLocale, t: translator(catalogue, locale), wholeText: partial ? fetchRest : null }),
    [locale, catalogue, setLocale, partial, fetchRest],
  );

  return (
    <Ctx.Provider value={value}>
      <PageMetaCtx.Provider value={setPage}>{children}</PageMetaCtx.Provider>
    </Ctx.Provider>
  );
}

/** Whether the visitor asked to save data or is on a slow connection, as the front page's own scenes judge it. */
function sparingData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData) || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '');
}

/** Runs `then` once the page has loaded and the browser is idle; returns the way to call it off. */
function afterLoad(then: () => void): () => void {
  let idle = 0;
  let timer = 0;
  const go = (): void => {
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(then, { timeout: 2000 });
    else timer = window.setTimeout(then, 0);
  };
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
  return () => {
    window.removeEventListener('load', go);
    if (idle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
    window.clearTimeout(timer);
  };
}

interface PageMeta {
  title: string;
  description: string;
}

/** How a page hands the provider its own title; a no-op outside a provider. */
const PageMetaCtx = createContext<(meta: PageMeta | null) => void>(() => undefined);

/** A public page's own title and description while it is on screen; pass translated strings. */
export function usePageMeta(title: string, description: string): void {
  const setPage = useContext(PageMetaCtx);
  useEffect(() => {
    setPage({ title, description });
    return () => setPage(null);
  }, [setPage, title, description]);
}
