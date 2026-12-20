import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from '../i18n/en';
import { ku } from '../i18n/ku';
import { posLead, posName } from './pos';

const inKurmanci = (key: MessageKey) => ku[key] ?? en[key];
const inEnglish = (key: MessageKey) => en[key];

describe('part of speech names', () => {
  it('names short and long labels in the reader’s language', () => {
    expect(posName(inKurmanci, 'n')).toBe(ku['dictionary.pos.noun']);
    expect(posName(inKurmanci, 'Adjective')).toBe(ku['dictionary.pos.adjective']);
    expect(posName(inEnglish, 'num')).toBe('number');
  });

  it('keeps a label it does not know as written, and says nothing for other or none', () => {
    expect(posName(inEnglish, 'gerund')).toBe('gerund');
    expect(posName(inEnglish, 'other')).toBe('');
    expect(posLead(inEnglish, null)).toBe('');
    expect(posLead(inEnglish, 'v')).toBe('verb · ');
  });
});
