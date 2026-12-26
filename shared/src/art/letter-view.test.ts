import { describe, expect, it } from 'vitest';
import type { TreeSeason } from '../tree.js';
import type { LetterSpot } from './letter-sky.js';
import type { TreeSky } from './tree-scene.js';
import { LETTER_VIEW, LETTER_VIEW_FAR, LETTER_VIEW_FLIGHT, LETTER_VIEW_LEAVE, LETTER_VIEW_SEND, LETTER_VIEW_SPOTS, letterViewBox, letterViewDrifts, letterViewFlight, letterViewShift } from './letter-view.js';

const SPOTS: readonly LetterSpot[] = ['alone', 'own', 'visitor'];
const SEASONS: readonly TreeSeason[] = ['spring', 'summer', 'autumn', 'winter'];
const SKIES: readonly TreeSky[] = ['dawn', 'day', 'dusk', 'night'];
const middle = (spot: LetterSpot): { x: number; y: number } => {
  const box = letterViewBox(spot);
  return { x: box.left + box.size / 2, y: box.top + box.size / 2 };
};

describe('the wide window', () => {
  it.each(SPOTS)('has the whole bird inside its opening, its feet on the sill, at the spot “%s”', (spot) => {
    const { x, share } = LETTER_VIEW_SPOTS[spot];
    expect((x - share * 0.32) * LETTER_VIEW.width).toBeGreaterThan(LETTER_VIEW.opening.left);
    expect((x + share * 0.32) * LETTER_VIEW.width).toBeLessThan(LETTER_VIEW.opening.right);
    expect(LETTER_VIEW.sill).toBeGreaterThan(LETTER_VIEW.opening.bottom);
    expect(LETTER_VIEW.sill).toBeLessThan(LETTER_VIEW.height);
  });

  it('keeps two birds clear of each other', () => {
    expect(LETTER_VIEW_SPOTS.visitor.x - LETTER_VIEW_SPOTS.own.x).toBeGreaterThan(0.32);
  });

  it('moves a bird from one spot to the other and back to where it stood', () => {
    const there = letterViewShift('alone', 'own');
    const back = letterViewShift('own', 'alone');
    expect(there.scale * back.scale).toBeCloseTo(1);
    expect(there.x * LETTER_VIEW_SPOTS.alone.share + back.x * LETTER_VIEW_SPOTS.own.share).toBeCloseTo(0);
  });
});

describe('a flight over the valley', () => {
  it.each(SPOTS)('starts where the bird stands and ends far off over the mountains, from “%s”', (spot) => {
    const keys = letterViewFlight(spot);
    const [first, last] = [keys[0]!, keys[keys.length - 1]!];
    expect(first).toMatchObject({ at: 0, x: 0, y: 0, scale: 1, lean: 0, seen: 1 });
    expect(last.at).toBeCloseTo(1);
    expect(middle(spot).x + last.x).toBeCloseTo(LETTER_VIEW_FAR.x);
    expect(middle(spot).y + last.y).toBeCloseTo(LETTER_VIEW_FAR.y);
    expect(last.scale).toBeLessThan(0.12);
    expect(last.seen).toBeCloseTo(0);
  });

  it.each(SPOTS)('goes on without a jump, growing smaller all the way, from “%s”', (spot) => {
    const keys = letterViewFlight(spot);
    for (let i = 1; i < keys.length; i++) {
      const [a, b] = [keys[i - 1]!, keys[i]!];
      expect(b.at).toBeGreaterThan(a.at);
      expect(b.scale).toBeLessThanOrEqual(a.scale);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.08);
      expect(Math.abs(b.lean - a.lean)).toBeLessThan(9);
    }
  });

  it.each(SPOTS)('never carries the bird behind the frame, from “%s”', (spot) => {
    for (const k of letterViewFlight(spot)) {
      const half = LETTER_VIEW_SPOTS[spot].share * 0.32 * k.scale;
      expect((middle(spot).x + k.x + half) * LETTER_VIEW.width).toBeLessThan(LETTER_VIEW.opening.right);
      expect((middle(spot).x + k.x - half) * LETTER_VIEW.width).toBeGreaterThan(LETTER_VIEW.opening.left);
    }
  });

  it('has a visitor take off once it holds its letter, without fluttering on the spot first', () => {
    for (const play of Object.values(LETTER_VIEW_LEAVE)) {
      expect(play.poses[play.poses.length - 1]).toMatchObject({ 1: 'perched', 2: true });
      expect(play.poses.map(([, pose]) => pose)).not.toContain('wings-up');
      expect(play.moves[play.moves.length - 1]).toMatchObject({ at: 1, x: 0, y: 0, tilt: 0, sx: 1, sy: 1 });
      for (const keys of [play.moves.map((k) => k.at), play.poses.map(([at]) => at), play.letter.map((k) => k.at)]) expect([...keys].sort((a, b) => a - b)).toEqual(keys);
    }
  });

  it('answers a letter sent within five seconds, the flight and what goes before it together', () => {
    expect(LETTER_VIEW_SEND.ms + LETTER_VIEW_FLIGHT.ms).toBeLessThan(5000);
  });
});

describe('what the air carries past', () => {
  it('is never snow, over a valley that is always green', () => {
    for (const season of SEASONS) for (const sky of SKIES) expect(letterViewDrifts(season, sky).map((d) => d.sprite)).not.toContain('snow');
  });

  it('has stars at night, none of them on the moon', () => {
    for (const season of SEASONS) {
      const stars = letterViewDrifts(season, 'night').filter((d) => d.sprite === 'star');
      expect(stars.length).toBeGreaterThan(1);
      for (const { keys } of stars) expect(Math.hypot(keys[0]!.x - 0.23, keys[0]!.y - 0.153)).toBeGreaterThan(0.08);
    }
  });
});
