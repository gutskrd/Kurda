import { describe, expect, it } from 'vitest';
import { en } from '../i18n/catalogues/en';
import { ku } from '../i18n/catalogues/ku';
import { interpolate } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { counted, gardenLabel, gardenName } from './names';

/* The garden is named on the phone as on the website: one’s own is “your garden”, somebody else’s carries their name. */

const reader = (catalogue: Partial<Record<TranslationKey, string>>) => (key: TranslationKey, vars?: Record<string, string | number>) =>
  interpolate(catalogue[key] ?? key, vars);
const english = reader(en);
const kurmanci = reader(ku);

describe('the garden’s name', () => {
  it('is “your garden” to its owner, with its meaning beside it', () => {
    expect(gardenName(english)).toEqual({ name: 'Baxçeyê te', meaning: 'Your garden' });
    expect(gardenLabel(english)).toBe('Your garden');
  });

  it('carries the name somebody else goes by', () => {
    expect(gardenName(english, 'Berîvan')).toEqual({ name: 'Baxçeyê Berîvan', meaning: 'Berîvan’s garden' });
    expect(gardenLabel(english, 'Berîvan')).toBe('Berîvan’s garden');
  });

  it('leaves the meaning out in Kurdish, where it is the name itself', () => {
    expect(gardenName(kurmanci)).toEqual({ name: 'Baxçeyê te', meaning: null });
    expect(gardenLabel(kurmanci, 'Berîvan')).toBe('Baxçeyê Berîvan');
  });
});

describe('names in a row', () => {
  it('says one that comes several times once, with how many', () => {
    expect(counted(['Sêv', 'Tû', 'Sêv', 'Sêv'], String)).toBe('Sêv × 3, Tû');
    expect(counted(['Hinar'], String)).toBe('Hinar');
    expect(counted([], String)).toBe('');
  });
});
