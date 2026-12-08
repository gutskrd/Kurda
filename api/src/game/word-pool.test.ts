import { describe, expect, it } from 'vitest';
import { isWordleWord, wordleKey } from './word-pool.js';

describe('isWordleWord', () => {
  it('takes a word made of the Kurmancî alphabet, accents and all', () => {
    for (const w of ['welat', 'çîrok', 'şev', 'xwendin', 'Kurmancî', 'pirtûk']) expect(isWordleWord(w), w).toBe(true);
  });

  it('reads a word the way the game does: decomposed letters, case, and the odd hyphen', () => {
    expect(isWordleWord('çi\u0302rok')).toBe(true);
    expect(isWordleWord('ser-av')).toBe(true);
  });

  it('refuses a letter the keyboard does not have, and a word in another script', () => {
    for (const w of ['kafé', 'öz', 'straße', 'کوردی', '']) expect(isWordleWord(w), w).toBe(false);
  });
});

describe('wordleKey', () => {
  it('reads a Soranî word as the Soranî keyboard writes it: the Arabic ه as ھ, or as ە at the end', () => {
    expect(wordleKey('ckb', 'هەنار')).toBe('ھەنار');
    expect(wordleKey('ckb', 'ھەنار')).toBe('ھەنار');
    expect(wordleKey('ckb', 'كتێب')).toBe('کتێب');
    expect(wordleKey('ckb', 'مامۆستاه')).toBe('مامۆستاە');
  });

  it('gives nothing for a word in the other dialect’s letters, and keeps Kurmancî as it was', () => {
    expect(wordleKey('ckb', 'mala')).toBe('');
    expect(wordleKey('kmr', 'Çîrok')).toBe('çîrok');
  });
});
