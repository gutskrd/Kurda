import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { localeFromTag } from '@kurda/shared';
import { LOCALES, type Locale } from './translations.js';

const KEY = 'kurda_locale_v1';

function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** The device locale mapped to an offered one, else English, via Intl; only the primary subtag matters ("de-DE" → "de"). */
export function deviceLocale(): Locale {
  try {
    return localeFromTag(new Intl.DateTimeFormat().resolvedOptions().locale) ?? 'en';
  } catch {
    return 'en';
  }
}

export async function getSavedLocale(): Promise<Locale | null> {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return isLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export async function setSavedLocale(locale: Locale): Promise<void> {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, locale);
    else await SecureStore.setItemAsync(KEY, locale);
  } catch {
    // Preference persistence is a nicety; ignore failures.
  }
}
