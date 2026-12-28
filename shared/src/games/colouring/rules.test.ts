import { describe, expect, it } from 'vitest';
import { GAME_DIFFICULTIES } from '../solo.js';
import { dealColouring, onlyHeard, paintsAt, picturesAt } from './rules.js';

describe('a round of the colouring game', () => {
  it.each(GAME_DIFFICULTIES)('%s: is one whole look of its picture, with a pot for every colour in it', (difficulty) => {
    for (const picture of picturesAt(difficulty)) {
      for (let seed = 0; seed < 20; seed++) {
        const round = dealColouring(picture, difficulty, String(seed));
        expect(round.asks.map((a) => a.part)).toEqual(picture.parts.map((p) => p.id));
        expect(picture.looks.map(String)).toContain(String(round.asks.map((a) => a.paint)));
        expect(round.painted).toEqual(picture.given ?? {});
        for (const { paint } of round.asks) expect(round.pots).toContain(paint);
        expect(new Set(round.pots).size).toBe(round.pots.length);
        for (const pot of round.pots) expect(paintsAt(difficulty)).toContain(pot);
      }
    }
  });

  it('is dealt the same for the same seed, and in every one of its looks over many', () => {
    const picture = picturesAt('intermediate')[0]!;
    expect(dealColouring(picture, 'intermediate', 'a')).toEqual(dealColouring(picture, 'intermediate', 'a'));
    const dealt = new Set(Array.from({ length: 200 }, (_, i) => String(dealColouring(picture, 'intermediate', String(i)).asks.map((a) => a.paint))));
    expect(dealt.size).toBe(picture.looks.length);
  });

  it('gives more pots as it gets harder, and only the hardest says the colour without writing it', () => {
    const pots = GAME_DIFFICULTIES.map((d) => dealColouring(picturesAt(d)[0]!, d, 'a').pots.length);
    expect(pots).toEqual([6, 8, 11]);
    expect(GAME_DIFFICULTIES.map(onlyHeard)).toEqual([false, false, true]);
  });
});
