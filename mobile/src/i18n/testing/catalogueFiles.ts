/**
 * The catalogue table for tests, every language imported up front. Node cannot resolve the phone's `require` of a
 * TypeScript module, so src/testing/setup.ts puts this in place of i18n/catalogueFiles.ts for every test.
 */
import type { Catalog, Locale } from '../translations';
import { ar } from '../catalogues/ar';
import { ckb } from '../catalogues/ckb';
import { de } from '../catalogues/de';
import { en } from '../catalogues/en';
import { es } from '../catalogues/es';
import { fa } from '../catalogues/fa';
import { fr } from '../catalogues/fr';
import { ku } from '../catalogues/ku';
import { nl } from '../catalogues/nl';
import { sv } from '../catalogues/sv';
import { tr } from '../catalogues/tr';

const ALL: Record<Locale, Catalog> = { en, ku, ckb, de, es, fr, nl, sv, tr, ar, fa };

export const CATALOGUES = Object.fromEntries(Object.entries(ALL).map(([locale, catalog]) => [locale, () => catalog])) as Record<Locale, () => Catalog>;
