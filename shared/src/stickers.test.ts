import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER, DRAWN_STICKERS, STICKERS, checkLetterDecor, isStickerKind } from './letter-paper.js';
import { PAINTED_STICKERS, PEEKING, STICKER_SAYS, STICKER_TRAYS, isPaintedSticker, paintedLabel, sendsAlone, stickerSays } from './stickers.js';
import { letterPaperSvg } from './art/letter-paper.js';

const at = (dir: string): string => fileURLToPath(new URL(`../../${dir}/`, import.meta.url));
const on = (kind: string) => ({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind, x: 500, y: 500, size: 170, turn: 4 }] });

describe('the painted stickers', () => {
  it('have names of their own, none shared with a drawn one', () => {
    expect(new Set(STICKERS).size).toBe(DRAWN_STICKERS.length + PAINTED_STICKERS.length);
    for (const kind of PAINTED_STICKERS) expect(paintedLabel(kind).length, kind).toBeGreaterThan(1);
    expect(isPaintedSticker('heart')).toBe(false);
    expect(isStickerKind('toString')).toBe(false);
    expect(stickerSays('toString')).toBeUndefined();
  });

  it('are files the phone and the website carry, and small ones the server draws from', () => {
    for (const [dir, type, most] of [['mobile/assets/stickers', 'webp', 90_000], ['web/public/paper-stickers', 'webp', 90_000], ['api/content/stickers', 'png', 40_000]] as const) {
      expect(new Set(readdirSync(at(dir))), dir).toEqual(new Set(PAINTED_STICKERS.map((kind) => `${kind}.${type}`)));
      for (const kind of PAINTED_STICKERS) expect(statSync(`${at(dir)}${kind}.${type}`).size, `${dir} ${kind}`).toBeLessThan(most);
    }
  });

  it('may be stuck on a sheet like the drawn ones', () => {
    for (const kind of ['three', 'wordPast', 'heart']) expect(checkLetterDecor(on(kind), { strokes: true })).toMatchObject({ ok: true });
    expect(checkLetterDecor(on('nothing'), { strokes: true })).toMatchObject({ ok: false });
  });

  it('are drawn into a sheet from the picture they are given, and left out without one', () => {
    const stickers = [{ kind: 'three', x: 500, y: 500, size: 170, turn: 4 }] as const;
    expect(letterPaperSvg({ paper: DEFAULT_PAPER, stickers })).not.toContain('<image');
    expect(letterPaperSvg({ paper: DEFAULT_PAPER, stickers, picture: (kind) => `/paper-stickers/${kind}.webp` })).toContain('<image href="/paper-stickers/three.webp"');
  });
});

describe('the sticker trays', () => {
  const laid = Object.values(STICKER_TRAYS).flat() as string[];

  it('hold every painted sticker once, and every drawn one still offered', () => {
    expect(new Set(laid).size).toBe(laid.length);
    // Sparkles stay readable on what carries them, and are no longer offered.
    expect(new Set(laid)).toEqual(new Set(STICKERS.filter((kind) => kind !== 'sparkle')));
  });

  it('keep the worded ones together, and say from which edge the peeking ones look in', () => {
    for (const kind of STICKER_TRAYS.words) expect(STICKER_SAYS[kind].says.length).toBeGreaterThan(3);
    for (const kind of Object.keys(PEEKING)) expect(STICKER_TRAYS.hevalo).toContain(kind);
    // Every tray has something to send by itself; one cut at an edge never is.
    for (const kinds of Object.values(STICKER_TRAYS)) expect(kinds.filter(sendsAlone).length).toBeGreaterThan(4);
    expect(Object.keys(PEEKING).filter((kind) => sendsAlone(kind as never))).toEqual([]);
  });
});
