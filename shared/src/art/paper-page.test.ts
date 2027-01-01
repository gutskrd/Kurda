import { describe, expect, it } from 'vitest';
import { EDGE_DEEP, PAPER_EDGE, PAPER_EDGES, PAPER_STYLES, PAPER_TONES, type LetterPaper } from '../letter-paper.js';
import { READY_PAPERS } from '../post-paper.js';
import { PAGE_STRIP, paperPageEnds, paperPagePieces, paperPrintRoom, paperSheetRoom, type PagePiece, type PaperPageOptions } from './paper-page.js';
import { paperEnds } from './paper-edge.js';

const PHONE = { width: 390, height: 844, top: 100, bed: 120, rail: 60 };
const TILE = { width: 130, height: 163, bed: 32, fold: 22 };

const piecesOf = (page: PaperPageOptions): PagePiece[] => [...paperPagePieces(page), ...paperPageEnds(page)];
const drawingsOf = (page: PaperPageOptions): string[] => piecesOf(page).flatMap((piece) => ('svg' in piece ? [piece.svg] : []));
/** How much of its page a phone keeps in memory as drawings. */
const keptOf = (page: PaperPageOptions): number =>
  piecesOf(page).reduce((sum, p) => sum + ('svg' in p ? (p.strip === 'across' ? PAGE_STRIP : p.width) * (p.strip === 'down' ? PAGE_STRIP : p.height) : 0), 0) / (page.width * page.height);

describe('a page of paper', () => {
  it('is light to draw, on a phone and on a tile', () => {
    for (const tone of PAPER_TONES) {
      for (const style of PAPER_STYLES) {
        const paper: LetterPaper = { style, tone, ink: 'navy' };
        expect(drawingsOf({ paper, ...PHONE, lines: { step: 40, from: 300, above: true } }).join('').length, `${style} ${tone}`).toBeLessThan(12_000);
        expect(drawingsOf({ paper, ...TILE }).join('').length, `${style} ${tone}`).toBeLessThan(12_000);
      }
    }
  });

  it('is drawn only where something is on it: nothing on a bare page, and little on any but a dotted one', () => {
    for (const style of PAPER_STYLES) {
      const paper: LetterPaper = { style, tone: 'cream', ink: 'navy' };
      const kept = keptOf({ paper, ...PHONE, lines: { step: 40, from: 300, above: true } });
      if (style === 'plain') expect(piecesOf({ paper, ...PHONE })).toEqual([]);
      else if (style !== 'dotted') expect(kept, style).toBeLessThan(0.15);
      for (const edge of PAPER_EDGES) expect(keptOf({ paper: { ...paper, edge }, ...PHONE }) - kept, `${style} ${edge}`).toBeLessThan(0.15);
    }
  });

  it('stands every piece on the page, in whole points and large enough to be drawn', () => {
    for (const style of PAPER_STYLES) for (const edge of [undefined, ...PAPER_EDGES]) for (const mirrored of [false, true]) for (const at of [PHONE, TILE, { width: 361, height: 255, beside: 16 }, { width: 50, height: 64 }]) {
      const beside = ('beside' in at && at.beside) || 0;
      for (const piece of piecesOf({ paper: { style, tone: 'night', ink: 'navy', ...(edge ? { edge } : {}) }, ...at, mirrored })) {
        const where = `${style} ${edge} ${mirrored} ${at.width} ${JSON.stringify(piece).slice(0, 80)}`;
        expect(piece.width >= 1 && piece.height >= 1, where).toBe(true);
        expect(piece.x >= -beside && piece.y >= 0 && piece.x + piece.width <= at.width + beside && piece.y + piece.height <= at.height, where).toBe(true);
        expect([piece.x, piece.y, piece.width, piece.height].every(Number.isInteger), where).toBe(true);
      }
    }
  });

  it('uses only what every app can draw', () => {
    for (const paper of READY_PAPERS) {
      for (const svg of drawingsOf({ paper, ...PHONE })) {
        expect(svg).not.toMatch(/<(filter|mask|pattern|text|image|style)\b/);
        expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });

  it('leaves most of itself to the words, whatever is printed on it', () => {
    for (const style of PAPER_STYLES) {
      const { head, foot } = paperPrintRoom({ style }, PHONE.width);
      expect(head + foot).toBeLessThan(PHONE.height * 0.15);
      const tile = paperPrintRoom({ style }, TILE.width);
      expect(tile.head + tile.foot).toBeLessThan(TILE.height * 0.35);
    }
    expect(paperPrintRoom({ style: 'lined' }, 390)).toEqual({ head: 0, foot: 0 });
  });

  it('ends in its edge at its head and foot, laid over what is on it, with its ground past them', () => {
    const plain: LetterPaper = { style: 'plain', tone: 'white', ink: 'navy' };
    expect(paperPageEnds({ paper: plain, ...PHONE })).toEqual([]);
    for (const edge of PAPER_EDGES) {
      for (const at of [PHONE, TILE, { width: 50, height: 64 }]) {
        const paper: LetterPaper = { ...plain, edge };
        const ends = paperPageEnds({ paper, ...at });
        const drawn = ends.flatMap((piece) => ('svg' in piece ? [piece] : []));
        expect(drawn).toHaveLength(2);
        for (const { svg } of drawn) {
          expect(svg).not.toMatch(/NaN|undefined|Infinity/);
          expect(svg.length, edge).toBeLessThan(9_500);
        }
        // Between the page's own end and the drawn one lies flat ground, and the two overlap.
        const ground = ends.filter((piece) => 'fill' in piece);
        const top = ground.find((piece) => piece.y === 0);
        if (top) expect(top.height).toBeGreaterThan(drawn[0]!.y);
        else expect(drawn[0]!.y).toBe(0);
        const low = ground.find((piece) => piece.y > 0);
        expect(Math.max(...ends.map((piece) => piece.y + piece.height))).toBe(at.height);
        if (low) expect(low.y).toBeLessThan(drawn[1]!.y + drawn[1]!.height);
        const { head, foot } = paperSheetRoom(paper, at.width);
        expect(head + foot).toBeLessThan(at.height * 0.32);
        // What is painted on the sheet goes a little past its ends, which are laid over it.
        const sheet = paperPrintRoom(paper, at.width);
        expect(head).toBeLessThan(sheet.head);
        expect(foot).toBeLessThan(sheet.foot);
        expect(foot).toBeGreaterThan(0);
      }
    }
  });

  it('draws nothing of an edge further from it than its piece reaches', () => {
    for (const edge of PAPER_EDGES) {
      const { head, foot } = paperEnds({ tone: 'cream', edge }, { head: 500, foot: 1500, height: 2000 });
      // Plain lines alone: the ground's own corners at the page's ends are left out, and so is the tape, which has its own place.
      const far = (svg: string, at: number): number => Math.max(...[...svg.replace(/<g transform.*<\/g>/, '').matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map((m) => Number(m[2])).filter((y) => y !== 0 && y !== 2000).map((y) => Math.abs(y - at)));
      expect(far(head, 500), edge).toBeLessThan(50);
      expect(far(foot, 1500), edge).toBeLessThan(50);
    }
  });

  it('keeps words clear of what its edge does to the sheet: the tape, the holes and the tears', () => {
    for (const edge of PAPER_EDGES) {
      const plain = paperPrintRoom({ style: 'plain', edge }, 1000);
      expect(plain.head).toBeGreaterThanOrEqual(PAPER_EDGE[edge].head + EDGE_DEEP[edge].head);
      expect(plain.foot).toBeGreaterThanOrEqual(PAPER_EDGE[edge].foot + EDGE_DEEP[edge].foot);
    }
    // A woven band is taller than the tape across it, so it keeps the words clear by itself.
    const band = paperPrintRoom({ style: 'kilim', edge: 'taped' }, 1000).head - paperPrintRoom({ style: 'kilim' }, 1000).head;
    expect(band).toBeCloseTo(PAPER_EDGE.taped.head);
  });

  it('is wider by what stands beside it, and turns its print and its corner round for a reader from the right', () => {
    const paper: LetterPaper = { style: 'tulips', tone: 'cream', ink: 'navy' };
    const [wide] = paperPagePieces({ paper, ...PHONE, beside: 40 });
    expect(wide).toMatchObject({ x: -40, width: 470 });
    expect(drawingsOf({ paper, ...TILE, mirrored: true })).not.toEqual(drawingsOf({ paper, ...TILE }));
    const bough: LetterPaper = { ...paper, style: 'pomegranate' };
    const [left, right] = [true, false].map((mirrored) => paperPagePieces({ paper: bough, ...PHONE, mirrored })[0]!);
    expect(left!.x).toBe(0);
    expect(right!.x + right!.width).toBe(PHONE.width);
    expect(right!.width).toBeLessThan(PHONE.width / 2);
  });
});
