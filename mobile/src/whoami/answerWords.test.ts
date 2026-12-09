// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import type { TranslationKey } from '../i18n/translations';
import { answerWord, dialectRow, gloss, kindOf } from './answerWords';

/** A catalogue as a reader of English would have it, with each dialect’s answers standing in as placeholders. */
const WORDS: Partial<Record<TranslationKey, string>> = {
  'games.whoAmI.yesKmr': 'kmr yes',
  'games.whoAmI.sometimesKmr': 'kmr could be',
  'games.whoAmI.unsureCkb': 'ckb not sure',
  'games.whoAmI.sometimes': 'Could be',
  'games.whoAmI.cat.food': 'Food',
};
const t = (key: TranslationKey): string => WORDS[key] ?? key;

describe('the answers’ words', () => {
  it('says each answer in the dialect being played', () => {
    expect(answerWord('kmr', 'yes', t)).toBe('kmr yes');
    expect(answerWord('ckb', 'unsure', t)).toBe('ckb not sure');
  });

  it('glosses only the answers in between, and not where the reader’s word is the Kurdish one', () => {
    expect(gloss('kmr', 'yes', t)).toBeNull();
    expect(gloss('kmr', 'sometimes', t)).toBe('Could be');
    const sameWord = (key: TranslationKey): string => (key === 'games.whoAmI.sometimes' ? 'KMR Could Be' : t(key));
    expect(gloss('kmr', 'sometimes', sameWord)).toBeNull();
  });

  it('names a card’s kind only where the card may say and the kind is known', () => {
    expect(kindOf('food', t)).toBe('Food');
    expect(kindOf(null, t)).toBeNull();
    expect(kindOf('weather', t)).toBeNull();
  });

  it('starts a row of keys where the dialect reads from', () => {
    expect(dialectRow('kmr')).toBe('row');
    expect(dialectRow('ckb')).toBe('row-reverse');
  });
});
