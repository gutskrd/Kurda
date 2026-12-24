import { describe, expect, it } from 'vitest';
import { ROJ_CORNERS, ROJ_PAGE_MAX, ROJ_STICKERS_MAX, ROJ_TEXTS_MAX, ROJ_TEXT_MAX, checkRojLayers } from '@kurda/shared';
import { clearOf, drawOrder, fitSpot, freeCorner, groundFor, layersOf, moved, onGround, pageOf, raised, rewritten, roomFor, shutCorners, spotOf, startSize, steppedSpot, stepsFor, textWidth, traded, withPage, withSticker, withText, withWord, type Thing } from './make';
import { SMALL, smallAt } from './stage';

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

  it('leaves the day’s word upright and at its size', () => {
    const [word] = withWord([], 'tea');
    expect(spotOf(moved(word!, { x: 300, y: 300, size: 4, turn: 40 }))).toEqual({ x: 300, y: 300, size: 1, turn: 0 });
    expect(stepsFor(word!)).toEqual(['up', 'down', 'left', 'right']);
  });

  it('keeps the small picture and the day’s word off each other, whichever was moved last', () => {
    const [word] = withWord([], 'tea');
    for (const corner of ROJ_CORNERS) {
      const { x, y } = smallAt(corner);
      const over = moved(word!, { x: x + SMALL.width / 2 + 30, y: y + SMALL.height / 2 - 40, size: 1, turn: 0 });
      const [end, side] = corner.split('-');
      expect(freeCorner([over], corner)).toBe(`${end}-${side === 'left' ? 'right' : 'left'}`);
      const [away] = clearOf([over], corner);
      expect(freeCorner([away!], corner)).toBe(corner);
      expect(spotOf(away!)).not.toEqual(spotOf(over));
    }
    expect(freeCorner([word!], 'top-left')).toBe('top-left');
    expect(clearOf([word!], 'top-left')).toEqual([word]);
  });

  it('leaves words and stickers on the small picture where they were put', () => {
    const { x, y } = smallAt('top-left');
    const things = withSticker([], 'heart').map((t) => moved(t, { x: x + 100, y: y + 100, size: 280, turn: 0 }));
    expect(freeCorner(things, 'top-left')).toBe('top-left');
    expect(clearOf(things, 'top-left')).toEqual(things);
  });

  it('lands every new thing clear of the small picture and of what is already there', () => {
    for (const corner of ROJ_CORNERS) {
      const things = withWord(withSticker(withSticker(withText([], words('Roj baş'), corner), 'heart', corner), 'star', corner), 'tea', corner);
      const boxes = things.map((t) => (t.kind === 'word' ? { ...t.at, w: 300, h: 300 } : t.kind === 'sticker' ? { ...t.at, w: t.at.size, h: t.at.size } : { ...t.at, w: 500, h: 160 }));
      const { x, y } = smallAt(corner);
      boxes.push({ x: x + SMALL.width / 2, y: y + SMALL.height / 2, w: SMALL.width, h: SMALL.height } as never);
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, corner).toBe(true)),
      );
    }
  });

  it('says which corner the small picture stands in once it left the first', () => {
    expect(layersOf([], 'top-left')).not.toHaveProperty('corner');
    expect(layersOf([], 'bottom-left').corner).toBe('bottom-left');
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

  it('breaks a text’s lines in the same places at every size', () => {
    for (const text of ['Roj baş', 'a'.repeat(50), 'a'.repeat(200)]) {
      const across = (size: number): number => textWidth({ text, size }) / size;
      expect(textWidth({ text, size: startSize(text) })).toBeCloseTo(940);
      expect(across(40)).toBeCloseTo(across(200));
    }
  });

  it('sizes changed words afresh unless they were sized by hand', () => {
    const [thing] = withText([], words('Silav'));
    const at = (thing as Extract<Thing, { kind: 'text' }>).at;
    expect(rewritten(at, words('a'.repeat(150))).size).toBe(startSize('a'.repeat(150)));
    expect(rewritten({ ...at, size: 180 }, words('a'.repeat(150))).size).toBe(180);
  });
});

describe('a photo and its page of words', () => {
  const page = { text: 'Roj baş', ground: 'clay', font: 'book' } as const;

  it('are kept as the server takes them, with the corner of the small one', () => {
    const layers = layersOf(withWord([], 'tea'), 'bottom-left', page);
    expect(layers).toMatchObject({ corner: 'bottom-left', page });
    expect(checkRojLayers(layers, 'photo')).toEqual({ ok: true, value: layers });
    expect(layersOf([], 'top-left', null)).not.toHaveProperty('page');
  });

  it('trade which one is seen first, and back', () => {
    expect(traded(page)).toEqual({ ...page, first: true });
    expect(traded(traded(page))).toEqual(page);
  });

  it('start as words read from the top down, large as they were', () => {
    const lower = withText([], words('Dapîra min'))[0]!;
    const upper = withText([lower], { ...words('Roj baş'), font: 'hand' })[1]!;
    const things = [moved(lower, { ...spotOf(lower), y: 1200 }), moved(upper, { ...spotOf(upper), y: 400 }), ...withSticker([], 'heart')];
    expect(pageOf(things, 'tea')).toEqual({ text: 'Roj baş\nDapîra min', ground: 'tea', font: 'hand', first: true });
    expect(pageOf(withSticker([], 'heart'), 'tea')).toBeNull();
    expect(pageOf(Array.from({ length: 3 }, () => withText([], words('a'.repeat(ROJ_PAGE_MAX / 2)))[0]!), 'tea')).toBeNull();
  });

  it('go back to words on a ground as they lay there, or as new texts once they were changed', () => {
    const were = withText(withText([], words('Roj baş')), words('Silav')).map((t, i) => moved(t, { ...spotOf(t), y: 500 + i * 300, turn: 20 }));
    const made = pageOf(were, 'meadow')!;
    const back = withPage(withSticker([], 'heart'), made, were);
    expect(back.map((t) => t.at)).toEqual([expect.anything(), ...were.map((t) => t.at)]);
    expect(new Set(back.map((t) => t.key)).size).toBe(3);
    const changed = withPage([], { ...made, ground: 'clay', text: 'Peyvên nû' }, were);
    expect(changed).toMatchObject([{ at: { text: 'Peyvên nû', ink: 'black', turn: 0 } }]);
    const long = 'Peyvek dirêj '.repeat(21).trim();
    const pieces = withPage([], { ...made, text: long }, []);
    expect(pieces.every((t) => t.kind === 'text' && t.at.text.length <= ROJ_TEXT_MAX)).toBe(true);
    expect(pieces.map((t) => (t.kind === 'text' ? t.at.text : '')).join(' ')).toBe(long);
  });

  it('keep the small one off the day’s word, which is tapped to be heard', () => {
    expect(shutCorners({ word: null })).toEqual([]);
    const { x, y } = smallAt('bottom-right');
    expect(shutCorners({ word: { id: 'tea', x: x + SMALL.width / 2, y: y + SMALL.height / 2 } })).toEqual(['bottom-right']);
  });
});
