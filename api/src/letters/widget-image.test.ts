/** A drawing as the picture check reads it, each tool laid down as the apps draw it (the shared sheet's `strokeLayers`). */
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { DEFAULT_PAPER, PAPER_H, type PaperStroke } from '@kurda/shared';
import { letterDrawingPng } from './widget-image.js';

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
});
