/**
 * Where each language's strings are, as a function per language. The bundle holds every file, but a module is
 * evaluated only when its function is called, so the languages nobody reads cost nothing at startup.
 *
 * `require` rather than `import()`: it is synchronous, so a language is ready in the same render that chooses it and
 * the screen never shows a key while one loads. Tests use testing/catalogueFiles.ts in its place, since only the
 * bundler resolves a `require` of a TypeScript module.
 */
import type { Catalog, Locale } from './translations';

/* eslint-disable @typescript-eslint/no-require-imports -- the point of this table is a require the bundler can defer */
export const CATALOGUES: Record<Locale, () => Catalog> = {
  en: () => (require('./catalogues/en') as typeof import('./catalogues/en')).en,
  ku: () => (require('./catalogues/ku') as typeof import('./catalogues/ku')).ku,
  ckb: () => (require('./catalogues/ckb') as typeof import('./catalogues/ckb')).ckb,
  de: () => (require('./catalogues/de') as typeof import('./catalogues/de')).de,
  es: () => (require('./catalogues/es') as typeof import('./catalogues/es')).es,
  fr: () => (require('./catalogues/fr') as typeof import('./catalogues/fr')).fr,
  nl: () => (require('./catalogues/nl') as typeof import('./catalogues/nl')).nl,
  sv: () => (require('./catalogues/sv') as typeof import('./catalogues/sv')).sv,
  tr: () => (require('./catalogues/tr') as typeof import('./catalogues/tr')).tr,
  ar: () => (require('./catalogues/ar') as typeof import('./catalogues/ar')).ar,
  fa: () => (require('./catalogues/fa') as typeof import('./catalogues/fa')).fa,
};
/* eslint-enable @typescript-eslint/no-require-imports */
