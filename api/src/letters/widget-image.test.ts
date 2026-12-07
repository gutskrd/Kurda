/** The drawings the server pictures: lines laid down as the apps draw each tool, and a drawing as the picture check reads it. */
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { DEFAULT_PAPER, PAPER_H, letterPaperSvg, type PaperStroke } from '@kurda/shared';
import { letterDrawingPng, strokesSvg } from './widget-image.js';

const line = (over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 4, points: [100, 200, 300, 400, 500, 420], ...over });
const paths = (svg: string): number => svg.split('<path ').length - 1;

describe('a drawing’s lines', () => {
  it('draws the pen, the brush and the marker as the shared sheet does', () => {
    const strokes = [line(), line({ tool: 'brush', width: 30, color: 'sun' }), line({ tool: 'marker', width: 12, color: 'sea' })];
    const svg = strokesSvg(strokes, 'cream');
    expect(svg).not.toBe('');
    expect(letterPaperSvg({ paper: DEFAULT_PAPER, strokes })).toContain(svg);
  });

  it('gives the pencil its grain and the crayon its waxy passes', () => {
    const pencil = strokesSvg([line({ tool: 'pencil', width: 5 })], 'cream');
    expect(paths(pencil)).toBe(2);
    expect(pencil).toContain('stroke-dasharray="7 4.5"');
    expect(pencil).toContain('stroke-linecap="butt"');
    const crayon = strokesSvg([line({ tool: 'crayon', width: 20 })], 'cream');
    expect(paths(crayon)).toBe(3);
    expect(crayon.match(/stroke-dasharray/g)).toHaveLength(2);
  });

  it('is nothing when nothing is drawn', () => {
    expect(strokesSvg([], 'night')).toBe('');
  });
});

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
