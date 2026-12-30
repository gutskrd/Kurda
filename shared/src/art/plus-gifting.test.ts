/**
 * Hevalo+ as a gift and the giving round it: the month's and the year's pictures and their rounds (plus-gift.ts), the
 * gold unwrap (plus-unwrap.ts), the sender's moment for every gift (gift-send.ts) and the giver's seal (giver-seal.ts).
 * Each picture is a sound, flat painting, the same every time; each play starts and ends where it should, quickly
 * enough, and leaves nothing on screen it should not.
 */
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import * as shared from '../index.js';
import { GIFT_BOX_REST, GIFT_BOX_TRACKS, giftBoxPoseAt } from './gift-box-motion.js';
import { giftLoopMatrix, giftLoopPoseAt, type GiftLoopLayer } from './gift-loop.js';
import { GIFT_SEND, GIFT_SEND_CAPTION, GIFT_SEND_FADE_MS, GIFT_SEND_HAPTICS, GIFT_SEND_ITEM, GIFT_SEND_MS, giftSendTrail } from './gift-send.js';
import { GIVER_SEAL_FINE, GIVER_SEAL_LEVELS, GIVER_SEALS, giverSealSvg, type GiverSealLevel } from './giver-seal.js';
import { PLUS_GIFT_LOOPS, PLUS_GIFT_TERMS, isPlusGiftTerm, plusGiftLoopParts, plusGiftSvg, type PlusGiftTerm } from './plus-gift.js';
import { PLUS_UNWRAP_MS, PLUS_UNWRAP_PARTS, PLUS_UNWRAP_SETTLE, plusUnwrapDrawing, plusUnwrapPlay, plusUnwrapPoseAt } from './plus-unwrap.js';

/** Only what the phone's SVG renderer draws the same as a browser. */
const ALLOWED = new Set(['svg', 'title', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'clipPath']);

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

/** A finished picture: labelled, square at `size`, drawn only in what every phone draws alike, flat, every reference inside it. */
function expectSound(svg: string, size: number, what: string): void {
  expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" role="img"`), what).toBe(true);
  const names = tags(svg);
  expect(names.slice(0, 2), what).toEqual(['svg', 'title']);
  expect(names.filter((n) => !ALLOWED.has(n)), what).toEqual([]);
  expect(svg, what).not.toMatch(/Gradient|filter|mask|pattern/i);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size, what).toBe(ids.length);
  for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids, what).toContain(ref);
  expect(/NaN|Infinity|undefined|https?:|<image|<script|<style|<text|<use|data:|javascript:/.test(svg.replace('http://www.w3.org/2000/svg', '')), what).toBe(false);
}

/** Pixels a picture covers at `size`, out of every pixel of its square. */
async function covered(svg: string): Promise<number> {
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 24) n += 1;
  return n / (info.width * info.height);
}

/** The convex hull of points. */
function hull(points: Array<[number, number]>): Array<[number, number]> {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Array<[number, number]>): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half(pts.slice().reverse())];
}

describe('the Hevalo+ gifts’ pictures', () => {
  it('draws a month and a year as sound, flat pictures at every size the apps show a gift', () => {
    for (const term of PLUS_GIFT_TERMS) for (const size of [48, 96, 240, 512]) expectSound(plusGiftSvg({ term, size }), size, `${term} ${size}`);
  });

  it('draws the same picture every time, a different one for each term, light enough to inline', () => {
    const month = plusGiftSvg({ term: 'month' });
    const year = plusGiftSvg({ term: 'year' });
    expect(plusGiftSvg({ term: 'month' })).toBe(month);
    expect(month).not.toBe(year);
    for (const svg of [month, year]) expect(svg.length).toBeLessThan(96 * 1024);
  });

  it('shows the member’s gold seal in both: the crown pressed in its own deep brown', () => {
    for (const term of PLUS_GIFT_TERMS) expect(plusGiftSvg({ term }), term).toContain('fill="#5f3a07"');
  });

  it('makes the year grander than the month: more of the square painted, and twelve beads round its seal', async () => {
    const [month, year] = await Promise.all(PLUS_GIFT_TERMS.map((term) => covered(plusGiftSvg({ term, size: 120 }))));
    expect(year!).toBeGreaterThan(month! * 1.15);
    const beads = (svg: string): number => svg.split('fill="#27b3a5"').length - 1 + svg.split('fill="#df5c45"').length - 1;
    expect(beads(plusGiftSvg({ term: 'year' }))).toBe(12);
    expect(beads(plusGiftSvg({ term: 'month' }))).toBe(0);
  });

  it('keeps ids apart between pictures on one page, uses a caller’s prefix and label, and refuses what it cannot draw', () => {
    const ids = (svg: string): string[] => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    const month = ids(plusGiftSvg({ term: 'month' }));
    expect(ids(plusGiftSvg({ term: 'year' })).some((id) => month.includes(id))).toBe(false);
    expect(ids(plusGiftSvg({ term: 'year', idPrefix: 'chatPlus' })).every((id) => id.startsWith('chatPlus'))).toBe(true);
    expect(plusGiftSvg({ term: 'month', title: 'Hevalo+ <1> & "meh"' })).toContain('>Hevalo+ &lt;1&gt; &amp; &quot;meh&quot;</title>');
    expect(isPlusGiftTerm('year')).toBe(true);
    expect(isPlusGiftTerm('week')).toBe(false);
    expect(() => plusGiftSvg({ term: 'week' as PlusGiftTerm })).toThrow(RangeError);
    expect(() => plusGiftSvg({ term: 'month', size: 0 })).toThrow(RangeError);
  });
});

describe('the Hevalo+ gifts’ rounds', () => {
  it('paints every layer its round names, in order, and starts the round on the still picture', () => {
    for (const term of PLUS_GIFT_TERMS) {
      const loop = PLUS_GIFT_LOOPS[term];
      const parts = plusGiftLoopParts(term);
      expect(parts.painted, term).toEqual(loop.layers.map((l) => l.name));
      expect(parts.hasBase, term).toBe(loop.base !== 'none');
      const still = plusGiftSvg({ term });
      for (const { name, svg } of parts.layers) {
        expect(svg, `${term} ${name}`).toMatch(/<path /);
        const first = loop.layers.find((l) => l.name === name)!.keys[0]!;
        const markup = svg.replace(/^<svg[^>]*>(?:<defs>.*?<\/defs>)?/, '').replace(/<\/svg>$/, '');
        expect(still.includes(markup), `${term} ${name}`).toBe(first.o > 0);
      }
    }
  });

  it('moves calmly and seamlessly: a round of 2.5 to 6 seconds that ends as it began', () => {
    for (const term of PLUS_GIFT_TERMS) {
      const loop = PLUS_GIFT_LOOPS[term];
      expect(loop.ms).toBeGreaterThanOrEqual(2500);
      expect(loop.ms).toBeLessThanOrEqual(6000);
      for (const layer of loop.layers) {
        const [first, last] = [layer.keys[0]!, layer.keys[layer.keys.length - 1]!];
        expect([first.at, last.at]).toEqual([0, 1]);
        for (const k of ['x', 'y', 'sx', 'sy', 'o', 'rot'] as const) expect(last[k], `${term} ${layer.name} ${k}`).toBeCloseTo(first[k], 3);
        expect(layer.ms).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it('keeps every layer whole in its box and inside the frame all through its round', async () => {
    const scale = 2;
    for (const term of PLUS_GIFT_TERMS) {
      const parts = plusGiftLoopParts(term, scale);
      for (const layer of PLUS_GIFT_LOOPS[term].layers as readonly GiftLoopLayer[]) {
        const what = `${term} ${layer.name}`;
        const [bx, by, bw, bh] = layer.box;
        expect([bx, by, bx + bw, by + bh].every((v) => Number.isInteger(v) && v >= 0 && v <= 120), what).toBe(true);
        const svg = parts.layers.find((p) => p.name === layer.name)!.svg;
        const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const points: Array<[number, number]> = [];
        for (let y = 0; y < info.height; y++) {
          for (let x = 0; x < info.width; x++) {
            if (data[(y * info.width + x) * 4 + 3]! === 0) continue;
            expect(x > 0 && y > 0 && x < info.width - 1 && y < info.height - 1, `${what} is cut by its box`).toBe(true);
            points.push([bx + x / scale, by + y / scale], [bx + (x + 1) / scale, by + (y + 1) / scale]);
          }
        }
        const edge = hull(points);
        for (let i = 0; i <= 48; i++) {
          const pose = giftLoopPoseAt(layer.keys, i / 48);
          if (pose.o < 0.05) continue;
          const [a, b, c, d, e, f] = giftLoopMatrix(layer, pose);
          for (const [px, py] of edge) {
            const [qx, qy] = [a * px + c * py + e, b * px + d * py + f];
            expect(qx >= -0.25 && qx <= 120.25 && qy >= -0.25 && qy <= 120.25, `${what} leaves the frame`).toBe(true);
          }
        }
      }
    }
  }, 60_000);
});

describe('the Hevalo+ unwrap', () => {
  it('draws every layer for each term, each its own markup in the stage’s units, with ids of its own', () => {
    for (const term of PLUS_GIFT_TERMS) {
      const drawing = plusUnwrapDrawing(term, { idPrefix: `pu${term}` });
      expect(Object.keys(drawing.layers)).toEqual([...PLUS_UNWRAP_PARTS]);
      const all = Object.values(drawing.layers).map((l) => l.markup).join('');
      expect(() => tags(`<svg>${all}</svg>`)).not.toThrow();
      expect(all).not.toMatch(/Gradient|filter|mask|NaN|undefined|<text/);
      const ids = [...all.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith(`pu${term}`))).toBe(true);
      for (const layer of Object.values(drawing.layers)) {
        const { x, y, w, h } = layer.box;
        expect(x >= 0 && y >= 0 && x + w <= 120 && y + h <= 120, layer.id).toBe(true);
      }
    }
    // only a year rises ringed by its twelve beads
    expect(plusUnwrapDrawing('month').layers.wreath.markup).toBe('');
    expect(plusUnwrapDrawing('year').layers.wreath.markup.split('<path').length - 1).toBeGreaterThan(0);
  });

  it('presses the seal, opens the leaves on the light, and settles the seal where the name is, at the name’s size', () => {
    const settle = { to: [96, 130] as const, scale: 0.25 };
    for (const term of PLUS_GIFT_TERMS) {
      const play = plusUnwrapPlay(term, settle);
      expect(play.ms).toBe(PLUS_UNWRAP_MS[term]);
      const at = (part: (typeof PLUS_UNWRAP_PARTS)[number], ms: number) => plusUnwrapPoseAt(play, part, ms);
      // shut and whole at first, the seal pressed in a moment later
      expect(at('doorLeft', 0).sx).toBe(1);
      expect(at('seal', play.haptics[0]!.ms).sx).toBeLessThan(1);
      // the leaves are open and gone by the time the light has broken, and stay so
      for (const part of ['doorLeft', 'doorRight'] as const) {
        expect(at(part, play.burstMs + 200).o).toBe(0);
        expect(at(part, play.ms).o).toBe(0);
      }
      expect(at('light', play.burstMs).o).toBeGreaterThan(0.8);
      // it ends with the seal alone, beside the name, upright and at the name's size
      const end = at('seal', play.ms);
      expect([end.x + 60, end.y + 60, end.sx, end.sy, end.rot, end.o].map((v) => Math.round(v * 1000) / 1000)).toEqual([96, 130, 0.25, 0.25, 0, 1]);
      expect(at('seal', play.settleMs).sx).toBeCloseTo(0.25, 3);
      for (const part of ['inside', 'light', 'sparks', 'sealShadow', 'wreath'] as const) expect(at(part, play.ms).o, `${term} ${part}`).toBe(0);
      // every track runs from the start to the end, in order, in range
      for (const keys of Object.values(play.tracks)) {
        expect([keys[0]!.at, keys[keys.length - 1]!.at]).toEqual([0, 1]);
        for (let i = 1; i < keys.length; i++) expect(keys[i]!.at).toBeGreaterThan(keys[i - 1]!.at);
        for (const k of keys) for (const v of Object.values(k)) expect(Number.isFinite(v)).toBe(true);
      }
      // felt three times, in order: the press, the light, the landing
      expect(play.haptics.map((h) => h.event)).toEqual(['tap', 'correct', 'celebrate']);
      expect(play.haptics.map((h) => h.ms)).toEqual([...play.haptics.map((h) => h.ms)].sort((a, b) => a - b));
      expect(play.haptics[2]!.ms).toBe(play.settleMs);
    }
  });

  it('gives a year longer in its light than a month, with its beads seen only then', () => {
    expect(PLUS_UNWRAP_MS.year).toBeGreaterThan(PLUS_UNWRAP_MS.month);
    const month = plusUnwrapPlay('month');
    const year = plusUnwrapPlay('year');
    expect(month.tracks.wreath.every((k) => k.o === 0)).toBe(true);
    expect(Math.max(...year.tracks.wreath.map((k) => k.o))).toBe(1);
    expect(year.settleMs - year.burstMs).toBeGreaterThan(month.settleMs - month.burstMs);
  });

  it('settles at a sensible default, and refuses a place or a size that is not one', () => {
    const end = plusUnwrapPoseAt(plusUnwrapPlay('month'), 'seal', PLUS_UNWRAP_MS.month);
    expect(end.x + 60).toBeCloseTo(PLUS_UNWRAP_SETTLE.to[0], 3);
    expect(() => plusUnwrapPlay('month', { to: [Number.NaN, 10], scale: 0.3 })).toThrow(RangeError);
    expect(() => plusUnwrapPlay('month', { to: [10, 10], scale: 0 })).toThrow(RangeError);
    expect(() => plusUnwrapPlay('week' as PlusGiftTerm)).toThrow(RangeError);
  });
});

describe('the sender’s moment', () => {
  it('is over, fade and all, within 1.2 seconds', () => {
    expect(GIFT_SEND.ms).toBe(GIFT_SEND_MS);
    expect(GIFT_SEND_MS + GIFT_SEND_FADE_MS).toBeLessThanOrEqual(1200);
    expect(GIFT_SEND.loop).toBe(false);
  });

  it('plays only the gift box’s parts, each from the start to the end in order', () => {
    for (const [name, keys] of Object.entries(GIFT_SEND.tracks)) {
      expect(GIFT_BOX_TRACKS as readonly string[]).toContain(name);
      expect([keys[0]!.at, keys[keys.length - 1]!.at]).toEqual([0, 1]);
      for (let i = 1; i < keys.length; i++) expect(keys[i]!.at).toBeGreaterThan(keys[i - 1]!.at);
    }
  });

  it('drops the box over the gift, ties it, and sends it up and away until it is gone', () => {
    const [land, leave] = GIFT_SEND_HAPTICS.map((h) => h.ms / GIFT_SEND_MS) as [number, number];
    const hop = GIFT_SEND.tracks.hop!;
    expect(giftBoxPoseAt(hop, 0).o).toBe(0);
    expect(giftBoxPoseAt(hop, land).y).toBeCloseTo(0, 1);
    expect(giftBoxPoseAt(GIFT_SEND_ITEM, 0).o).toBe(1);
    expect(giftBoxPoseAt(GIFT_SEND_ITEM, land + 0.1).o).toBe(0);
    for (const part of ['knot', 'loopLeft', 'loopRight', 'tag'] as const) expect(giftBoxPoseAt(GIFT_SEND.tracks[part]!, leave).o, part).toBe(1);
    const gone = giftBoxPoseAt(hop, 1);
    expect(gone.o).toBe(0);
    expect(gone.y).toBeLessThan(-60);
    expect(gone.x).toBeGreaterThan(0);
    // a part the send leaves alone keeps its rest
    expect(GIFT_SEND.tracks.lid).toBeUndefined();
    expect(GIFT_BOX_REST.lid.o).toBe(1);
  });

  it('says where it is going as the box lands, and leaves a trail of gold that follows the box in order', () => {
    expect(GIFT_SEND_CAPTION.inMs).toBeLessThan(GIFT_SEND_HAPTICS[0]!.ms);
    const trail = giftSendTrail({ idPrefix: 'tr' });
    expect(trail.length).toBeGreaterThanOrEqual(4);
    const firstSeen = trail.map((f) => f.keys.find((k) => k.o > 0)!.at);
    expect(firstSeen).toEqual([...firstSeen].sort((a, b) => a - b));
    for (const f of trail) {
      expect(() => tags(`<svg>${f.markup}</svg>`)).not.toThrow();
      expect(f.keys[0]!.o).toBe(0);
      expect(firstSeen[0]!).toBeGreaterThanOrEqual(GIFT_SEND_HAPTICS[1]!.ms / GIFT_SEND_MS);
    }
    expect(GIFT_SEND_HAPTICS.map((h) => h.event)).toEqual(['tap', 'select']);
  });
});

describe('the giver’s seal', () => {
  it('draws all six levels as sound, flat pictures, large and small, the same every time and each its own', () => {
    const drawn = GIVER_SEAL_LEVELS.map((level) => giverSealSvg({ level }));
    expect(new Set(drawn).size).toBe(6);
    for (const level of GIVER_SEAL_LEVELS) {
      for (const size of [24, 48, 96, 240]) expectSound(giverSealSvg({ level, size }), size, `level ${level} at ${size}`);
      expect(giverSealSvg({ level })).toBe(drawn[level - 1]);
      expect(giverSealSvg({ level }).length).toBeLessThan(48 * 1024);
    }
  });

  it('grows richer with every level: more of the square in metal, then a ribbon, then pearls and wheat', async () => {
    const areas = await Promise.all(GIVER_SEAL_LEVELS.map((level) => covered(giverSealSvg({ level, size: 120 }))));
    for (let i = 1; i < areas.length; i++) expect(areas[i]!, `level ${i + 1}`).toBeGreaterThan(areas[i - 1]!);
    const ribbon = (level: GiverSealLevel): boolean => giverSealSvg({ level }).includes('fill="#3e0912"');
    expect(GIVER_SEAL_LEVELS.map(ribbon)).toEqual([false, false, false, false, true, true]);
    const pearls = (level: GiverSealLevel): number => giverSealSvg({ level }).split('fill="#f5ecd9"').length - 1;
    expect(pearls(6)).toBeGreaterThan(0);
    expect(GIVER_SEAL_LEVELS.slice(0, 5).map(pearls)).toEqual([0, 0, 0, 0, 0]);
  });

  it('keeps a small seal to its big shapes, so the welcome still reads beside a name', () => {
    for (const level of GIVER_SEAL_LEVELS) {
      const small = giverSealSvg({ level, size: GIVER_SEAL_FINE - 1 });
      const large = giverSealSvg({ level, size: GIVER_SEAL_FINE });
      expect(small.length, `level ${level}`).toBeLessThan(large.length);
    }
  });

  it('names each level in Kurmancî, each once, and labels itself with that name', () => {
    const names = GIVER_SEAL_LEVELS.map((level) => GIVER_SEALS[level].name);
    expect(new Set(names).size).toBe(6);
    for (const level of GIVER_SEAL_LEVELS) expect(giverSealSvg({ level })).toContain(`>${GIVER_SEALS[level].name}: `);
    expect(giverSealSvg({ level: 2, title: 'Nan & xwê' })).toContain('>Nan &amp; xwê</title>');
  });

  it('refuses a level it has no seal for, and keeps a caller’s ids its own', () => {
    for (const level of [0, 7, 1.5, Number.NaN]) expect(() => giverSealSvg({ level: level as GiverSealLevel })).toThrow(RangeError);
    const svg = giverSealSvg({ level: 6, idPrefix: 'wallSeal' });
    expect([...svg.matchAll(/ id="([^"]+)"/g)].every((m) => m[1]!.startsWith('wallSeal'))).toBe(true);
  });
});

describe('what the shared package hands the apps', () => {
  it('is these modules themselves', () => {
    expect(shared.plusGiftSvg).toBe(plusGiftSvg);
    expect(shared.plusUnwrapPlay).toBe(plusUnwrapPlay);
    expect(shared.GIFT_SEND).toBe(GIFT_SEND);
    expect(shared.giverSealSvg).toBe(giverSealSvg);
  });
});
