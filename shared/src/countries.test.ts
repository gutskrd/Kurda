import { describe, expect, it } from 'vitest';
import { COUNTRIES, countriesIn, countriesLike, countryName } from './countries.js';
import { COUNTRY_NAMES } from './country-names.js';
import { APP_LOCALE_CODES } from './locales.js';

describe('the names of the countries', () => {
  it('are there for every country, in every language of the app', () => {
    for (const locale of APP_LOCALE_CODES.filter((l) => l !== 'en')) {
      const names = COUNTRY_NAMES[locale]!.split('|');
      expect(names.length, locale).toBe(COUNTRIES.length);
      expect(new Set(names).size, locale).toBe(COUNTRIES.length);
      for (const name of names) expect(name, locale).toMatch(/^\S.*\S$/);
    }
  });

  it('stand in the roster’s order', () => {
    // One near the start, one in the middle and the last of all, as a name left out would move those after it.
    const some = ['AT', 'IS', 'KU', 'NL', 'TR', 'ZW'];
    expect(some.map((code) => countryName(code, 'de'))).toEqual(['Österreich', 'Island', 'Kurdistan', 'Niederlande', 'Türkei', 'Simbabwe']);
    expect(some.map((code) => countryName(code, 'ku'))).toEqual(['Awistirya', 'Îslanda', 'Kurdistan', 'Holanda', 'Tirkiye', 'Zîmbabwe']);
    const platform = new Intl.DisplayNames(['sv'], { type: 'region' });
    for (const { code } of COUNTRIES.filter((c) => c.code !== 'KU' && c.code !== 'PS')) expect(countryName(code, 'sv')).toBe(platform.of(code));
  });

  it('keep Soranî to the one heh its readers type', () => {
    expect(COUNTRY_NAMES.ckb).not.toContain('\u06be');
  });
});

describe('countriesLike', () => {
  const like = (typed: string, locale: string): string[] => countriesLike(typed, locale).map((c) => c.name);

  it('finds a country by its name in the reader’s language, or in English', () => {
    expect(like('alman', 'tr')).toEqual(['Almanya']);
    expect(like('germ', 'tr')).toEqual(['Almanya']);
    expect(like('  ', 'tr')).toEqual([]);
  });

  it('puts those that begin with what was typed first', () => {
    expect(like('ira', 'en')).toEqual(['Iran', 'Iraq', 'United Arab Emirates']);
  });

  it('takes a name typed without its marks, or on a neighbour’s keyboard', () => {
    expect(like('egypte', 'fr')).toEqual(['Égypte']);
    expect(like('isvec', 'tr')).toEqual(['İsveç']);
    expect(like('irak', 'tr')).toEqual(['Irak']);
    expect(like('iraq', 'ku')).toEqual(['Îraq']);
    expect(like('المانيا', 'ar')).toEqual(['ألمانيا']);
    expect(like('ئێران', 'ckb')).toEqual(['ئێران']);
    expect(like('سوريا', 'fa')).toEqual([]);
    expect(like('ايران', 'fa')).toEqual(['ایران']);
  });

  it('offers every country the picker lists', () => {
    for (const { code, name } of countriesIn('ckb')) expect(countriesLike(name, 'ckb').map((c) => c.code)).toContain(code);
  });
});
