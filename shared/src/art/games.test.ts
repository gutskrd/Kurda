import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../letter-paper.js';
import { EXERCISE_COVERS, GAME_EMBLEMS, type CoverName } from './game-hues.js';
import { gameEmblemGround, gameGroundTones } from './games.js';

describe('the page a game is played on', () => {
  const pages = (['light', 'dark'] as const).flatMap((scheme) => [...GAME_EMBLEMS, ...EXERCISE_COVERS, '#86bdb1' as const].map((of) => ({ of, scheme, ...gameGroundTones(of, scheme) })));

  it('carries writing that reads on it and on its paler disc, by day and by night', () => {
    for (const { of, scheme, base, disc, ink, inkSoft, alarm } of pages) {
      for (const under of [base, disc]) {
        for (const over of [ink, inkSoft, alarm]) expect(contrastRatio(over, under), `${of} ${scheme} ${over} on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('is calmer than the cover it takes its colour from, and dark by night', () => {
    const chroma = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
      return Math.max(r, g, b) - Math.min(r, g, b);
    };
    for (const { of, scheme, base, dark } of pages) {
      expect(dark).toBe(scheme === 'dark');
      expect(contrastRatio('#ffffff', base) > 7, `${of} ${scheme}`).toBe(dark);
      const cover = of.startsWith('#') ? of : gameEmblemGround(of as CoverName);
      expect(chroma(base), `${of} ${scheme}`).toBeLessThan(Math.max(40, chroma(cover) / 2));
    }
  });
});
