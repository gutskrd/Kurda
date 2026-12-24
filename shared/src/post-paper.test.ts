import { describe, expect, it } from 'vitest';
import { PAPER_H, PAPER_SIDE, PAPER_STYLES, PAPER_TEXTS, PAPER_W, contrastRatio, isDarkTone, paperColors, paperLay, type LetterDecor } from './letter-paper.js';
import { linesOf } from './post-page.js';
import { READY_PAPERS, albumPaper, drawnOn, heldText, paperOfPost, paperText, samePaper, sheetOfPost, underSheet } from './post-paper.js';

const ids = Array.from({ length: 1200 }, (_, i) => `post-${i}-${(i * 7919) % 997}`);
const kilim = READY_PAPERS[1]!;
const stroke = { tool: 'pen', color: 'navy', width: 6, points: [10, 10, 40, 40] } as const;

describe('the paper of a post', () => {
  it('is its writer’s, or always the same ready-made one, each about as often', () => {
    expect(paperOfPost({ id: 'a', decor: { paper: kilim } })).toBe(kilim);
    for (const paper of READY_PAPERS) {
      const used = ids.filter((id) => paperOfPost({ id }) === paper).length;
      expect(used).toBeGreaterThan(60);
      expect(used).toBeLessThan(140);
    }
  });

  it('is one of papers that all look different and read easily', () => {
    READY_PAPERS.forEach((paper, i) => {
      expect(READY_PAPERS.findIndex((other) => samePaper(other, paper))).toBe(i);
      const { ink, sheet } = paperColors(paper);
      expect(contrastRatio(ink, sheet)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(sheet, underSheet(paper))).toBeGreaterThan(1.1);
    });
  });

  it('is deep and plain under pictures, whose captions are white', () => {
    for (const id of ids) expect(albumPaper(id)).toMatchObject({ style: 'plain' });
    for (const id of ids) expect(isDarkTone(albumPaper(id).tone)).toBe(true);
  });
});

describe('how large words are written on a sheet', () => {
  const short = 'Roj baş!';
  const long = 'Îro ez bi dayika xwe re çûm bazarê û me hinarên sor kirîn. '.repeat(6);

  it('is large for a few words, smaller for many, and always one of the sizes', () => {
    for (const style of PAPER_STYLES) {
      expect(paperText(short, style)).toBe(PAPER_TEXTS[0]);
      expect(paperText('', style)).toBe(PAPER_TEXTS[0]);
      expect(paperText(long, style)).toBeLessThan(PAPER_TEXTS[0]);
      expect(PAPER_TEXTS).toContain(paperText(long.repeat(9), style));
    }
  });

  it('stays while something is drawn beside the words, until they would leave the page', () => {
    expect(heldText(undefined, long, 'lined')).toBeUndefined();
    expect(heldText(60, short, 'lined')).toBe(60);
    expect(heldText(104, `${short} ${short}`, 'lined')).toBe(104);
    const text = heldText(104, long, 'lined')!;
    expect(text).toBeLessThan(104);
    const { top, rule } = paperLay({ style: 'lined', text });
    expect(top + linesOf(long, text, PAPER_W - 2 * PAPER_SIDE) * rule).toBeLessThan(PAPER_H);
  });
});

describe('the sheet a post is read on', () => {
  const plain: LetterDecor = { paper: { style: 'lined', tone: 'cream', ink: 'navy' }, strokes: [], notes: [] };

  it('is as it was written where something is drawn, noted or stuck on it', () => {
    const drawn: LetterDecor = { ...plain, strokes: [{ ...stroke, points: [...stroke.points] }] };
    expect(drawnOn(drawn)).toBe(true);
    expect(sheetOfPost({ id: 'a', decor: drawn }, 'Roj baş!')).toBe(drawn);
    expect(drawnOn({ ...plain, stickers: [{ kind: 'tea', x: 1, y: 1, size: 100, turn: 0 }] })).toBe(true);
    expect(drawnOn({ ...plain, stickers: [{ kind: 'tea', x: 1, y: 1, size: 100, turn: 0, on: 0 }] })).toBe(false);
    expect(drawnOn(null)).toBe(false);
  });

  it('has its words at the size that suits them otherwise, whatever they were written at', () => {
    const sheet = sheetOfPost({ id: 'a', decor: { ...plain, paper: { ...plain.paper, text: 44 } } }, 'Roj baş!');
    expect(sheet).toEqual({ paper: { ...plain.paper, text: PAPER_TEXTS[0] }, strokes: [], notes: [] });
    expect(sheetOfPost({ id: 'a' }, 'Roj baş!').paper).toMatchObject(paperOfPost({ id: 'a' }));
  });
});
