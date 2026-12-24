import { expect, it } from 'vitest';
import { DAY_WORDS, dayWord, dayWordKurdish } from './day-word.js';

it('brings every word once before any comes again, a new one each day', () => {
  expect(new Set(DAY_WORDS).size).toBe(DAY_WORDS.length);
  const start = Date.parse('2026-12-01T00:00:00Z');
  const days = Array.from({ length: DAY_WORDS.length + 1 }, (_, i) => dayWord(new Date(start + i * 86_400_000).toISOString().slice(0, 10)));
  expect(new Set(days.slice(0, -1)).size).toBe(DAY_WORDS.length);
  expect(days.at(-1)).toBe(days[0]);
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
