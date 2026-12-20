import { describe, expect, it } from 'vitest';
import { partOfSpeech, unknownPartOfSpeech } from './parts-of-speech.js';

describe('partOfSpeech', () => {
  it('reads the short labels of the word lists and the long ones of the dictionary alike', () => {
    expect(partOfSpeech('adj')).toBe('adjective');
    expect(partOfSpeech('adjective')).toBe('adjective');
    expect(partOfSpeech(' Noun ')).toBe('noun');
    expect(partOfSpeech('conj.')).toBe('conjunction');
    expect(partOfSpeech('interj')).toBe('interjection');
  });

  it('knows none for a label it has no name for, nor for an empty one', () => {
    expect(partOfSpeech('gerund')).toBeNull();
    expect(partOfSpeech('')).toBeNull();
    expect(partOfSpeech(null)).toBeNull();
    expect(partOfSpeech('other')).toBeNull();
    expect(unknownPartOfSpeech('other')).toBe(true);
    expect(unknownPartOfSpeech('noun')).toBe(false);
  });
});
