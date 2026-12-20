import { describe, expect, it } from 'vitest';
import { LESSON_LANGS } from '../lesson-langs.js';
import { WORD_PICTURE_IDS } from './word-pictures.js';
import { wordPictureName } from './word-picture-names.js';

describe('word picture names', () => {
  it('names every picture in every lesson language, each name told apart from the others', () => {
    for (const lang of LESSON_LANGS) {
      const names = WORD_PICTURE_IDS.map((id) => wordPictureName(id, lang));
      expect(names.every((name) => name.trim().length > 0 && name === name.trim()), lang).toBe(true);
      expect(new Set(names).size, lang).toBe(WORD_PICTURE_IDS.length);
    }
  });

  it('speaks the lesson’s language, and English before one is chosen', () => {
    expect(wordPictureName('apple', 'de')).toBe('Apfel');
    expect(wordPictureName('apple', 'ar')).toBe('تفاحة');
    expect(wordPictureName('apple', 'en')).toBe('apple');
    expect(wordPictureName('apple', null)).toBe('apple');
  });
});
