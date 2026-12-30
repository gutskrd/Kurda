import { describe, expect, it } from 'vitest';
import { FLIGHT_SAVED_DEFAULT, FLIGHT_TEXT_KEYS, FLIGHT_TEXT_SOURCES, readFlightSaved } from './protocol.js';
import {
  FLIGHT_GOLDEN,
  FLIGHT_MAX_OPTIONS,
  FLIGHT_MEANING_MAX,
  FLIGHT_QUESTIONS,
  flightClash,
  flightReadable,
  flightRight,
  flightRound,
  flightStars,
  flightTexts,
  flightView,
  flightWordUsable,
  type FlightWord,
} from './rules.js';

const KINDS = ['animal', 'food', 'family', 'nature'];

/** A deck of made-up words: distinct Kurdish and meanings, spread over the levels and categories. */
function deck(n: number, level: (i: number) => number = (i) => (i % 5) + 1): FlightWord[] {
  return Array.from({ length: n }, (_, i) => ({
    key: `w${i}`,
    ku: `peyv${i}`,
    meanings: { en: `thing number ${i}`, de: `Ding Nummer ${i}` },
    level: level(i),
    kind: KINDS[i % KINDS.length]!,
  }));
}

describe('a round of Kevok', () => {
  const words = deck(120);

  it('asks ten different words, the fifth and the last golden with four clouds', () => {
    for (const difficulty of ['beginner', 'intermediate', 'advanced'] as const) {
      const round = flightRound(words, difficulty, 'seed-1')!;
      expect(round).toHaveLength(FLIGHT_QUESTIONS);
      expect(new Set(round.map((q) => q.key)).size).toBe(FLIGHT_QUESTIONS);
      round.forEach((q, i) => {
        expect(q.golden).toBe(FLIGHT_GOLDEN.includes(i));
        if (q.golden) expect(q.options).toHaveLength(FLIGHT_MAX_OPTIONS);
      });
    }
  });

  it('offers two, three and four clouds in every round, and more fours the harder it is', () => {
    const fours = (d: 'beginner' | 'advanced') =>
      flightRound(words, d, 'seed-2')!.filter((q) => !q.golden && q.options.length === 4).length;
    for (const d of ['beginner', 'intermediate', 'advanced'] as const) {
      const counts = new Set(flightRound(words, d, 'seed-2')!.map((q) => q.options.length));
      expect([...counts].sort()).toEqual([2, 3, 4]);
    }
    expect(fours('advanced')).toBeGreaterThan(fours('beginner'));
  });

  it('asks only words of the difficulty’s levels, and puts the right cloud where the answer says', () => {
    const round = flightRound(words, 'beginner', 'seed-3')!;
    for (const q of round) {
      expect([1, 2]).toContain(q.level);
      expect(q.options[q.answer]).toEqual({ ku: q.ku, meanings: q.meanings });
    }
  });

  it('never offers two clouds a reader could take for each other', () => {
    const twins: FlightWord[] = [
      ...words,
      { key: 'big', ku: 'mezin', meanings: { en: 'big, large' }, level: 1, kind: 'size' },
      { key: 'large', ku: 'gir', meanings: { en: 'large' }, level: 1, kind: 'size' },
      { key: 'big2', ku: 'Mezin', meanings: { en: 'great' }, level: 1, kind: 'size' },
    ];
    for (let s = 0; s < 40; s++) {
      for (const q of flightRound(twins, 'beginner', `clash-${s}`)!) {
        for (let a = 0; a < q.options.length; a++) {
          for (let b = a + 1; b < q.options.length; b++) expect(flightClash(q.options[a]!, q.options[b]!)).toBe(false);
        }
      }
    }
  });

  it('is the same round for the same seed, and another for another', () => {
    expect(flightRound(words, 'intermediate', 'a')).toEqual(flightRound(words, 'intermediate', 'a'));
    expect(flightRound(words, 'intermediate', 'a')).not.toEqual(flightRound(words, 'intermediate', 'b'));
  });

  it('asks words never met first, then those met longest ago', () => {
    const levelled = deck(30, () => 1);
    const seenAt = new Map(levelled.slice(0, 20).map((w, i) => [w.key, 1000 + i]));
    const round = flightRound(levelled, 'beginner', 'fresh', seenAt)!;
    const keys = new Set(round.map((q) => q.key));
    for (const w of levelled.slice(20)) expect(keys.has(w.key)).toBe(true);
  });

  it('is not made when a difficulty has too few words', () => {
    expect(flightRound(deck(9, () => 1), 'beginner', 'few')).toBeNull();
    expect(flightRound(deck(40, () => 5), 'beginner', 'none')).toBeNull();
  });

  it('leaves out words without Kurdish or an English meaning', () => {
    expect(flightWordUsable({ ku: ' ', meanings: { en: 'x' } })).toBe(false);
    expect(flightWordUsable({ ku: 'av', meanings: { de: 'Wasser' } })).toBe(false);
    expect(flightWordUsable({ ku: 'av', meanings: { en: 'water' } })).toBe(true);
  });
});

describe('a word’s meaning in a cloud', () => {
  it('is never the word itself', () => {
    const cay = { ku: 'çay', meanings: { en: 'tea', tr: 'çay' } };
    expect(flightReadable(cay, 'en')).toBe(true);
    expect(flightReadable(cay, 'tr')).toBe(false);
    const name = { ku: 'Şahmaran', meanings: { en: 'Şahmaran (the queen of the snakes)', fa: 'شاهماران (ملکهٔ مارها)' } };
    expect(['en', 'fa', 'nl'].some((locale) => flightReadable(name, locale))).toBe(false);
  });

  it('is short: one sense, no note, and no longer than a cloud holds', () => {
    const view = flightView({
      key: 'k', level: 1, ask: 'meaning', golden: false, ku: 'kanî', meanings: { en: 'spring (of water)' }, answer: 0,
      options: [{ ku: 'kanî', meanings: { en: 'spring (of water)', de: 'Quelle, Brunnen' } }],
    });
    expect(view.options).toEqual([{ en: 'spring', de: 'Quelle' }]);
    expect(flightReadable({ ku: 'sifre', meanings: { en: 'the cloth a meal is laid on' } }, 'en')).toBe(false);
    expect(flightReadable({ ku: 'pêr', meanings: { en: 'x'.repeat(FLIGHT_MEANING_MAX) } }, 'en')).toBe(true);
  });

  it('keeps a round to words that ask the reader something, in one language', () => {
    const loans: FlightWord[] = deck(40, () => 1).map((w) => ({ ...w, key: `${w.key}-loan`, ku: `${w.ku}loan`, meanings: { en: `${w.meanings.en} loan`, tr: `${w.ku}loan` } }));
    const own: FlightWord[] = deck(60, () => 1).map((w) => ({ ...w, meanings: { ...w.meanings, tr: `şey ${w.key}` } }));
    for (let s = 0; s < 20; s++) {
      for (const q of flightRound([...loans, ...own], 'beginner', `tr-${s}`, new Map(), 'tr')!) {
        expect(q.key).not.toContain('loan');
        expect(q.options.every((o) => 'tr' in o.meanings && !o.ku.includes('loan'))).toBe(true);
      }
    }
  });
});

describe('what a reader takes for the same', () => {
  it('is the same Kurdish, or a sense in common in one language', () => {
    expect(flightClash({ ku: 'Av', meanings: { en: 'water' } }, { ku: 'av', meanings: { en: 'river' } })).toBe(true);
    expect(flightClash({ ku: 'gir', meanings: { en: 'large (in size)' } }, { ku: 'mezin', meanings: { en: 'big or large' } })).toBe(true);
    expect(flightClash({ ku: 'çûn', meanings: { en: 'to go' } }, { ku: 'hatin', meanings: { en: 'to come' } })).toBe(false);
    expect(flightClash({ ku: 'a', meanings: { en: 'one', de: 'Haus' } }, { ku: 'b', meanings: { en: 'two', de: 'haus' } })).toBe(true);
  });
});

describe('a question as the player sees it', () => {
  const [q] = flightRound(deck(60, () => 1), 'beginner', 'view')!;

  it('says which cloud is right, since the app judges each try itself', () => {
    expect(flightView(q!).answer).toBe(q!.answer);
    expect(flightRight(q!, { choice: q!.answer })).toBe(true);
    expect(flightRight(q!, { choice: (q!.answer + 1) % q!.options.length })).toBe(false);
  });

  it('shows meanings in the reader’s language only when every cloud has it', () => {
    const view = { ask: 'meaning' as const, golden: false, answer: 0, ku: 'av', options: [{ en: 'water', de: 'Wasser' }, { en: 'fire' }] };
    expect(flightTexts(view, 'de').options).toEqual(['water', 'fire']);
    expect(flightTexts({ ...view, options: [{ en: 'water', de: 'Wasser' }, { en: 'fire', de: 'Feuer' }] }, 'de').options).toEqual(['Wasser', 'Feuer']);
    const word = flightTexts({ ask: 'word', golden: false, answer: 0, meanings: { en: 'water', de: 'Wasser' }, options: ['av', 'agir'] }, 'de');
    expect(word).toEqual({ prompt: 'Wasser', promptKurdish: false, options: ['av', 'agir'], optionsKurdish: true });
  });
});

describe('stars', () => {
  it('are one for finishing, two for four in five on the first try, three for every word', () => {
    expect(flightStars(10, 10)).toBe(3);
    expect(flightStars(8, 10)).toBe(2);
    expect(flightStars(7, 10)).toBe(1);
  });
});

describe('the page’s words and what it keeps', () => {
  it('reads every text from a key of its own', () => {
    expect(new Set(Object.values(FLIGHT_TEXT_SOURCES)).size).toBe(FLIGHT_TEXT_KEYS.length);
  });

  it('reads whatever a device kept as something it can use', () => {
    expect(readFlightSaved(null)).toEqual(FLIGHT_SAVED_DEFAULT);
    expect(readFlightSaved({ best: { streak: 4.6, stars: 9, score: -3 }, goals: { day: 20261212, done: ['five', 3] }, muted: true })).toEqual({
      best: { streak: 4, stars: 3, score: 0 },
      goals: { day: 20261212, done: ['five'] },
      muted: true,
    });
  });
});
