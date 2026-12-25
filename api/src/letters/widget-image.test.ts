/**
 * A drawing as the picture check reads it, each tool laid down as the apps draw it (the shared sheet's `strokeLayers`), and
 * the widget's letter with its stickers.
 */
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { DEFAULT_PAPER, PAPER_H, type LetterDecor, type PaperSticker, type PaperStroke } from '@kurda/shared';
import { letterDrawingPng, widgetImage } from './widget-image.js';

const line = (over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 4, points: [100, 200, 300, 400, 500, 420], ...over });

describe('a drawing as the picture check reads it', () => {
  it('is a picture of the lines as drawn, a pencil unlike a pen', async () => {
    const pen = await letterDrawingPng({ paper: DEFAULT_PAPER, strokes: [line()] });
    const pencil = await letterDrawingPng({ paper: DEFAULT_PAPER, strokes: [line({ tool: 'pencil' })] });
    expect(pen.subarray(1, 4).toString()).toBe('PNG');
    expect(pencil.equals(pen)).toBe(false);
  });

  it('reaches as far down as the drawing does, one page at least', async () => {
    const short = await sharp(await letterDrawingPng({ paper: DEFAULT_PAPER, strokes: [line()] })).metadata();
    const long = await sharp(await letterDrawingPng({ paper: DEFAULT_PAPER, strokes: [line({ points: [100, 200, 400, PAPER_H + 600] })] })).metadata();
    expect(short.width).toBe(600);
    expect(short.height).toBe(Math.round((600 * PAPER_H) / 1000));
    expect(long.height).toBeGreaterThan(short.height!);
  });

  it('leaves the stickers off, being the app’s own art', async () => {
    const sticker: PaperSticker = { kind: 'heart', x: 300, y: 420, size: 200, turn: 10 };
    const bare = await letterDrawingPng({ paper: DEFAULT_PAPER, strokes: [line()] });
    const decor: LetterDecor = { paper: DEFAULT_PAPER, strokes: [line()], notes: [], stickers: [sticker] };
    const stuck = await letterDrawingPng(decor);
    expect(stuck.equals(bare)).toBe(true);
  });
});

describe('the widget’s letter', () => {
  it('shows the stickers on the letter’s paper', async () => {
    const size = { w: 160, h: 160, scale: 2 };
    const letter = (id: string, decor: LetterDecor) => ({ kind: 'letter' as const, letterId: id, decor, bird: 0, rtl: false });
    const plain = await widgetImage(letter('w-plain', { paper: DEFAULT_PAPER, strokes: [], notes: [] }), 'day', size);
    const stuck = await widgetImage(
      letter('w-stuck', { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind: 'tea', x: 300, y: 260, size: 300, turn: -12 }] }),
      'day',
      size,
    );
    expect(stuck.png.equals(plain.png)).toBe(false);
    // The painted ones are pictures of their own, set into the drawing.
    const painted = await widgetImage(
      letter('w-painted', { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind: 'wordLove', x: 420, y: 300, size: 500, turn: 0 }] }),
      'day',
      size,
    );
    const at = await sharp(painted.png).extract({ left: 134, top: 131, width: 1, height: 1 }).raw().toBuffer();
    expect(at[0]!).toBeGreaterThan(150);
    expect(at[1]!).toBeLessThan(90);
    expect((await sharp(stuck.png).metadata()).width).toBe(320);
  });
});
