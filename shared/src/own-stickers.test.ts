import { describe, expect, it } from 'vitest';
import { CUT_BOX, CUT_POINTS_MAX, CUT_SHAPES, cutLine, cutPath, cutsSomething, isAnySticker, isOwnSticker, ownSticker, ownStickerId, ownStickerPath, readCut, writeCut } from './own-stickers.js';

const ID = '0d66adef-c9d7-45c8-9b1f-406fc7fd8334';
const ring = (count: number, far = 300): number[] =>
  Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2).flatMap((turn) => [500 + far * Math.cos(turn), 500 + far * Math.sin(turn)]);

describe('the names of stickers people made', () => {
  it('are told from the app’s own and from anything else', () => {
    expect([isOwnSticker(ownSticker(ID)), isOwnSticker('tulips'), isAnySticker('tulips'), isAnySticker(ownSticker(ID))]).toEqual([true, false, true, true]);
    for (const wrong of ['own:', 'own:1', `own:${ID.toUpperCase()}`, `own:${ID}/..`, `${ID}`, null, 4, {}]) expect(isAnySticker(wrong), String(wrong)).toBe(false);
  });
  it('fit where a kind is stored, and lead to the picture', () => {
    expect(ownSticker(ID).length).toBeLessThanOrEqual(40);
    expect([ownStickerId(ownSticker(ID)), ownStickerPath(ownSticker(ID))]).toEqual([ID, `/stickers/${ID}`]);
  });
});

describe('a cut', () => {
  it('is read back as it was written', () => {
    for (const shape of CUT_SHAPES) expect(readCut(writeCut(shape))).toBe(shape);
    const line = cutLine(ring(40));
    expect(readCut(writeCut(line))).toEqual(line);
  });
  it('is refused when it is no shape, leaves the square, has half a point or too many, or goes round nothing', () => {
    const many = Array.from({ length: CUT_POINTS_MAX + 1 }, (_, i) => ring(CUT_POINTS_MAX + 1)[i * 2]!).flatMap((x, i) => [Math.round(x), i]);
    for (const wrong of ['', 'circle', 'line:', 'line:1.2', 'line:0.0.1001.0.500.900', 'line:0.0.900.0.500', 'line:0.0.10.0.10.10', `line:${many.join('.')}`, 'line:-5.0.900.0.500.900', undefined, 7, ['round']])
      expect(readCut(wrong), String(wrong).slice(0, 40)).toBeNull();
  });
  it('drawn by a finger keeps its shape with few enough points to send', () => {
    // a trembling hand and a thousand touches
    const drawn = ring(1200).map((v, i) => v + Math.sin(i * 1.7) * 2);
    const line = cutLine(drawn);
    expect(line.length / 2).toBeLessThanOrEqual(CUT_POINTS_MAX);
    expect(line.length / 2).toBeGreaterThan(12);
    for (let i = 0; i < line.length; i += 2) expect(Math.abs(Math.hypot(line[i]! - 500, line[i + 1]! - 500) - 300)).toBeLessThan(5);
    expect(cutsSomething(line)).toBe(true);
    expect(cutLine([-40, 20, 1300, 20, 500, 900])).toEqual([0, 20, CUT_BOX, 20, 500, 900]);
  });
  it('that is only a tap or a stroke goes round nothing', () => {
    expect([cutsSomething([500, 500]), cutsSomething(cutLine([100, 100, 500, 104, 900, 100]))]).toEqual([false, false]);
  });
  it('is one closed path inside the square', () => {
    for (const cut of [...CUT_SHAPES, cutLine(ring(30))]) {
      const d = cutPath(cut);
      expect(d).toMatch(/^M[\d.]+ [\d.]+[^M]*Z$/);
      expect(d).not.toMatch(/NaN|undefined/);
    }
  });
});
