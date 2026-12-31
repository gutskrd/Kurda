import { describe, expect, it } from 'vitest';
import { EDGE_DEEP, PAPER_EDGE, PAPER_EDGES, PAPER_STYLES, PAPER_TONES, PAPER_W, type LetterPaper } from '../letter-paper.js';
import { READY_PAPERS } from '../post-paper.js';
import { isPlainSheet, paperPageEdgeSvg, paperPageSvg, paperPrintRoom, paperSheetRoom } from './paper-page.js';

const PHONE = { width: 390, height: 844, top: 100, bed: 120, rail: 60 };
const TILE = { width: 130, height: 163, bed: 32, fold: 22 };

describe('a page of paper', () => {
  it('is light to draw, on a phone and on a tile', () => {
    for (const tone of PAPER_TONES) {
      for (const style of PAPER_STYLES) {
        const paper: LetterPaper = { style, tone, ink: 'navy' };
        expect(paperPageSvg({ paper, ...PHONE, lines: { step: 40, from: 300, above: true } }).length, `${style} ${tone}`).toBeLessThan(12_000);
        expect(paperPageSvg({ paper, ...TILE }).length, `${style} ${tone}`).toBeLessThan(12_000);
      }
    }
  });

  it('is known to be bare exactly where its drawing holds nothing but its colour', () => {
    const ends = [undefined, ...PAPER_EDGES];
    for (const style of PAPER_STYLES) for (const edge of ends) for (const fold of [0, 22]) for (const edged of [true, false]) {
      const paper: LetterPaper = { style, tone: 'cream', ink: 'navy', ...(edge ? { edge } : {}) };
      const inside = paperPageSvg({ paper, ...PHONE, fold }, edged).replace(/^<svg[^>]*>/, '').replace('</svg>', '');
      expect(isPlainSheet({ paper, fold }, edged), `${style} ${edge} ${fold} ${edged}`).toBe(/^<rect [^>]*\/>$/.test(inside));
    }
  });

  it('carries a typewriter’s specks in the one drawing, the large ones beside the words', () => {
    const paper: LetterPaper = { style: 'plain', tone: 'cream', ink: 'charcoal', font: 'typewriter' };
    expect(isPlainSheet({ paper, flecked: 50 })).toBe(false);
    const layers = [...paperPageSvg({ paper, ...PHONE, flecked: 50 }).matchAll(/<path d="([^"]+)"[^>]* stroke-linecap="round"\/>/g)].map((m) => [...m[1]!.matchAll(/M(\d+) /g)].map((x) => Number(x[1])));
    expect(layers).toHaveLength(4);
    expect(layers[0]!.some((x) => x > 200 && x < 800)).toBe(true);
    expect(layers.slice(2).flat().every((x) => x < 50 || x > PAPER_W - 50)).toBe(true);
  });

  it('uses only what every app can draw', () => {
    for (const paper of READY_PAPERS) {
      const svg = paperPageSvg({ paper, ...PHONE });
      expect(svg).not.toMatch(/<(filter|mask|pattern|text|image|style)\b/);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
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

  it('ends in its edge at its head and foot, drawn with it or laid over it', () => {
    const plain: LetterPaper = { style: 'plain', tone: 'white', ink: 'navy' };
    expect(paperPageEdgeSvg({ paper: plain, ...PHONE })).toBeNull();
    for (const edge of PAPER_EDGES) {
      for (const at of [PHONE, TILE, { width: 50, height: 64 }]) {
        const paper: LetterPaper = { ...plain, edge };
        const alone = paperPageEdgeSvg({ paper, ...at })!;
        expect(alone).not.toMatch(/NaN|undefined|Infinity/);
        expect(alone.length, edge).toBeLessThan(18_000);
        const ends = alone.replace(/^<svg[^>]*>|<\/svg>$/g, '');
        expect(paperPageSvg({ paper, ...at })).toContain(ends);
        expect(paperPageSvg({ paper, ...at }, false)).not.toContain(ends);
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
    expect(paperPageSvg({ paper, ...PHONE, beside: 40 })).toContain('width="470" height="844"');
    expect(paperPageSvg({ paper, ...TILE, mirrored: true })).not.toBe(paperPageSvg({ paper, ...TILE }));
  });
});
