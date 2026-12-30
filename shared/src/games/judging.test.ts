import { describe, expect, it } from 'vitest';
import type { MemoryThiefItemView } from './content.js';
import { hearItJudge, memoryJudge, passageTaken, proverbJudge, sentenceJudge, soloJudge, type MemoryCheck, type SentenceCheck } from './judging.js';

const WATER = { en: 'water' };

describe('the judges of the rounds played alone', () => {
  it('take of an item only what judging it needs', () => {
    const item = { stage: 'word' as const, text: 'av', meanings: WATER, speaker: null, answer: 1, clip: 'handle', recording: { id: 'av' }, key: 'h:kmr:1' };
    expect(hearItJudge.check(item)).toEqual({ stage: 'word', text: 'av', meanings: WATER, speaker: null, answer: 1 });
    const gap = { term: 'av', meanings: WATER, at: 7 };
    expect(memoryJudge.check({ hidden: [gap], parts: [], tiles: null, why: 'glossary', text: 'av' } as MemoryCheck).hidden).toEqual([{ term: 'av', meanings: WATER }]);
  });

  it('strike a wrong pick out and count what stands right in a typed line', () => {
    const picked = { stage: 'word' as const, text: 'av', meanings: WATER, speaker: null, answer: 1 };
    expect([0, 1].map((choice) => hearItJudge.grade(picked, { choice }, 'kmr'))).toEqual([false, true]);
    expect(hearItJudge.hint(picked, { choice: 0 }, 'kmr')).toEqual({ struck: 0, right: null });
    const typed = { ...picked, stage: 'type' as const, text: 'Ez diçim malê', answer: null };
    expect(hearItJudge.grade(typed, { text: 'ez dicim male' }, 'kmr')).toBe(true);
    expect(hearItJudge.correction(typed, { text: 'ez dicim male' }, 'kmr').verdict).toBe('typo');
    expect(hearItJudge.hint(typed, { text: 'ez diçim' }, 'kmr').struck).toBeNull();
    expect(hearItJudge.grade(typed, { choice: 1 }, 'kmr')).toBe(false);
  });

  it('take any accepted order of a sentence, and point to the first word astray', () => {
    const check: SentenceCheck = {
      ku: 'Ez diçim malê',
      tiles: ['malê', 'ez', 'nan', 'diçim'],
      orders: ['ez diçim malê'],
      accepted: ['ez diçim malê', 'diçim malê'],
      rung: 'short',
      glosses: [{ en: 'I' }, null, { en: 'home' }],
    };
    expect([[1, 3, 0], [3, 0], [3, 1, 0], [1, 1, 3, 0], [1, 3, 9]].map((order) => sentenceJudge.grade(check, { order }, 'kmr'))).toEqual([true, true, false, false, false]);
    expect(sentenceJudge.hint(check, { order: [1, 0, 3] }, 'kmr')).toEqual({ firstWrong: 1 });
    expect(sentenceJudge.correction(check, { order: [1, 3, 0] }, 'kmr')).toEqual({
      answer: 'Ez diçim malê',
      words: [{ word: 'Ez', meanings: { en: 'I' } }, { word: 'diçim', meanings: null }, { word: 'malê', meanings: { en: 'home' } }],
      firstWrong: null,
    });
  });

  it('say which gaps of a passage are still wrong, and show it without its words once studied', () => {
    const check: MemoryCheck = { hidden: [{ term: 'av', meanings: WATER }, { term: 'nan', meanings: null }], parts: [{ text: 'Ez ' }] as MemoryCheck['parts'], tiles: ['nan', 'av'], why: 'glossary' };
    expect(memoryJudge.grade(check, { gaps: ['av', 'nan'] }, 'kmr')).toBe(true);
    expect(memoryJudge.hint(check, { gaps: ['av', 'av'] }, 'kmr')).toEqual({ wrong: [1] });
    expect(memoryJudge.correction(check, null, 'kmr').words.map((w) => [w.given, w.verdict])).toEqual([[null, 'wrong'], [null, 'wrong']]);
    const study = { index: 0, phase: 'study', text: 'Ez av û nan', parts: null, tiles: null } as MemoryThiefItemView;
    expect(passageTaken(study, check)).toEqual({ index: 0, phase: 'restore', text: null, parts: check.parts, tiles: check.tiles });
  });

  it('know a proverb by its place, and leave the games whose hints are the server’s to the server', () => {
    const check = { mode: 'meaning' as const, answer: 2, slug: 'a', text: 'b', locale: 'en' as const, translation: 'c', meaning: 'd' };
    expect(proverbJudge.grade(check, { choice: 2 }, 'kmr')).toBe(true);
    expect(proverbJudge.correction(check, null, 'kmr')).toEqual({ choice: 2, slug: 'a', text: 'b', locale: 'en', translation: 'c', meaning: 'd' });
    expect(['hear-it', 'build-sentence', 'memory-thief', 'proverb-meaning', 'proverb-situation', 'proverb-complete'].every((g) => soloJudge(g))).toBe(true);
    expect([soloJudge('detective'), soloJudge('cloud-flight')]).toEqual([null, null]);
  });
});
