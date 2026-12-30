import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  APP_LOCALE_CODES,
  FLIGHT_GOLDEN,
  FLIGHT_MAX_OPTIONS,
  FLIGHT_MEANING_MAX,
  FLIGHT_MIN_WORDS,
  FLIGHT_QUESTIONS,
  GAME_DIALECTS,
  GAME_DIFFICULTIES,
  DIFFICULTY_LEVELS,
  flightReadable,
  flightTexts,
  repeatsWord,
} from '@kurda/shared';
import { FlightGame } from './flight.js';
import { IMPOSTOR_DECK_FILE, parseImpostorDeck } from './impostor-deck.js';
import type { PublishedContent, TrustedSources } from './sources.js';

/** Made-up word cards of one length, so no word is another's ending; levels and categories spread over the deck. */
function cards(n: number): Array<PublishedContent<'word_card'>> {
  return Array.from({ length: n }, (_, i) => {
    const word = `kv${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`;
    return {
      id: `c${i}`,
      key: `gc:c${i}`,
      level: (i % 5) + 1,
      payload: {
        word,
        meanings: { en: `thing number ${i}`, de: `Ding Nummer ${i}` },
        category: ['animals', 'food', 'family'][i % 3]!,
        hint: { ku: 'tişt', meanings: { en: 'thing' } },
        forms: [],
      },
    };
  });
}

const sources = (rows: Array<PublishedContent<'word_card'>>) => ({ content: async () => rows }) as unknown as TrustedSources;
/** game_seen as the database would answer it: the given keys, met at the given times, right lately or not. */
const seen = (rows: Array<{ key: string; at: number; recent: boolean }> = []) =>
  ({ query: async () => ({ rows: rows.map((r) => ({ item_key: r.key, last_seen_at: new Date(r.at), recent: r.recent, attempts: 1 })) }) }) as never;
const ask = (difficulty: 'beginner' | 'advanced' = 'beginner') => ({ userId: 'u1', dialect: 'kmr' as const, difficulty, seed: 's1' });

describe('a Kevok round', () => {
  const game = new FlightGame(sources(cards(120)));

  it('is ten words of the difficulty’s levels, the fifth and the last golden with four clouds', async () => {
    const round = (await game.build(ask(), seen()))!;
    expect(round.items).toHaveLength(FLIGHT_QUESTIONS);
    round.items.forEach((item, i) => {
      expect([1, 2]).toContain(item.level);
      expect(item.golden).toBe(FLIGHT_GOLDEN.includes(i));
      expect(item.options.length).toBeGreaterThanOrEqual(2);
      expect(item.options.length).toBeLessThanOrEqual(FLIGHT_MAX_OPTIONS);
      expect(item.answer).toBeLessThan(item.options.length);
    });
  });

  it('keeps and sends the meanings the round is read in alone: the reader’s language and English', async () => {
    const all = cards(120).map((c) => ({ ...c, payload: { ...c.payload, meanings: { ...c.payload.meanings, fr: `chose ${c.id}`, tr: `şey ${c.id}` } } }));
    const round = (await new FlightGame(sources(all)).build({ ...ask(), locale: 'de' }, seen()))!;
    for (const item of round.items) {
      for (const meanings of [item.meanings, ...item.options.map((o) => o.meanings)]) expect(Object.keys(meanings).sort()).toEqual(['de', 'en']);
      const view = game.view(item);
      expect(view.answer).toBe(item.answer);
      expect(view.options).toHaveLength(item.options.length);
    }
  });

  it('grades a try by the cloud flown into, and shows the right cloud after a miss and once done', async () => {
    const item = (await game.build(ask(), seen()))!.items[0]!;
    const wrong = (item.answer + 1) % item.options.length;
    expect(game.grade(item, { choice: item.answer })).toBe(true);
    expect(game.grade(item, { choice: wrong })).toBe(false);
    expect(game.grade(item, { choice: FLIGHT_MAX_OPTIONS - 1 })).toBe(item.answer === FLIGHT_MAX_OPTIONS - 1 && item.options.length === FLIGHT_MAX_OPTIONS);
    expect(game.hint(item)).toEqual({ answer: item.answer });
    expect(game.correction(item)).toEqual({ answer: item.answer });
    expect(game.answer.safeParse({ choice: FLIGHT_MAX_OPTIONS }).success).toBe(false);
  });

  it('asks words never met before first, and marks the ones answered right lately', async () => {
    const all = cards(120);
    const beginner = all.filter((c) => c.level <= 2).map((c) => c.key);
    // every beginner word but two was met, long ago; one of the met words was answered right lately
    const met = beginner.slice(2).map((key, i) => ({ key, at: 1_000 + i, recent: i === 0 }));
    const round = (await new FlightGame(sources(all)).build(ask(), seen(met)))!;
    expect(round.items.slice(0, 2).map((i) => i.key).sort()).toEqual(beginner.slice(0, 2).sort());
    expect(round.items.find((i) => i.key === met[0]!.key)?.repeat ?? true).toBe(true);
    expect(round.items.filter((i) => i.key !== met[0]!.key).every((i) => i.repeat === false)).toBe(true);
  });

  it('asks everyone the same words on a day, whatever each has met', async () => {
    const all = cards(120);
    const day = { ...ask(), day: 20_000 };
    const met = all.slice(0, 60).map((c, i) => ({ key: c.key, at: 1_000 + i, recent: false }));
    const game = new FlightGame(sources(all));
    const first = (await game.build(day, seen()))!;
    expect((await game.build({ ...day, userId: 'u2' }, seen(met)))!.items).toEqual(first.items);
  });

  it('makes no round from too few words', async () => {
    expect(await new FlightGame(sources(cards(8))).build(ask(), seen())).toBeNull();
  });
});

describe('Kevok over the deck learners are asked from', async () => {
  const parsed = parseImpostorDeck(await readFile(IMPOSTOR_DECK_FILE, 'utf8'));
  if (!parsed.ok) throw new Error(parsed.issues.join('; '));
  const rows = (dialect: 'kmr' | 'ckb') =>
    parsed.deck[dialect].map((c, i) => ({ id: `${i}`, key: `${dialect}-${i}`, level: c.level, payload: { word: c.word, meanings: c.meanings, category: c.category } })) as unknown as Array<
      PublishedContent<'word_card'>
    >;

  it('has enough words at every difficulty for a reader of every language', () => {
    for (const dialect of GAME_DIALECTS) {
      for (const locale of APP_LOCALE_CODES) {
        for (const difficulty of GAME_DIFFICULTIES) {
          const left = rows(dialect).filter((r) => DIFFICULTY_LEVELS[difficulty].includes(r.level as never) && flightReadable({ ku: r.payload.word, meanings: r.payload.meanings }, locale));
          expect(left.length, `${dialect} ${locale} ${difficulty}`).toBeGreaterThanOrEqual(FLIGHT_MIN_WORDS);
        }
      }
    }
  });

  const readers = GAME_DIALECTS.flatMap((dialect) => APP_LOCALE_CODES.map((locale) => ({ dialect, locale })));

  it.each(readers)('never shows a word on both sides of a $dialect question read in $locale, and keeps every meaning short', async ({ dialect, locale }) => {
    const game = new FlightGame(sources(rows(dialect)));
    for (const difficulty of GAME_DIFFICULTIES) {
      for (const seed of ['a', 'b', 'c']) {
        const round = (await game.build({ userId: 'u1', dialect, difficulty, seed, locale }, seen()))!;
        for (const item of round.items) {
          const shown = flightTexts(game.view(item), locale);
          const [ku, meaning] = item.ask === 'word' ? [shown.options[item.answer]!, shown.prompt] : [shown.prompt, shown.options[item.answer]!];
          expect(repeatsWord(ku, meaning), `${ku}: ${meaning}`).toBe(false);
          for (const text of item.ask === 'word' ? [shown.prompt] : shown.options) {
            expect(text.length, text).toBeLessThanOrEqual(FLIGHT_MEANING_MAX);
            expect(text).not.toMatch(/[(),،]/u);
          }
        }
      }
    }
  });
});
