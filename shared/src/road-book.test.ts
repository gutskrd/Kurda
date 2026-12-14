import { describe, expect, it } from 'vitest';
import { roadBookFileName } from './road-book.js';

describe('the Hevalo book’s file name', () => {
  it('names one chapter by its number and the whole road as the book', () => {
    expect(roadBookFileName('en', [1])).toBe('Reya-Kurmanci-Bes-1.pdf');
    expect(roadBookFileName('en', [1, 2, 3])).toBe('Reya-Kurmanci-Pirtuka-Hevalo.pdf');
  });

  it('says the language of any edition but the English one', () => {
    expect(roadBookFileName('de', [2])).toBe('Reya-Kurmanci-Bes-2-de.pdf');
    expect(roadBookFileName('ckb', [1, 2])).toBe('Reya-Kurmanci-Pirtuka-Hevalo-ckb.pdf');
  });
});
