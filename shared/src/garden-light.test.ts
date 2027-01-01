import { describe, expect, it } from 'vitest';
import { gardenLampLight, gardenLamps, gardenLight, gardenLightAt, litColor } from './garden-light.js';

const at = (h: number, m = 0) => gardenLightAt(h * 60 + m);

describe('the garden’s light through the day', () => {
  it('leaves the painting as it is through the day and lights no lamps', () => {
    for (const h of [8, 12, 16]) expect(at(h)).toEqual({ part: 'day', color: '#ffffff', alpha: 0, glow: 0 });
  });

  it('turns rosy at dawn, warm in the evening, blue-grey at dusk and blue at night, the lamps brightening as it darkens', () => {
    expect(at(6, 15)).toMatchObject({ part: 'dawn', color: '#ff8f7a' });
    expect(at(18, 30)).toMatchObject({ part: 'evening', color: '#ff9a3a' });
    expect(at(19, 45)).toMatchObject({ part: 'dusk', color: '#4f6d96' });
    expect(at(23)).toMatchObject({ part: 'night', color: '#17386f', glow: 1 });
    expect(at(2)).toEqual(at(23));
    const glows = [at(12), at(18, 30), at(19, 45), at(22)].map((l) => l.glow);
    expect(glows).toEqual([...glows].sort((a, b) => a - b));
  });

  it('passes from one light to the next with no jump, and never through white on the way into a colour', () => {
    let last = at(0);
    for (let m = 1; m < 24 * 60; m++) {
      const now = gardenLightAt(m);
      expect(Math.abs(now.alpha - last.alpha)).toBeLessThan(0.01);
      expect(Math.abs(now.glow - last.glow)).toBeLessThan(0.02);
      last = now;
    }
    expect(at(17, 30).color).toBe('#ff9a3a');
    expect(at(17, 30).alpha).toBeGreaterThan(0);
  });

  it('follows the learner’s own clock, wraps at midnight, and leaves a look with its own night alone', () => {
    expect(gardenLight(new Date(2027, 2, 21, 22, 0))).toEqual(at(22));
    expect(gardenLightAt(24 * 60 + 60)).toEqual(at(1));
    expect(gardenLight(new Date(2027, 2, 21, 22, 0), 'night')).toBeNull();
    expect(gardenLight(new Date(2027, 2, 21, 22, 0), 'volcano')).toBeNull();
    expect(gardenLight(new Date(2027, 2, 21, 22, 0), 'winter')).not.toBeNull();
  });

  it('sees a colour in the light as the painting is seen, white taking the light’s own colour', () => {
    expect(litColor('#1592c3', at(12))).toBe('#1592c3');
    expect(litColor('#1592c3', null)).toBe('#1592c3');
    expect(litColor('#ffffff', { part: 'night', color: '#000000', alpha: 0.5, glow: 1 })).toBe('#808080');
    expect(litColor('#ffffff', { part: 'night', color: '#17386f', alpha: 1, glow: 1 })).toBe('#17386f');
    expect(litColor('#000000', at(23))).toBe('#000000');
  });

  it('lights the hut’s window and lantern always, and the village fire and the oven only while they burn', () => {
    expect(gardenLamps()).toHaveLength(2);
    expect(gardenLamps(0)).toHaveLength(2);
    const [burning, glowing] = [gardenLamps(1), gardenLamps(2)];
    expect(burning).toHaveLength(3);
    expect(glowing[2]!.r).toBeLessThan(burning[2]!.r);
    for (const l of burning) {
      expect(l.x).toBeGreaterThan(0);
      expect(l.x).toBeLessThan(360);
      expect(l.y).toBeLessThan(460);
    }
    expect(gardenLamps(1, true)).toHaveLength(4);
    // the box their light is drawn in holds all of it, and is a small part of the meadow
    const lit = gardenLamps(1, true);
    const box = gardenLampLight(lit)!;
    for (const l of lit) {
      expect(l.x - l.r).toBeGreaterThanOrEqual(box.left);
      expect(l.y - l.r).toBeGreaterThanOrEqual(box.top);
      expect(l.x + l.r).toBeLessThanOrEqual(box.left + box.width + 1e-6);
      expect(l.y + l.r).toBeLessThanOrEqual(box.top + box.height + 1e-6);
    }
    expect(gardenLampLight([])).toBeNull();
  });
});
