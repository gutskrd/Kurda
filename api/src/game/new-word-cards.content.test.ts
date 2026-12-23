/**
 * The words migration 1751001230000 adds, checked as the games use them: answers each keyboard types, enough of them for
 * more than a year of daily words at every level, nothing the word filter refuses, and prompts with partners to find.
 * Read from the migrations themselves.
 */
import { describe, expect, it } from 'vitest';
import { wordKey } from '@kurda/shared';
import { classifyRhyme } from './rhyme.js';
import { RHYME_PARTS_OF_SPEECH } from './rhyme-words.js';
import { isWordleWord } from './word-pool.js';
import { filterByDifficulty, type Difficulty } from './wordle-daily.js';
import { filterText } from '../moderation/filter.js';

type Word = readonly [word: string, pos: string, en: string];

// paths the compiler does not follow: a migration is plain JavaScript
const load = async <T,>(name: string): Promise<T> => (await import(/* @vite-ignore */ `../../migrations/${name}.js`)) as T;
const added = await load<{
  KMR_GAME: Word[];
  KMR_GUESSES: Word[];
  CKB_GAME: Word[];
  CKB_GUESSES: Word[];
  KMR_PROMPTS: string[];
  CKB_PROMPTS: string[];
  RETIRED_CKB: string[];
}>('1751001230000_new-word-cards');
const middle = await load<{ KMR_TAUGHT: Word[]; KMR_STORY: Word[]; KMR_EVERYDAY: Word[]; CKB_GAME: Word[] }>('1751001041000_game-words-both-dialects');
const picks = await load<{ KMR_PICKS: Word[]; CKB_PICKS: Word[] }>('1751001042000_peyvok-owner-picks');
const first = await load<{ KMR_SEEDS: Word[]; KMR_TAUGHT: Word[]; KMR_EVERYDAY: Word[]; CKB_WORDS: Word[] }>('1751000580000_peyvok-pool');

const heads = (...lists: Word[][]): string[] => lists.flat().map(([w]) => w);
const kmr = heads(first.KMR_SEEDS, first.KMR_TAUGHT, first.KMR_EVERYDAY, middle.KMR_TAUGHT, middle.KMR_STORY, middle.KMR_EVERYDAY, picks.KMR_PICKS, added.KMR_GAME);
const ckb = heads(first.CKB_WORDS, middle.CKB_GAME, picks.CKB_PICKS, added.CKB_GAME).filter((w) => !added.RETIRED_CKB.includes(w));
const ckbKeys = ckb.map((w) => wordKey('ckb', w) ?? '');

/** The parts of speech a dictionary sense may have (the `dict_senses` check). */
const SENSE_POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'particle', 'numeral', 'phrase', 'other']);

describe('the words the new cards bring to the games', () => {
  it('are new answers, each once, in the letters of their keyboard', () => {
    expect(new Set(kmr).size).toBe(kmr.length);
    expect(new Set(ckbKeys).size).toBe(ckbKeys.length);
    const wrong = [
      ...heads(added.KMR_GAME).filter((w) => !isWordleWord(w) || wordKey('kmr', w) !== w || [...w].length < 2 || [...w].length > 10),
      ...heads(added.CKB_GAME).filter((w) => {
        const letters = [...(wordKey('ckb', w) ?? '')].length;
        return letters < 3 || letters > 9;
      }),
    ];
    expect(wrong).toEqual([]);
  });

  it('keep guesses apart from answers', () => {
    const answers = new Set([...kmr, ...ckbKeys]);
    expect(heads(added.KMR_GUESSES).filter((w) => answers.has(w))).toEqual([]);
    expect(heads(added.CKB_GUESSES).filter((w) => answers.has(wordKey('ckb', w) ?? ''))).toEqual([]);
  });

  it('have a short meaning and a part of speech, an answer’s one a rhyme takes', () => {
    for (const [w, pos, en] of [...added.KMR_GAME, ...added.CKB_GAME]) {
      expect(RHYME_PARTS_OF_SPEECH.has(pos) && pos !== 'verb', `${w}: ${pos}`).toBe(true);
      expect(en.trim().length > 0 && en.length <= 60, w).toBe(true);
    }
    for (const [w, pos, en] of [...added.KMR_GUESSES, ...added.CKB_GUESSES]) expect(SENSE_POS.has(pos) && en.trim() !== '', w).toBe(true);
  });

  it('are nothing the word filter refuses', () => {
    expect(heads(added.KMR_GAME, added.KMR_GUESSES, added.CKB_GAME, added.CKB_GUESSES).filter((w) => filterText(w).flagged)).toEqual([]);
  });

  it.each(['easy', 'medium', 'hard'] as Difficulty[])('set a new %s Peyvok each day for more than a year, in both dialects', (level) => {
    expect(filterByDifficulty(kmr, level).length).toBeGreaterThanOrEqual(366);
    expect(filterByDifficulty(ckbKeys, level, 'ckb').length).toBeGreaterThanOrEqual(366);
  });

  it('are rhyme prompts only with at least eight perfect partners among the answers', () => {
    const thin = [
      ...added.KMR_PROMPTS.filter((p) => !kmr.includes(p) || kmr.filter((w) => w !== p && classifyRhyme(p, w, 'kurmanci') === 'perfect').length < 8),
      ...added.CKB_PROMPTS.filter((p) => !ckb.includes(p) || ckb.filter((w) => w !== p && classifyRhyme(p, w, 'sorani') === 'perfect').length < 8),
    ];
    expect(thin).toEqual([]);
    expect(new Set([...added.KMR_PROMPTS, ...added.CKB_PROMPTS]).size).toBe(added.KMR_PROMPTS.length + added.CKB_PROMPTS.length);
  });
});
