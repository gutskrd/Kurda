import { describe, expect, it } from 'vitest';
import { ROJ_GROUNDS, ROJ_INKS } from '../roj.js';
import { ROJ_GROUND_COLOUR, ROJ_GROUND_INK, rojGroundSvg } from './roj-grounds.js';

describe('the grounds words stand on', () => {
  it('paints every ground in flat planes, small enough to draw at once', () => {
    for (const ground of ROJ_GROUNDS) {
      const svg = rojGroundSvg({ ground, width: 360, height: 640 });
      expect(svg).toMatch(/^<svg [^>]*width="360" height="640" viewBox="0 0 1000 1778"/);
      expect(svg).not.toMatch(/NaN|undefined|Gradient|filter/);
      expect(svg.length).toBeLessThan(14_000);
      expect(ROJ_INKS).toContain(ROJ_GROUND_INK[ground]);
      expect(ROJ_GROUND_COLOUR[ground]).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('keeps the kilim dark behind the writer’s name: its cream is only what faces the words', () => {
    const kilim = rojGroundSvg({ ground: 'tea' });
    expect(kilim.match(/#E9C58B/g)).toHaveLength(4);
    expect(kilim).not.toContain('#F4E3C2');
  });

  it('paints the same ground the same way every time', () => {
    expect(rojGroundSvg({ ground: 'night' })).toBe(rojGroundSvg({ ground: 'night' }));
  });

  it('keeps the stars of the night off the words and the writer’s name', () => {
    const stars = [...rojGroundSvg({ ground: 'night' }).matchAll(/<circle cx="[\d.]+" cy="([\d.]+)" r="([\d.]+)"/g)].map(([, y, r]) => ({ top: Number(y) - Number(r), foot: Number(y) + Number(r) }));
    expect(stars.length).toBeGreaterThan(12);
    for (const { top, foot } of stars) {
      expect(top).toBeGreaterThan(176);
      expect(foot).toBeLessThan(470);
    }
  });
});
