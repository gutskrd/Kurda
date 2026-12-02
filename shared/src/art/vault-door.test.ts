/**
 * Xezîne's door (vault-door.ts): its three still pictures are sound, flat paintings, the same every time, and only the
 * locked one bears the member's rosette; its layers stay whole in their boxes; the member's opening starts shut, ends as
 * the open picture, and buzzes no more than the pacing allows; and the coins' moment counts the balance up to what the
 * sale paid as the last coin lands.
 */
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createPacer } from '../haptics.js';
import * as shared from '../index.js';
import {
  VAULT_DOOR_OPEN_SX,
  VAULT_DOOR_PARTS,
  VAULT_DOOR_SHOWN,
  VAULT_DOOR_STATES,
  VAULT_OPEN_MS,
  VAULT_OPEN_REDUCED_MS,
  vaultCoinAt,
  vaultCoinCount,
  vaultCoinsPlay,
  vaultCountAt,
  vaultDoorDrawing,
  vaultDoorSvg,
  vaultOpenPlay,
  vaultOpenPoseAt,
  type VaultDoorState,
} from './vault-door.js';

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

/** A finished picture: labelled, square at `size`, drawn only in what both apps draw alike, flat, every reference inside it. */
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

/** The member's rosette is the only thing drawn in the crown's deep brown. */
const CROWN = 'fill="#5f3a07"';

describe('the vault’s door', () => {
  it('draws each state as a sound, flat picture at every size the apps show it', () => {
    for (const state of VAULT_DOOR_STATES) for (const size of [28, 48, 96, 240]) expectSound(vaultDoorSvg({ state, size }), size, `${state} ${size}`);
  });

  it('draws the same picture every time, a different one for each state, light enough to inline', () => {
    const pictures = VAULT_DOOR_STATES.map((state) => vaultDoorSvg({ state }));
    expect(VAULT_DOOR_STATES.map((state) => vaultDoorSvg({ state }))).toEqual(pictures);
    expect(new Set(pictures).size).toBe(VAULT_DOOR_STATES.length);
    for (const svg of pictures) expect(svg.length).toBeLessThan(64 * 1024);
  });

  it('hangs the member’s rosette on the lock only for someone who could join, and opens on the room for a member', () => {
    expect(vaultDoorSvg({ state: 'locked' })).toContain(CROWN);
    expect(vaultDoorSvg({ state: 'shut' })).not.toContain(CROWN);
    expect(vaultDoorSvg({ state: 'open' })).not.toContain(CROWN);
    expect(VAULT_DOOR_SHOWN.open).toContain('inside');
    expect(VAULT_DOOR_SHOWN.locked).not.toContain('inside');
    expect(VAULT_DOOR_SHOWN.shut).toContain('latch');
  });

  it('keeps ids apart between pictures on one page, uses a caller’s prefix and label, and refuses what it cannot draw', () => {
    const ids = (svg: string): string[] => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    const locked = ids(vaultDoorSvg({ state: 'locked' }));
    expect(ids(vaultDoorSvg({ state: 'open' })).some((id) => locked.includes(id))).toBe(false);
    expect(ids(vaultDoorSvg({ state: 'open', idPrefix: 'vaultHero' })).every((id) => id.startsWith('vaultHero'))).toBe(true);
    expect(vaultDoorSvg({ state: 'open', title: 'Xezîne <1> & "vault"' })).toContain('>Xezîne &lt;1&gt; &amp; &quot;vault&quot;</title>');
    expect(() => vaultDoorSvg({ state: 'ajar' as VaultDoorState })).toThrow(RangeError);
    expect(() => vaultDoorSvg({ state: 'open', size: -1 })).toThrow(RangeError);
  });

  it('is reachable from the package, with the vault’s numbers', () => {
    expect(shared.vaultDoorSvg).toBe(vaultDoorSvg);
    expect(shared.vaultOpenPlay).toBe(vaultOpenPlay);
    expect(shared.VAULT_SELL_RATE).toBeGreaterThan(0);
  });
});

describe('the door’s layers', () => {
  it('draws every layer as its own markup in the stage’s units, with ids of its own', () => {
    const drawing = vaultDoorDrawing({ idPrefix: 'vd' });
    expect(Object.keys(drawing.layers)).toEqual([...VAULT_DOOR_PARTS]);
    const all = Object.values(drawing.layers).map((l) => l.markup).join('');
    expect(() => tags(`<svg>${all}</svg>`)).not.toThrow();
    expect(all).not.toMatch(/Gradient|filter|mask|NaN|undefined|<text/);
    const ids = [...all.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('vd'))).toBe(true);
    for (const layer of Object.values(drawing.layers)) {
      expect(layer.markup, layer.id).toMatch(/<path /);
      const { x, y, w, h } = layer.box;
      expect(x >= 0 && y >= 0 && x + w <= 120 && y + h <= 120, layer.id).toBe(true);
    }
  });

  it('keeps each layer’s paint whole inside its box', async () => {
    const scale = 2;
    const drawing = vaultDoorDrawing({ idPrefix: 'vb' });
    for (const layer of Object.values(drawing.layers)) {
      const { x, y, w, h } = layer.box;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="${x} ${y} ${w} ${h}">${layer.markup}</svg>`;
      const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let py = 0; py < info.height; py++) {
        for (let px = 0; px < info.width; px++) {
          if (data[(py * info.width + px) * 4 + 3]! === 0) continue;
          expect(px > 0 && py > 0 && px < info.width - 1 && py < info.height - 1, `${layer.id} is cut by its box`).toBe(true);
        }
      }
    }
  });
});

describe('the door opening for a member', () => {
  it('starts held by its latch and ends open, as the open picture is drawn', () => {
    for (const part of VAULT_DOOR_PARTS) {
      const first = vaultOpenPoseAt(part, 0);
      const shownShut = VAULT_DOOR_SHOWN.shut.includes(part) || part === 'inside';
      expect(first.o > 0, `${part} at the start`).toBe(shownShut);
    }
    const end = (part: (typeof VAULT_DOOR_PARTS)[number]) => vaultOpenPoseAt(part, VAULT_OPEN_MS);
    for (const part of ['leafLeft', 'leafRight'] as const) expect(end(part).sx).toBeCloseTo(VAULT_DOOR_OPEN_SX, 3);
    expect(end('latch').o).toBe(0);
    expect(end('lock').o).toBe(0);
    expect(end('spill').o).toBe(1);
    for (const part of VAULT_DOOR_SHOWN.open) expect(end(part).o > 0 || part === 'sparkle', part).toBe(true);
  });

  it('lifts the latch before the leaves swing, and swings the left a beat ahead of the right', () => {
    expect(vaultOpenPoseAt('latch', 200).rot).toBeLessThan(-60);
    expect(vaultOpenPoseAt('leafLeft', 200).sx).toBe(1);
    const mid = 600;
    expect(vaultOpenPoseAt('leafLeft', mid).sx).toBeLessThan(vaultOpenPoseAt('leafRight', mid).sx);
    expect(vaultOpenPoseAt('leafLeft', mid).sx).toBeLessThan(1);
  });

  it('is short, buzzes inside its play as the pacing allows, and has a quick fade for Reduce Motion', () => {
    const play = vaultOpenPlay();
    expect(play.ms).toBeLessThanOrEqual(1600);
    expect(VAULT_OPEN_REDUCED_MS).toBeLessThanOrEqual(300);
    const pacer = createPacer();
    for (const beat of play.haptics) {
      expect(beat.ms).toBeGreaterThan(0);
      expect(beat.ms).toBeLessThanOrEqual(play.ms);
      expect(pacer.allow(beat.event, beat.ms)).toBe(true);
    }
    for (const part of VAULT_DOOR_PARTS) {
      const keys = play.tracks[part];
      expect([keys[0]!.at, keys[keys.length - 1]!.at], part).toEqual([0, 1]);
    }
  });
});

describe('the coins’ moment', () => {
  it('throws more coins for more Zêr, never fewer than three or more than nine, and none for nothing', () => {
    expect(vaultCoinCount(0)).toBe(0);
    expect(vaultCoinCount(-5)).toBe(0);
    expect(vaultCoinCount(7)).toBe(3);
    expect(vaultCoinCount(52)).toBeGreaterThanOrEqual(3);
    expect(vaultCoinCount(400)).toBeGreaterThan(vaultCoinCount(52));
    expect(vaultCoinCount(3000)).toBe(9);
    expect(vaultCoinsPlay(52)).toEqual(vaultCoinsPlay(52));
  });

  it('counts the balance up from the first coin’s landing to the last’s, never past what was paid', () => {
    const play = vaultCoinsPlay(52);
    expect(play.coins).toHaveLength(vaultCoinCount(52));
    expect(play.countFromMs).toBeLessThan(play.countToMs);
    expect(play.ms).toBeGreaterThan(play.countToMs);
    expect(play.ms).toBeLessThanOrEqual(1600);
    let last = -Infinity;
    for (let ms = 0; ms <= play.ms; ms += 20) {
      const shown = vaultCountAt(play, 1188, 1240, ms);
      expect(Number.isInteger(shown)).toBe(true);
      expect(shown).toBeGreaterThanOrEqual(last);
      expect(shown).toBeLessThanOrEqual(1240);
      last = shown;
    }
    expect(vaultCountAt(play, 1188, 1240, 0)).toBe(1188);
    expect(vaultCountAt(play, 1188, 1240, play.countToMs)).toBe(1240);
  });

  it('flies each coin from what was sold to the balance on an arc, and buzzes as the pacing allows', () => {
    expect(vaultCoinAt([0, 100], [200, 0], 0.3, 0)).toEqual([0, 100]);
    expect(vaultCoinAt([0, 100], [200, 0], 0.3, 1)).toEqual([200, 0]);
    // halfway, the coin is above the straight line between the two
    const [, y] = vaultCoinAt([0, 100], [200, 0], 0.3, 0.5);
    expect(y).toBeLessThan(50);
    const play = vaultCoinsPlay(1200);
    const pacer = createPacer();
    expect(play.haptics.map((h) => h.event)).toEqual(['tap', 'celebrate']);
    for (const beat of play.haptics) expect(pacer.allow(beat.event, beat.ms)).toBe(true);
    expect(vaultCoinsPlay(0).haptics).toEqual([]);
  });
});
