import { expect, it } from 'vitest';
import {
  DAY_WORDS,
  DAY_WORD_RESTS,
  afterAsking,
  canHandInDayWord,
  dayWord,
  dayWordChoices,
  dayWordKind,
  dayWordKurdish,
  dayWordToAsk,
  isDayWord,
  type MetDayWord,
} from './day-word.js';

it('brings every word once before any comes again, a new one each day', () => {
  expect(new Set(DAY_WORDS).size).toBe(DAY_WORDS.length);
  const start = Date.parse('2026-12-01T00:00:00Z');
  const days = Array.from({ length: DAY_WORDS.length + 1 }, (_, i) => dayWord(new Date(start + i * 86_400_000).toISOString().slice(0, 10)));
  expect(new Set(days.slice(0, -1)).size).toBe(DAY_WORDS.length);
  expect(days.at(-1)).toBe(days[0]);
});

it('lasts half a year before a word returns, and puts things of one kind days apart', () => {
  expect(DAY_WORDS.length).toBeGreaterThan(182);
  DAY_WORDS.forEach((id, i) => {
    const next = [1, 2, 3].map((d) => dayWordKind(DAY_WORDS[(i + d) % DAY_WORDS.length]!));
    expect(next, id).not.toContain(dayWordKind(id));
  });
});

it('never asks for a picture of a person, of something private, or of something dangerous', () => {
  const close = ['hand', 'foot', 'eye', 'ear', 'nose', 'tooth', 'heart', 'sock', 'shirt', 'dress', 'trousers', 'ring', 'bed', 'house', 'school', 'letter', 'ticket', 'money', 'medicine'];
  const dangerous = ['fire', 'snake', 'wolf', 'bear', 'knife'];
  for (const id of [...close, ...dangerous]) expect(isDayWord(id), id).toBe(false);
});

it('is the same for everyone on a day, and refuses what is no day', () => {
  expect(dayWord('2027-03-21')).toBe(dayWord('2027-03-21'));
  expect(() => dayWord('soon')).toThrow(RangeError);
});

it('names each word in both Kurdishes', () => {
  expect([dayWordKurdish('tea', 'kmr'), dayWordKurdish('tea', 'ckb')]).toEqual(['çay', 'چا']);
  for (const id of DAY_WORDS) {
    expect(dayWordKurdish(id, 'kmr'), id).toMatch(/^[a-zçêîşû' ]+$/i);
    expect(dayWordKurdish(id, 'ckb'), id).toMatch(/[\u0600-\u06ff]/);
  }
});

const met = (word: MetDayWord['word'], metOn: string, known = 0, askedOn: string | null = null): MetDayWord => ({ word, metOn, known, askedOn });

it('asks yesterday’s word the day after it was met, once, and not on its own day', () => {
  const word = dayWord('2026-12-23');
  expect(dayWordToAsk([met(word, '2026-12-23')], '2026-12-23')).toBeNull();
  expect(dayWordToAsk([met(word, '2026-12-23')], '2026-12-24')).toBe(word);
  expect(dayWordToAsk([met(word, '2026-12-23', 1, '2026-12-24')], '2026-12-24')).toBeNull();
  expect(dayWordToAsk([], '2026-12-24')).toBeNull();
});

it('lets a word rest longer each time it is known, and starts over after a miss', () => {
  let word = met('tea', '2026-01-01');
  let day = Date.parse('2026-01-01T00:00:00Z');
  for (const rest of DAY_WORD_RESTS) {
    const at = (days: number): string => new Date(day + days * 86_400_000).toISOString().slice(0, 10);
    expect(dayWordToAsk([word], at(rest - 1)), `before ${rest}`).toBeNull();
    // the day whose own word it is asks nothing about it
    const on = dayWord(at(rest)) === 'tea' ? at(rest + 1) : at(rest);
    expect(dayWordToAsk([word], on), `after ${rest}`).toBe('tea');
    word = afterAsking(word, true, on);
    day = Date.parse(`${on}T00:00:00Z`);
  }
  expect(word.known).toBe(DAY_WORD_RESTS.length);
  expect(afterAsking(word, false, '2027-01-01')).toEqual({ ...word, known: 0, askedOn: '2027-01-01' });
});

it('takes the word furthest past its rest when several are due', () => {
  const words = [met('tea', '2026-12-01', 2, '2026-12-14'), met('tree', '2026-12-01', 1, '2026-12-14'), met('shoe', '2026-12-23')];
  expect(dayWordToAsk(words, '2026-12-24')).toBe('tree');
});

it('asks a word among three things that are nothing alike, wherever it falls', () => {
  const places = new Set<number>();
  for (const id of DAY_WORDS) {
    for (const day of ['2026-12-24', '2026-12-25', '2027-02-01']) {
      const three = dayWordChoices(id, day);
      expect(three).toHaveLength(3);
      expect(three).toContain(id);
      expect(new Set(three.map(dayWordKind)).size, three.join()).toBe(3);
      expect(dayWordChoices(id, day)).toEqual(three);
      places.add(three.indexOf(id));
    }
  }
  expect(places).toEqual(new Set([0, 1, 2]));
  expect(new Set(dayWordChoices('tea', '2026-12-24', [met('cat', '2026-12-01'), met('key', '2026-12-02')]))).toEqual(new Set(['tea', 'cat', 'key']));
});

it('gives every word one kind', () => {
  for (const id of DAY_WORDS) expect(dayWordKind(id), id).toBeTruthy();
  expect([isDayWord('tea'), isDayWord('wolf'), isDayWord(3)]).toEqual([true, false, false]);
});

it('takes a day’s word for a fortnight, and a day early for the east', () => {
  const now = new Date('2026-12-24T13:00:00Z');
  expect(['2026-12-25', '2026-12-24', '2026-12-10'].map((d) => canHandInDayWord(d, now))).toEqual([true, true, true]);
  expect(['2026-12-26', '2026-12-09', 'soon', '2026-12-2', '2026-13-40'].map((d) => canHandInDayWord(d, now))).toEqual([false, false, false, false, false]);
});
