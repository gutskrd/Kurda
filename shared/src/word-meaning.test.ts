import { describe, expect, it } from 'vitest';
import { isOwnMeaning, repeatsWord, shortMeaning } from './word-meaning.js';

describe('a meaning at a glance', () => {
  it('is its first sense, without notes', () => {
    expect(shortMeaning('orange (the fruit)')).toBe('orange');
    expect(shortMeaning('friend, comrade')).toBe('friend');
    expect(shortMeaning('Newroz (the Kurdish new year, 21 March)')).toBe('Newroz');
    expect(shortMeaning('حماسه (داستان بلند پهلوانی، به آواز یا نقل)')).toBe('حماسه');
    expect(shortMeaning('زلال، صاف')).toBe('زلال');
  });

  it('is the whole text where nothing else is left', () => {
    expect(shortMeaning('(in a town)')).toBe('(in a town)');
    expect(shortMeaning(' water ')).toBe('water');
  });
});

describe('a meaning that says the word again', () => {
  it('is found whatever the case, the marks and the keyboard', () => {
    expect(repeatsWord('Şahmaran', 'şahmaran (yılanların kraliçesi)')).toBe(true);
    expect(repeatsWord('Nîsan', 'nisan')).toBe(true);
    expect(repeatsWord('pencere', 'Pencere')).toBe(true);
    expect(repeatsWord('شیر', 'شير')).toBe(true);
  });

  it('is found inside a longer meaning, as a whole word only', () => {
    expect(repeatsWord('Dîcle', 'the river Dîcle (Tigris)')).toBe(true);
    expect(repeatsWord('mar', 'market')).toBe(false);
    expect(repeatsWord('av', 'water')).toBe(false);
    expect(repeatsWord('', 'water')).toBe(false);
  });

  it('is a name in every language once its English is the name and a note', () => {
    expect(isOwnMeaning('Şahmaran', { en: 'Şahmaran (the queen of the snakes)' })).toBe(true);
    expect(isOwnMeaning('شاماران', { en: 'Şahmaran (the queen of the snakes)', ku: 'Şahmaran' })).toBe(true);
    expect(isOwnMeaning('minîbûs', { en: 'minibus' })).toBe(false);
    expect(isOwnMeaning('porteqal', { en: 'orange (the fruit)' })).toBe(false);
  });
});
