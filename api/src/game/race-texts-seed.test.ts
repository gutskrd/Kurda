/** The typing race's built-in texts as the shipped content gives them: enough in every variety and length, all raceable. */
import { describe, expect, it } from 'vitest';
import { RACE_TEXT_BANDS, raceReady, raceTextsFrom, typingDialectOf, type BuiltInRaceText } from '@kurda/shared';
import { readRaceTextInputs } from './race-texts-seed.js';

describe('built-in race texts from the content files', () => {
  let texts: BuiltInRaceText[] = [];

  it('reads the stories, lessons, proverbs and riddles', async () => {
    texts = raceTextsFrom(await readRaceTextInputs());
    expect(new Set(texts.map((t) => t.source))).toEqual(new Set(['story', 'lesson', 'proverb', 'riddle']));
  });

  it('gives each variety at least a hundred texts at every length, so no racer meets an empty pool', () => {
    for (const language of ['kmr', 'ckb'] as const) {
      for (const difficulty of [1, 2, 3] as const) {
        const count = texts.filter((t) => t.language === language && t.difficulty === difficulty).length;
        expect(count, `${language} length ${difficulty}`).toBeGreaterThanOrEqual(100);
      }
    }
  });

  it('keeps every text raceable in its variety, within its length, and with a title', () => {
    for (const t of texts) {
      expect(raceReady(t.body, typingDialectOf(t.language)), t.key).toBe(t.body);
      expect(t.body.length, t.key).toBeLessThanOrEqual(RACE_TEXT_BANDS[t.difficulty].max);
      expect(t.body, t.key).not.toMatch(/[:,;]$/);
      expect(t.title.trim(), t.key).not.toBe('');
    }
    expect(new Set(texts.map((t) => t.key)).size).toBe(texts.length);
  });

  // a road story has no Soranî name yet, so its Soranî passages go by the name the Stories screen shows
  it('names a Soranî lesson, proverb and riddle text in Soranî', () => {
    for (const t of texts.filter((x) => x.language === 'ckb' && x.source !== 'story')) expect(t.title, t.key).not.toMatch(/[A-Za-z]/);
  });
});
