import { describe, expect, it } from 'vitest';
import { catalogue, type TranslationKey } from '../i18n/translations';
import { posLead, posName } from './pos';

const inSorani = (key: TranslationKey) => catalogue('ckb')[key];
const inEnglish = (key: TranslationKey) => catalogue('en')[key];

describe('part of speech names', () => {
  it('names short and long labels in the reader’s language', () => {
    expect(posName(inSorani, 'adj')).toBe(catalogue('ckb')['dictionary.pos.adjective']);
    expect(posName(inEnglish, 'Noun.')).toBe('noun');
  });

  it('keeps a label it does not know as written, and says nothing for other or none', () => {
    expect(posName(inEnglish, 'gerund')).toBe('gerund');
    expect(posName(inEnglish, 'other')).toBe('');
    expect(posLead(inEnglish, undefined)).toBe('');
    expect(posLead(inEnglish, 'cop')).toBe('linking verb · ');
  });
});
