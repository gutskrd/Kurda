/**
 * The little texts (api/content/games/little-texts) as shipped: every one becomes a passage the Memory Thief can play
 * and sentences Build a Sentence accepts, in both varieties, in the plain house spelling, with nothing said twice and
 * enough at every difficulty for a learner who plays each day.
 */
import { describe, expect, it } from 'vitest';
import { MEMORY_HIDDEN, SENTENCE_RUNGS, SOLO_ROUND_ITEMS, difficultyOfLevel, foldForDialect, gameWords, sentenceShape, type GameContentByKind, type GameDialect, type GameLevel } from '@kurda/shared';
import { filterText } from '../moderation/filter.js';
import { littleTextRows, readLittleTexts } from './little-texts.js';
import { candidatesIn, isCalmPassage } from './memory-thief.js';

const { texts, issues } = await readLittleTexts();

/** How many words a text of each level holds, fewest and most. */
const LENGTHS: Readonly<Record<GameLevel, readonly [number, number]>> = { 1: [12, 28], 2: [18, 38], 3: [28, 55], 4: [40, 70], 5: [50, 88] };
const LETTERS: Readonly<Record<GameDialect, RegExp>> = { kmr: /^[a-zçêîşû’'-]+$/iu, ckb: /^[ئابپتجچحخدرڕزژسشعغفڤقکگلڵمنهەوۆیێء]+$/u };

describe('the little texts', () => {
  it('can all be read, each under a name of its own', () => {
    expect(issues).toEqual([]);
    expect(texts.length).toBeGreaterThanOrEqual(300);
    expect(new Set(texts.map((t) => t.id)).size).toBe(texts.length);
  });

  it.each([1, 2, 3, 4, 5] as GameLevel[])('are plenty at level %i', (level) => {
    expect(texts.filter((t) => t.level === level).length).toBeGreaterThanOrEqual(level === 3 ? 120 : level < 3 ? 54 : 36);
  });

  describe.each(['kmr', 'ckb'] as GameDialect[])('in %s', (dialect) => {
    const { rows, issues: refused } = littleTextRows(texts, dialect);
    const linesOf = (t: (typeof texts)[number]) => t.lines.map((l) => l[dialect]);

    it('all pass the checks every published row passes', () => {
      expect(refused).toEqual([]);
      expect(rows.filter((r) => r.kind === 'passage')).toHaveLength(texts.length);
    });

    it('are as long as their level says, in the variety’s own letters, calm and clean', () => {
      const problems: string[] = [];
      for (const t of texts) {
        const lines = linesOf(t);
        const words = gameWords(lines.join(' '));
        const [fewest, most] = LENGTHS[t.level as GameLevel];
        if (words.length < fewest || words.length > most) problems.push(`${t.id}: ${words.length} words at level ${t.level}`);
        for (const w of words) if (!LETTERS[dialect].test(w)) problems.push(`${t.id}: ${w}`);
        if (!isCalmPassage(lines, dialect)) problems.push(`${t.id}: not calm`);
        for (const l of [t.title[dialect], ...lines]) if (filterText(l).flagged) problems.push(`${t.id}: ${l}`);
      }
      expect(problems).toEqual([]);
    });

    it('give the thief enough words, each standing in its text as written', () => {
      const problems: string[] = [];
      for (const t of texts) {
        const words = t.words.flatMap((w) => (w.written[dialect] ? [{ term: w.written[dialect], meanings: { en: w.en } }] : []));
        const found = candidatesIn(linesOf(t), words, new Map(), dialect).map((c) => c.term);
        for (const w of words) if (!found.includes(w.term)) problems.push(`${t.id}: ${w.term}`);
        if (found.length < MEMORY_HIDDEN[difficultyOfLevel(t.level as GameLevel)].min) problems.push(`${t.id}: ${found.length} words`);
      }
      expect(problems).toEqual([]);
    });

    it('never say the same sentence twice', () => {
      const said = new Map<string, string>();
      const twice: string[] = [];
      for (const t of texts) {
        for (const l of linesOf(t)) {
          const key = gameWords(l).map((w) => foldForDialect(w, dialect)).join(' ');
          if (said.has(key)) twice.push(`${t.id} and ${said.get(key)}: ${l}`);
          said.set(key, t.id);
        }
      }
      expect(twice).toEqual([]);
    });

    it('fill at least five rounds on every rung of Build a Sentence', () => {
      const rungs = new Map<string, number>();
      for (const row of rows) {
        if (row.kind !== 'sentence') continue;
        const { ku, meanings } = row.payload as GameContentByKind['sentence'];
        const { rung } = sentenceShape(ku, meanings.en, dialect);
        rungs.set(rung, (rungs.get(rung) ?? 0) + 1);
      }
      for (const rung of SENTENCE_RUNGS) expect(rungs.get(rung) ?? 0, rung).toBeGreaterThanOrEqual(5 * SOLO_ROUND_ITEMS);
    });
  });
});
