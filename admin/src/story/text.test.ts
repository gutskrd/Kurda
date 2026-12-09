import { describe, expect, it } from 'vitest';
import { MIN_QUESTION_BANK, QUESTION_COUNTS_BY_LENGTH, lengthMinutes } from '@kurda/shared';
import { bandLabel, bankNeeds, kindTally, opening, sameTerm } from './text';

describe('the text’s labels', () => {
  it('names a length with its band of words and its reading time', () => {
    const minutes = lengthMinutes('kurmanci', 'short');
    const time = minutes.min === minutes.max ? `${minutes.min} min` : `${minutes.min}–${minutes.max} min`;
    expect(bandLabel('kurmanci', 'short')).toBe(`Short · 60–120 words · ${time}`);
    expect(bandLabel('sorani', 'saga')).toMatch(/^Saga · \d+–\d+ words · \d+(–\d+)? min$/);
  });

  it('shows the opening of a long text, cut at a word’s end, and a short one whole', () => {
    expect(opening('  Rojîn deh salî ye.  ')).toBe('Rojîn deh salî ye.');
    expect(opening('Rojîn deh salî ye. Ew li gundekî biçûk dijî.', 19)).toBe('Rojîn deh salî ye.…');
  });

  it('tallies the kinds of questions in the order they first appear', () => {
    expect(kindTally([{ kind: 'detail' }, { kind: 'gist' }, { kind: 'detail' }])).toEqual([
      { kind: 'detail', count: 2 },
      { kind: 'gist', count: 1 },
    ]);
    expect(kindTally([])).toEqual([]);
  });

  it('says what a length needs of the bank, and nothing without a length', () => {
    expect(bankNeeds('medium')).toEqual({ min: MIN_QUESTION_BANK.medium, counts: QUESTION_COUNTS_BY_LENGTH.medium });
    expect(bankNeeds(null)).toBeNull();
  });

  it('matches a glossary term to the dictionary’s whatever its case, spacing or composition', () => {
    expect(sameTerm(' Dilovan', 'dilovan ')).toBe(true);
    expect(sameTerm('Şîlan', 'Şîlan')).toBe(true);
    expect(sameTerm('dilovan', 'dilovanî')).toBe(false);
  });
});
