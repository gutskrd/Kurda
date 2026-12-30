/**
 * Two-letter country codes and their names, for the profile country picker and wherever a country is named. Shared so the
 * phone has the same roster. All are ISO 3166 alpha-2 except Kurdistan, which has no ISO code as it is not a state, and
 * takes the unassigned `KU`. Flag images are platform-specific, so each app keeps its own.
 */
import { COUNTRY_NAMES } from './country-names.js';

export interface Country {
  code: string;
  name: string;
}

export const COUNTRIES: readonly Country[] = [
  { code: 'AF', name: 'Afghanistan' }, { code: 'AL', name: 'Albania' }, { code: 'DZ', name: 'Algeria' },
  { code: 'AR', name: 'Argentina' }, { code: 'AM', name: 'Armenia' }, { code: 'AU', name: 'Australia' },
  { code: 'AT', name: 'Austria' }, { code: 'AZ', name: 'Azerbaijan' }, { code: 'BH', name: 'Bahrain' },
  { code: 'BD', name: 'Bangladesh' }, { code: 'BY', name: 'Belarus' }, { code: 'BE', name: 'Belgium' },
  { code: 'BO', name: 'Bolivia' }, { code: 'BA', name: 'Bosnia and Herzegovina' }, { code: 'BR', name: 'Brazil' },
  { code: 'BG', name: 'Bulgaria' }, { code: 'KH', name: 'Cambodia' }, { code: 'CM', name: 'Cameroon' },
  { code: 'CA', name: 'Canada' }, { code: 'CL', name: 'Chile' }, { code: 'CN', name: 'China' },
  { code: 'CO', name: 'Colombia' }, { code: 'CR', name: 'Costa Rica' }, { code: 'HR', name: 'Croatia' },
  { code: 'CU', name: 'Cuba' }, { code: 'CY', name: 'Cyprus' }, { code: 'CZ', name: 'Czechia' },
  { code: 'DK', name: 'Denmark' }, { code: 'EC', name: 'Ecuador' }, { code: 'EG', name: 'Egypt' },
  { code: 'EE', name: 'Estonia' }, { code: 'ET', name: 'Ethiopia' }, { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' }, { code: 'GE', name: 'Georgia' }, { code: 'DE', name: 'Germany' },
  { code: 'GH', name: 'Ghana' }, { code: 'GR', name: 'Greece' }, { code: 'GT', name: 'Guatemala' },
  { code: 'HU', name: 'Hungary' }, { code: 'IS', name: 'Iceland' }, { code: 'IN', name: 'India' },
  { code: 'ID', name: 'Indonesia' }, { code: 'IR', name: 'Iran' }, { code: 'IQ', name: 'Iraq' },
  { code: 'IE', name: 'Ireland' }, { code: 'IL', name: 'Israel' }, { code: 'IT', name: 'Italy' },
  { code: 'JP', name: 'Japan' }, { code: 'JO', name: 'Jordan' }, { code: 'KZ', name: 'Kazakhstan' },
  { code: 'KE', name: 'Kenya' }, { code: 'KU', name: 'Kurdistan' }, { code: 'KW', name: 'Kuwait' },
  { code: 'KG', name: 'Kyrgyzstan' },
  { code: 'LV', name: 'Latvia' }, { code: 'LB', name: 'Lebanon' }, { code: 'LY', name: 'Libya' },
  { code: 'LT', name: 'Lithuania' }, { code: 'LU', name: 'Luxembourg' }, { code: 'MY', name: 'Malaysia' },
  { code: 'MT', name: 'Malta' }, { code: 'MX', name: 'Mexico' }, { code: 'MD', name: 'Moldova' },
  { code: 'MA', name: 'Morocco' }, { code: 'NP', name: 'Nepal' }, { code: 'NL', name: 'Netherlands' },
  { code: 'NZ', name: 'New Zealand' }, { code: 'NG', name: 'Nigeria' }, { code: 'MK', name: 'North Macedonia' },
  { code: 'NO', name: 'Norway' }, { code: 'OM', name: 'Oman' }, { code: 'PK', name: 'Pakistan' },
  { code: 'PS', name: 'Palestine' }, { code: 'PA', name: 'Panama' }, { code: 'PY', name: 'Paraguay' },
  { code: 'PE', name: 'Peru' }, { code: 'PH', name: 'Philippines' }, { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' }, { code: 'QA', name: 'Qatar' }, { code: 'RO', name: 'Romania' },
  { code: 'RU', name: 'Russia' }, { code: 'SA', name: 'Saudi Arabia' }, { code: 'RS', name: 'Serbia' },
  { code: 'SG', name: 'Singapore' }, { code: 'SK', name: 'Slovakia' }, { code: 'SI', name: 'Slovenia' },
  { code: 'SO', name: 'Somalia' }, { code: 'ZA', name: 'South Africa' }, { code: 'KR', name: 'South Korea' },
  { code: 'ES', name: 'Spain' }, { code: 'LK', name: 'Sri Lanka' }, { code: 'SD', name: 'Sudan' },
  { code: 'SE', name: 'Sweden' }, { code: 'CH', name: 'Switzerland' }, { code: 'SY', name: 'Syria' },
  { code: 'TW', name: 'Taiwan' }, { code: 'TJ', name: 'Tajikistan' }, { code: 'TZ', name: 'Tanzania' },
  { code: 'TH', name: 'Thailand' }, { code: 'TN', name: 'Tunisia' }, { code: 'TR', name: 'Türkiye' },
  { code: 'TM', name: 'Turkmenistan' }, { code: 'UA', name: 'Ukraine' }, { code: 'AE', name: 'United Arab Emirates' },
  { code: 'GB', name: 'United Kingdom' }, { code: 'US', name: 'United States' }, { code: 'UY', name: 'Uruguay' },
  { code: 'UZ', name: 'Uzbekistan' }, { code: 'VE', name: 'Venezuela' }, { code: 'VN', name: 'Vietnam' },
  { code: 'YE', name: 'Yemen' }, { code: 'ZM', name: 'Zambia' }, { code: 'ZW', name: 'Zimbabwe' },
];

const PLACE = new Map(COUNTRIES.map((c, i) => [c.code, i]));

/**
 * The roster's names in a language, in its order. The roster's own are English, which a language without any falls back to.
 */
function namesIn(locale: string): readonly string[] | null {
  return COUNTRY_NAMES[locale.split('-')[0]!]?.split('|') ?? null;
}

/**
 * A code's display name, falling back to English and then to the code: a retired one on an old profile shows as it is,
 * rather than as "Unknown Region", which reads like a real place.
 */
export function countryName(code?: string | null, locale = 'en'): string | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  const place = PLACE.get(upper);
  if (place === undefined) return upper;
  return namesIn(locale)?.[place] ?? COUNTRIES[place]!.name;
}

function namedIn(locale: string): Country[] {
  const names = namesIn(locale);
  return COUNTRIES.map((c, i) => ({ code: c.code, name: names?.[i] ?? c.name }));
}

const byName = (locale: string) => (a: Country, b: Country): number => a.name.localeCompare(b.name, locale);

/** The picker's list, named in one language and sorted as it reads. */
export function countriesIn(locale: string): Country[] {
  return namedIn(locale).sort(byName(locale));
}

/** Letters as people type them in a hurry or on another keyboard: no accents, and one yeh, kaf and heh for each script. */
function plainly(text: string): string {
  const bare = text.normalize('NFD').replace(/[\p{M}\u200c]/gu, '').toLowerCase();
  return bare.replace(/ı/g, 'i').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').trim();
}

/** The countries whose name in `locale`, or in English, holds what was typed; those that begin with it first. */
export function countriesLike(typed: string, locale: string): Country[] {
  const asked = plainly(typed);
  if (!asked) return [];
  const found = namedIn(locale).flatMap((country) => {
    const places = [country.name, countryName(country.code)!].map((name) => plainly(name).indexOf(asked)).filter((at) => at >= 0);
    return places.length ? [{ country, first: Math.min(...places) === 0 }] : [];
  });
  // Sorted once few are left: a phone is slow to compare names, and this runs with every letter typed.
  const inOrder = byName(locale);
  return found.sort((a, b) => Number(b.first) - Number(a.first) || inOrder(a.country, b.country)).map((f) => f.country);
}
