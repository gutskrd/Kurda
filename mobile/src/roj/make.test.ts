import { describe, expect, it } from 'vitest';
import { ROJ_STICKERS_MAX, ROJ_TEXTS_MAX, checkRojLayers } from '@kurda/shared';
import { drawOrder, fitSpot, groundFor, layersOf, moved, onGround, raised, rewritten, roomFor, settledTurn, spotOf, startSize, steppedSpot, stepsFor, withSticker, withText, withWord, type Thing } from './make';

const words = (text: string) => ({ text, font: 'clean', ink: 'white', plate: false }) as const;

describe('laying things over a Roj', () => {
  it('keeps the server’s rules whatever was done to them', () => {
    let things: Thing[] = [];
    things = withText(things, words('Roj baş'));
    things = withSticker(things, 'heart');
    things = withWord(things, 'tea');
    things = things.map((t) => moved(t, { x: 5000, y: -900, size: 9999, turn: 725 }));
    const checked = checkRojLayers(layersOf(things), 'photo');
    expect(checked).toEqual({ ok: true, value: layersOf(things) });
  });

  it('holds a thing where it can still be taken hold of', () => {
    const [sticker] = withSticker([], 'heart');
    expect(fitSpot(sticker!, { x: -400, y: 9000, size: 1, turn: 0 })).toEqual({ x: 40, y: 1738, size: 120, turn: 0 });
  });

  it('straightens what is nearly straight and takes the short way round', () => {
    expect(settledTurn(3)).toBe(0);
    expect(settledTurn(-94)).toBe(-90);
    expect(settledTurn(20)).toBe(20);
    expect(settledTurn(350)).toBe(-10);
  });

  it('leaves the day’s word upright and at its size', () => {
    const [word] = withWord([], 'tea');
    expect(spotOf(moved(word!, { x: 300, y: 300, size: 4, turn: 40 }))).toEqual({ x: 300, y: 300, size: 1, turn: 0 });
    expect(stepsFor(word!)).toEqual(['up', 'down', 'left', 'right']);
  });

  it('has one word of the day, and says when texts and stickers are full', () => {
    expect(withWord(withWord([], 'tea'), 'tree').map((t) => (t.kind === 'word' ? t.at.id : null))).toEqual(['tree']);
    let things: Thing[] = [];
    for (let i = 0; i < ROJ_TEXTS_MAX; i++) things = withText(things, words(`${i}`));
    for (let i = 0; i < ROJ_STICKERS_MAX; i++) things = withSticker(things, 'heart');
    expect(roomFor(things, 'text')).toBe(false);
    expect(roomFor(things, 'sticker')).toBe(false);
    expect(roomFor(things, 'word')).toBe(true);
    expect(new Set(things.map((t) => t.key)).size).toBe(things.length);
  });

  it('starts long texts smaller', () => {
    expect(startSize('Roj baş')).toBeGreaterThan(startSize('a'.repeat(50)));
    expect(startSize('a'.repeat(50))).toBeGreaterThan(startSize('a'.repeat(200)));
  });

  it('draws in the order it is kept, the one just touched in front of its kind', () => {
    const things = withWord(withText(withSticker(withSticker([], 'heart'), 'star'), words('Silav')), 'tea');
    const first = things[0]!;
    expect(drawOrder(raised(things, first.key)).map((t) => (t.kind === 'sticker' ? t.at.kind : t.kind))).toEqual(['star', 'heart', 'text', 'word']);
  });

  it('steps for a screen reader', () => {
    expect(steppedSpot({ x: 500, y: 500, size: 100, turn: 0 }, 'bigger').size).toBeCloseTo(120);
    expect(steppedSpot({ x: 500, y: 500, size: 100, turn: 0 }, 'turnLeft').turn).toBe(-15);
  });

  it('keeps words legible on another ground, and leaves a colour that was chosen', () => {
    const plain = withText([], words('Silav'));
    const chosen = withText(plain, { ...words('Rose'), ink: 'rose' });
    expect(onGround(chosen, 'white', 'black').map((t) => (t.kind === 'text' ? t.at.ink : null))).toEqual(['black', 'rose']);
  });

  it('starts words on the ground of the hour', () => {
    expect([6, 12, 18, 23, 2].map(groundFor)).toEqual(['dawn', 'meadow', 'tea', 'night', 'night']);
  });

  it('sizes changed words afresh unless they were sized by hand', () => {
    const [thing] = withText([], words('Silav'));
    const at = (thing as Extract<Thing, { kind: 'text' }>).at;
    expect(rewritten(at, words('a'.repeat(150))).size).toBe(startSize('a'.repeat(150)));
    expect(rewritten({ ...at, size: 180 }, words('a'.repeat(150))).size).toBe(180);
  });
});
