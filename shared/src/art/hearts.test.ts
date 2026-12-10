/**
 * The lesson's glass hearts and the potion that fills them (hearts.ts): every picture valid and self-contained at the
 * sizes the apps show it, drawn in parts with stable ids that turn about points inside them, in the palette's colours
 * only, simpler as it gets smaller, and the flask filled to the level it is asked for.
 */
import { describe, expect, it } from 'vitest';
import {
  HEART_COLOURS,
  LESSON_HEART_PARTS,
  POTION_PARTS,
  heartArtLayerSvg,
  lessonHeartDrawing,
  lessonHeartSvg,
  potionDrawing,
  potionSvg,
  type HeartArtBox,
  type LessonHeartState,
} from './hearts.js';

/** Only what the phone's SVG renderer draws the same as a browser. */
const ALLOWED = new Set(['svg', 'title', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'clipPath', 'linearGradient', 'radialGradient', 'stop']);

/** The tags of a drawing in order, checked to open and close in step; throws on anything malformed. */
function tags(svg: string): string[] {
  const names: string[] = [];
  const open: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([A-Za-z][\w:-]*)((?:\s+[A-Za-z][\w:-]*="[^"<]*")*)\s*(\/?)>/g)) {
    const [, closing, name, , selfClosing] = m as unknown as [string, string, string, string, string];
    if (closing) {
      if (open.pop() !== name) throw new Error(`</${name}> out of order`);
      continue;
    }
    names.push(name);
    if (!selfClosing) open.push(name);
  }
  if (open.length) throw new Error(`<${open.at(-1)}> never closed`);
  return names;
}

/** A picture that stands alone: well formed, only allowed elements, every reference to an id in it, nothing foreign. */
function checkSvg(svg: string, label: string): void {
  const names = tags(svg);
  expect(names[0], label).toBe('svg');
  expect(names.filter((name) => !ALLOWED.has(name)), label).toEqual([]);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size, label).toBe(ids.length);
  for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids, label).toContain(ref);
  const foreign = /NaN|Infinity|undefined|https?:|<image|<script|<style|<text|<use|<pattern|<filter|<mask|data:|javascript:/;
  expect(foreign.test(svg.replace('http://www.w3.org/2000/svg', '')), label).toBe(false);
}

const colours = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}/g) ?? [])];
const elements = (svg: string): number => tags(svg).length;
const within = ([x, y]: readonly [number, number], box: HeartArtBox): boolean => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
const SIZES = [20, 28, 64, 128, 200] as const;
const STATES: readonly LessonHeartState[] = ['full', 'empty'];
const LEVELS = [0, 0.1, 0.5, 1] as const;
const PALETTE = new Set<string>(Object.values(HEART_COLOURS).flatMap((tone) => Object.values(tone)));

describe('the lesson heart', () => {
  it('draws full and empty at every size the apps show it as a picture that stands alone, the same each time', () => {
    for (const state of STATES) {
      for (const size of SIZES) {
        const svg = lessonHeartSvg({ state, size });
        expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" role="img"`), state).toBe(true);
        checkSvg(svg, `${state} ${size}`);
        expect(lessonHeartSvg({ state, size })).toBe(svg);
      }
    }
    expect(lessonHeartSvg({ state: 'full' })).not.toBe(lessonHeartSvg({ state: 'empty' }));
    // the empty heart is the socket alone, and the full one is the socket with its heart over it
    const parts = (svg: string): string[] => [...svg.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(parts(lessonHeartSvg({ state: 'empty' }))).toEqual(['socket']);
    expect(parts(lessonHeartSvg({ state: 'full' }))).toEqual(['socket', 'heart']);
  });

  it('is drawn in parts with stable ids, back to front, each standing alone in its own box', () => {
    expect(LESSON_HEART_PARTS).toEqual(['socket', 'heart', 'left', 'right', 'shards', 'shine']);
    for (const size of SIZES) {
      const drawing = lessonHeartDrawing({ size, idPrefix: 'lh' });
      expect(drawing.view).toEqual({ x: 0, y: 0, w: 120, h: 120 });
      expect(Object.keys(drawing.layers)).toEqual([...LESSON_HEART_PARTS]);
      expect(Object.keys(drawing.pivots)).toEqual([...LESSON_HEART_PARTS]);
      const holder = new Map<string, string>();
      for (const part of LESSON_HEART_PARTS) {
        const layer = drawing.layers[part];
        expect(layer.id).toBe(part);
        expect(layer.box.w, `${size} ${part}`).toBeGreaterThan(0);
        expect(layer.box.h, `${size} ${part}`).toBeGreaterThan(0);
        expect(layer.markup.length, `${size} ${part}`).toBeGreaterThan(0);
        const svg = heartArtLayerSvg(layer);
        checkSvg(svg, `${size} ${part}`);
        for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
          expect(holder.get(id!), `${id} in ${part} and ${holder.get(id!)}`).toBeUndefined();
          holder.set(id!, part);
          expect(id!.startsWith(`lh${part}`), id).toBe(true);
        }
      }
    }
  });

  it('breaks in two halves that tip apart about their own lower tips, and keeps every pivot inside its part', () => {
    for (const size of SIZES) {
      const { pivots, layers } = lessonHeartDrawing({ size });
      for (const part of LESSON_HEART_PARTS) expect(within(pivots[part], layers[part].box), `${size} ${part}`).toBe(true);
      expect(pivots.left[0]).toBeLessThan(pivots.right[0]);
      // the halves turn about the bottom of the heart, so the crack opens from the top as they fall apart
      for (const half of ['left', 'right'] as const) expect(pivots[half][1], half).toBeGreaterThan(layers.heart.box.y + layers.heart.box.h * 0.85);
      // each half lies on its own side, the two together covering the whole heart
      expect(layers.left.box.x).toBeLessThan(layers.right.box.x);
      expect(layers.left.box.x + layers.left.box.w).toBeLessThan(layers.right.box.x + layers.right.box.w);
      expect(layers.left.box.x).toBeLessThanOrEqual(layers.heart.box.x + 1);
      expect(layers.right.box.x + layers.right.box.w).toBeGreaterThanOrEqual(layers.heart.box.x + layers.heart.box.w - 1);
    }
  });

  it('draws less as it gets smaller and keeps a full heart red even at twenty pixels', () => {
    for (const state of STATES) {
      expect(elements(lessonHeartSvg({ state, size: 20 })), state).toBeLessThan(elements(lessonHeartSvg({ state, size: 64 })));
      expect(elements(lessonHeartSvg({ state, size: 64 })), state).toBeLessThan(elements(lessonHeartSvg({ state, size: 128 })));
    }
    for (const part of LESSON_HEART_PARTS) {
      const [tiny, whole] = [20, 200].map((size) => elements(heartArtLayerSvg(lessonHeartDrawing({ size }).layers[part])));
      expect(tiny, part).toBeLessThanOrEqual(whole!);
    }
    for (const size of SIZES) {
      expect(lessonHeartDrawing({ size }).layers.heart.markup, `${size}`).toContain(HEART_COLOURS.juice.face);
      expect(lessonHeartDrawing({ size }).layers.socket.markup, `${size}`).not.toContain(HEART_COLOURS.juice.face);
    }
  });
});

describe('the potion', () => {
  it('draws the flask at every size and level as pictures that stand alone, the same each time', () => {
    for (const size of SIZES) {
      for (const level of LEVELS) {
        const svg = potionSvg({ size, level });
        expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" role="img"`)).toBe(true);
        checkSvg(svg, `${size} ${level}`);
        expect(potionSvg({ size, level })).toBe(svg);
      }
    }
    // the flask is full unless told otherwise
    expect(potionDrawing().level).toBe(1);
    expect(potionSvg()).toBe(potionSvg({ level: 1 }));
  });

  it('is drawn in parts with stable ids, back to front, each in its own box about a pivot inside it', () => {
    expect(POTION_PARTS).toEqual(['glow', 'back', 'liquid', 'front', 'cork', 'tag', 'bubbles']);
    for (const size of SIZES) {
      for (const level of LEVELS) {
        const drawing = potionDrawing({ size, level, idPrefix: 'pt' });
        expect(Object.keys(drawing.layers)).toEqual([...POTION_PARTS]);
        expect(Object.keys(drawing.pivots)).toEqual([...POTION_PARTS]);
        const holder = new Map<string, string>();
        for (const part of POTION_PARTS) {
          const layer = drawing.layers[part];
          const label = `${size} ${level} ${part}`;
          expect(layer.id).toBe(part);
          expect(layer.box.w, label).toBeGreaterThan(0);
          expect(layer.box.h, label).toBeGreaterThan(0);
          expect(layer.markup.length, label).toBeGreaterThan(0);
          expect(within(drawing.pivots[part], layer.box), label).toBe(true);
          const svg = heartArtLayerSvg(layer);
          checkSvg(svg, label);
          for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
            expect(holder.get(id!), `${id} in ${part} and ${holder.get(id!)}`).toBeUndefined();
            holder.set(id!, part);
            expect(id!.startsWith(`pt${part}`), id).toBe(true);
          }
        }
      }
    }
    // the whole picture names each part, so a page can move the groups
    const parts = [...potionSvg().matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]);
    expect(parts).toEqual([...POTION_PARTS]);
  });

  it('fills the flask to its level: less juice as it is drunk, none above the bottom when empty, bubbles only in the juice', () => {
    for (const size of [64, 200]) {
      const at = (level: number) => potionDrawing({ size, level, idPrefix: 'p' });
      const [full, half, low, empty] = [1, 0.5, 0.1, 0].map(at) as [ReturnType<typeof at>, ReturnType<typeof at>, ReturnType<typeof at>, ReturnType<typeof at>];
      const label = `${size}`;
      expect(new Set([full, half, low, empty].map((d) => d.layers.liquid.markup)).size, label).toBe(4);
      // the surface falls as the level does
      expect(full.layers.liquid.box.y, label).toBeLessThan(half.layers.liquid.box.y);
      expect(half.layers.liquid.box.y, label).toBeLessThan(low.layers.liquid.box.y);
      expect(low.layers.liquid.box.y, label).toBeLessThan(empty.layers.liquid.box.y);
      // drunk, only a film is left in the bottom of the glass
      const bottom = empty.pivots.liquid[1];
      expect(empty.layers.liquid.box.y, label).toBeGreaterThan(bottom - 6);
      // the glow dims as the juice is drunk, while the glass, the cork and the tag stay as they are
      expect(empty.layers.glow.markup, label).not.toBe(full.layers.glow.markup);
      for (const part of ['back', 'front', 'cork', 'tag'] as const) expect(empty.layers[part].markup, `${label} ${part}`).toBe(full.layers[part].markup);
      // the bubbles rise through the juice and never above its surface
      for (const d of [full, half, low]) expect(d.layers.bubbles.box.y, label).toBeGreaterThanOrEqual(d.layers.liquid.box.y);
    }
  });

  it('draws less as it gets smaller, and keeps the braided cord, the cork and the heart on its tag at every size', () => {
    expect(elements(potionSvg({ size: 40 }))).toBeLessThan(elements(potionSvg({ size: 64 })));
    expect(elements(potionSvg({ size: 64 }))).toBeLessThan(elements(potionSvg({ size: 200 })));
    for (const size of SIZES) {
      const { layers } = potionDrawing({ size });
      // the cord is braided of the juice's red and undyed cream at every size
      expect(layers.front.markup, `${size}`).toContain(HEART_COLOURS.cord.red);
      expect(layers.front.markup, `${size}`).toContain(HEART_COLOURS.cord.cream);
      expect(layers.tag.markup, `${size}`).toContain(HEART_COLOURS.paper.face);
      expect(layers.tag.markup, `${size}`).toContain(HEART_COLOURS.juice.face);
      expect(layers.cork.markup, `${size}`).toContain(HEART_COLOURS.cork.face);
    }
    expect(HEART_COLOURS.cord.red).toBe(HEART_COLOURS.juice.face);
  });
});

describe('both', () => {
  it('draws every colour from the palette, and no black at all', () => {
    expect(PALETTE.has('#000000')).toBe(false);
    for (const size of SIZES) {
      const heart = lessonHeartDrawing({ size });
      for (const part of LESSON_HEART_PARTS) {
        for (const hex of colours(heart.layers[part].markup)) expect(PALETTE.has(hex), `heart ${size} ${part} wears ${hex}`).toBe(true);
      }
      for (const level of LEVELS) {
        const potion = potionDrawing({ size, level });
        for (const part of POTION_PARTS) {
          for (const hex of colours(potion.layers[part].markup)) expect(PALETTE.has(hex), `potion ${size} ${level} ${part} wears ${hex}`).toBe(true);
        }
      }
    }
    // nothing is coloured by name, which would slip past the palette
    expect(/(fill|stroke|stop-color)="(?!none|url)[a-z]/.test(lessonHeartSvg({ state: 'full', size: 200 }) + potionSvg({ size: 200 }))).toBe(false);
  });

  it('paints its glass and juice without dark outlines: their edges darken in gradients, never in a line of dark paint', () => {
    const darks = [HEART_COLOURS.juice.deep, HEART_COLOURS.glass.deep, HEART_COLOURS.glass.shade];
    const inked = (markup: string): string[] => [...markup.matchAll(/stroke="(#[0-9a-f]{6})"/g)].map((m) => m[1]!).filter((hex) => darks.includes(hex as never));
    for (const size of SIZES) {
      const heart = lessonHeartDrawing({ size });
      for (const part of ['socket', 'heart'] as const) expect(inked(heart.layers[part].markup), `${size} ${part}`).toEqual([]);
      const potion = potionDrawing({ size });
      for (const part of ['back', 'liquid', 'front'] as const) expect(inked(potion.layers[part].markup), `potion ${size} ${part}`).toEqual([]);
    }
  });

  it('labels its pictures and refuses what it cannot draw', () => {
    expect(lessonHeartSvg({ state: 'full' })).toMatch(/>Heart<\/title>/);
    expect(lessonHeartSvg({ state: 'empty' })).toMatch(/>Empty heart<\/title>/);
    expect(potionSvg()).toMatch(/>Potion<\/title>/);
    expect(potionSvg({ title: 'A <potion> & "more"' })).toContain('A &lt;potion&gt; &amp; &quot;more&quot;');
    // a caller's prefix names every id, so two pictures on one page cannot share one
    const ids = (svg: string): string[] => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    expect(ids(potionSvg({ idPrefix: 'mine' })).every((id) => id.startsWith('mine'))).toBe(true);
    expect(ids(lessonHeartSvg({ state: 'full', idPrefix: 'one' })).some((id) => ids(lessonHeartSvg({ state: 'full', idPrefix: 'two' })).includes(id))).toBe(false);
    expect(() => lessonHeartSvg({ state: 'half' as LessonHeartState })).toThrow(RangeError);
    for (const size of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => lessonHeartDrawing({ size }), `${size}`).toThrow(RangeError);
      expect(() => potionSvg({ size }), `${size}`).toThrow(RangeError);
    }
    for (const level of [-0.01, 1.2, Number.NaN]) expect(() => potionDrawing({ level }), `${level}`).toThrow(RangeError);
    for (const idPrefix of ['a b', '1st', '', 'x"y']) {
      expect(() => lessonHeartSvg({ state: 'full', idPrefix }), idPrefix).toThrow(RangeError);
      expect(() => potionSvg({ idPrefix }), idPrefix).toThrow(RangeError);
    }
  });
});
