import { describe, expect, it } from 'vitest';
import { RING_PLACES, ringCatches, ringFront, ringLoops, ringOffset, ringPlace, ringRadius, ringSettle, ringStep, ringTowards, ringWrap } from './stamp-ring.js';

describe('stamp ring', () => {
  it('spaces a short list as an arc and a long one round the whole drum', () => {
    expect(ringLoops(5)).toBe(false);
    expect(ringStep(3)).toBe(360 / RING_PLACES);
    expect(ringStep(6)).toBe(60);
    expect(ringStep(12)).toBe(30);
  });

  it('stops an arc at its ends instead of wrapping it', () => {
    expect(ringOffset(0, 2, 3)).toBe(-2);
    expect(ringWrap(-0.4, 3)).toBe(0);
    expect(ringWrap(2.7, 3)).toBe(2);
    expect(ringSettle(1.8, 40, 3)).toBe(2);
    expect(ringTowards(2, 0, 3)).toBe(0);
  });

  it('wraps offsets so the last stamp stands just behind the first', () => {
    expect(ringOffset(0, 0, 9)).toBe(0);
    expect(ringOffset(8, 0, 9)).toBe(-1);
    expect(ringOffset(1, 8.5, 9)).toBeCloseTo(1.5);
    expect(ringOffset(4, 0, 8)).toBe(-4);
    expect(ringOffset(2, 0, 0)).toBe(0);
  });

  it('names the stamp in front and wraps positions', () => {
    expect(ringFront(2.4, 9)).toBe(2);
    expect(ringFront(8.6, 9)).toBe(0);
    expect(ringFront(-0.6, 9)).toBe(8);
    expect(ringWrap(-1, 9)).toBe(8);
  });

  it('turns neighbours away and darkens them, hiding the one right behind', () => {
    const front = ringPlace(0, 8);
    expect(front).toMatchObject({ angle: 0, across: 0, depth: 0, shade: 0, shown: true });
    const next = ringPlace(1, 8);
    expect(next.angle).toBe(45);
    expect(next.across).toBeCloseTo(Math.SQRT1_2);
    expect(next.shade).toBeCloseTo(0.5);
    expect(ringPlace(2, 8).shade).toBe(1);
    expect(ringPlace(-4, 8).shown).toBe(false);
  });

  it('sizes the drum so neighbours keep their gap', () => {
    const r = ringRadius(200, 20, 8);
    // the chord between two neighbours is the width plus the gap
    expect(2 * r * Math.tan(Math.PI / 8)).toBeCloseTo(220);
  });

  it('settles a slow release in place and carries a flick on, at most two stamps', () => {
    expect(ringSettle(3.3, 0.2, 9)).toBe(3);
    expect(ringSettle(3.3, 5, 9)).toBe(4);
    expect(ringSettle(3.3, -40, 9)).toBe(1);
  });

  it('catches a ring seen turning and leaves one still to the eye to its stamp', () => {
    expect(ringCatches(2.5, 3)).toBe(true);
    expect(ringCatches(2.98, 3)).toBe(true);
    expect(ringCatches(2.995, 3)).toBe(false);
    expect(ringCatches(-0.004, 0)).toBe(false);
    expect(ringCatches(1.5, null)).toBe(false);
  });

  it('jumps to a stamp the short way round', () => {
    expect(ringTowards(0, 8, 9)).toBe(-1);
    expect(ringTowards(8, 0, 9)).toBe(9);
    expect(ringTowards(2, 4, 9)).toBe(4);
  });
});
