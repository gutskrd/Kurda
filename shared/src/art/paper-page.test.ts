import { describe, expect, it } from 'vitest';
import { PAPER_STYLES, PAPER_TONES, type LetterPaper } from '../letter-paper.js';
import { READY_PAPERS } from '../post-paper.js';
import { paperPageSvg, paperPrintRoom } from './paper-page.js';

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

  it('uses only what every app can draw', () => {
    for (const paper of READY_PAPERS) {
      const svg = paperPageSvg({ paper, ...PHONE });
      expect(svg).not.toMatch(/<(filter|mask|pattern|text|image|style)\b/);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('leaves most of itself to the words, whatever is printed on it', () => {
    for (const style of PAPER_STYLES) {
      const { head, foot } = paperPrintRoom(style, PHONE.width);
      expect(head + foot).toBeLessThan(PHONE.height * 0.15);
      const tile = paperPrintRoom(style, TILE.width);
      expect(tile.head + tile.foot).toBeLessThan(TILE.height * 0.35);
    }
    expect(paperPrintRoom('lined', 390)).toEqual({ head: 0, foot: 0 });
  });

  it('is wider by what stands beside it, and turns its print and its corner round for a reader from the right', () => {
    const paper: LetterPaper = { style: 'tulips', tone: 'cream', ink: 'navy' };
    expect(paperPageSvg({ paper, ...PHONE, beside: 40 })).toContain('width="470" height="844"');
    expect(paperPageSvg({ paper, ...TILE, mirrored: true })).not.toBe(paperPageSvg({ paper, ...TILE }));
  });
});
