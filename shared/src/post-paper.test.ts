import { describe, expect, it } from 'vitest';
import { mix } from './art/svg.js';
import {
  PAPER_EDGE,
  PAPER_EDGES,
  PAPER_FEEL,
  PAPER_FEELS,
  PAPER_H,
  PAPER_SIDE,
  PAPER_STYLES,
  PAPER_TEXTS,
  PAPER_W,
  TYPED_INK,
  TYPED_SHEET,
  TYPED_TEXT,
  contrastRatio,
  feelShade,
  isDarkTone,
  isPaperText,
  paperColors,
  paperLay,
  printBelow,
  type LetterDecor,
  type LetterPaper,
} from './letter-paper.js';
import { linesOf } from './post-page.js';
import {
  LETTER_TEXT, READY_PAPERS, albumPaper, drawnOn, heldText, letterSize, letterToSend, paperOfLetter, paperOfPost, paperText, samePaper, sheetOfPost, underSheet,
} from './post-paper.js';

const ids = Array.from({ length: 1200 }, (_, i) => `post-${i}-${(i * 7919) % 997}`);
const [typed, , kilim] = READY_PAPERS as [LetterPaper, LetterPaper, LetterPaper];
const stroke = { tool: 'pen', color: 'navy', width: 6, points: [10, 10, 40, 40] } as const;

describe('the paper of a post', () => {
  it('is its writer’s, or always the same ready-made one, each about as often', () => {
    expect(paperOfPost({ id: 'a', decor: { paper: kilim } })).toBe(kilim);
    for (const paper of READY_PAPERS.slice(1, 13)) {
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

describe('what a paper is made of', () => {
  it('keeps the words as easy to read as on smooth paper', () => {
    // How much of the sheet a painted layer covers where words stand, seen from reading distance.
    const COVER = { rough: 0.035, fibre: 0.087, linen: 0.101, handmade: 0.033 } as const;
    for (const paper of READY_PAPERS) {
      const { ink, sheet } = paperColors(paper);
      const shade = paper.feel && PAPER_FEEL[paper.feel].shade;
      if (!shade) continue;
      const { colour, opacity } = feelShade(paper.tone);
      expect(contrastRatio(ink, mix(sheet, colour, COVER[shade] * opacity)), JSON.stringify(paper)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('is shown in the ready-made papers, every kind and every edge at least once', () => {
    expect(new Set(READY_PAPERS.map((p) => p.feel))).toEqual(new Set([undefined, ...PAPER_FEELS]));
    expect(new Set(READY_PAPERS.map((p) => p.edge))).toEqual(new Set([undefined, ...PAPER_EDGES]));
  });

  it('keeps the words of an edged sheet clear of its ends', () => {
    for (const style of PAPER_STYLES) {
      for (const edge of PAPER_EDGES) {
        const [plain, cut] = [paperLay({ style }), paperLay({ style, edge })];
        const head = PAPER_EDGE[edge].head + printBelow({ style, edge });
        expect(cut.top - plain.top).toBe(head);
        expect(cut.first - plain.first).toBe(head);
        expect(cut.foot - plain.foot).toBe(PAPER_EDGE[edge].foot);
      }
    }
  });
});

const short = 'Roj baş!';
const long = 'Îro ez bi dayika xwe re çûm bazarê û me hinarên sor kirîn. '.repeat(6);

describe('how large words are written on a sheet', () => {
  it('is large for a few words, smaller for many, and always one of the sizes', () => {
    for (const style of PAPER_STYLES) {
      expect(paperText(short, { style })).toBe(PAPER_TEXTS[0]);
      expect(paperText('', { style })).toBe(PAPER_TEXTS[0]);
      expect(paperText(long, { style })).toBeLessThan(PAPER_TEXTS[0]);
      expect(PAPER_TEXTS).toContain(paperText(long.repeat(9), { style }));
    }
  });

  it('stays while something is drawn beside the words, until they would leave the page', () => {
    expect(heldText(undefined, long, { style: 'lined' })).toBeUndefined();
    expect(heldText(60, short, { style: 'lined' })).toBe(60);
    expect(heldText(104, `${short} ${short}`, { style: 'lined' })).toBe(104);
    const text = heldText(104, long, { style: 'lined' })!;
    expect(text).toBeLessThan(104);
    const { top, rule } = paperLay({ style: 'lined', text });
    expect(top + linesOf(long, text, PAPER_W - 2 * PAPER_SIDE) * rule).toBeLessThan(PAPER_H);
  });
});

describe('a typewriter’s own sheet', () => {
  it('is a greyer cream with blacker ink, and any other colour or paper as it is', () => {
    expect(paperColors(typed)).toMatchObject({ sheet: TYPED_SHEET, ink: TYPED_INK });
    expect(paperColors({ ...typed, font: 'book' })).toEqual(paperColors({ style: 'plain', tone: 'cream', ink: 'charcoal' }));
    expect(paperColors({ ...typed, ink: 'crimson' }).ink).toBe(paperColors({ style: 'plain', tone: 'cream', ink: 'crimson' }).ink);
    expect(paperColors({ ...typed, feel: 'fibre' }).sheet).toBe(paperColors({ style: 'plain', tone: 'cream', ink: 'charcoal', feel: 'fibre' }).sheet);
    expect(contrastRatio(TYPED_INK, TYPED_SHEET)).toBeGreaterThan(12);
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
    expect(drawnOn({ ...plain, photos: [{ picture: 0, x: 400, y: 400, size: 520, turn: 0 }] })).toBe(true);
    expect(drawnOn(null)).toBe(false);
  });

  it('has its words at the size that suits them otherwise, whatever they were written at', () => {
    const sheet = sheetOfPost({ id: 'a', decor: { ...plain, paper: { ...plain.paper, text: 44 } } }, 'Roj baş!');
    expect(sheet).toEqual({ paper: { ...plain.paper, text: PAPER_TEXTS[0] }, strokes: [], notes: [] });
    expect(sheetOfPost({ id: 'a' }, 'Roj baş!').paper).toMatchObject(paperOfPost({ id: 'a' }));
  });

  it('is typed in one size on a typewriter’s paper, however few or many the words', () => {
    const paper = { ...typed, text: 104 } as const;
    for (const words of [short, long]) expect(sheetOfPost({ id: 'a', decor: { ...plain, paper } }, words).paper.text).toBe(TYPED_TEXT.latin);
    expect(sheetOfPost({ id: 'a', decor: { ...plain, paper } }, 'ڕۆژ باش!').paper.text).toBe(TYPED_TEXT.arabic);
    expect(isPaperText(TYPED_TEXT.latin) && isPaperText(TYPED_TEXT.arabic)).toBe(true);
    // What was typed before beside a drawing stays where the drawing was made for it.
    const drawn: LetterDecor = { ...plain, paper, strokes: [{ ...stroke, points: [...stroke.points] }] };
    expect(sheetOfPost({ id: 'a', decor: drawn }, short)).toBe(drawn);
  });
});

describe('the paper a letter is read on', () => {
  const paper = { ...kilim, text: LETTER_TEXT };
  const drawn: LetterDecor = { paper: kilim, strokes: [{ ...stroke, points: [...stroke.points] }], notes: [] };

  it('has its words as large as the app’s own text on a phone, the letters sent before too', () => {
    // A sheet on the narrowest common phone is about 330 points wide.
    expect((LETTER_TEXT / PAPER_W) * 330).toBeGreaterThan(16);
    expect(isPaperText(LETTER_TEXT)).toBe(true);
    expect(paperOfLetter(null).text).toBe(LETTER_TEXT);
    expect(paperOfLetter({ paper: kilim, strokes: [], notes: [] })).toEqual(paper);
    expect(paperOfLetter({ paper: typed, strokes: [], notes: [] }).text).toBe(LETTER_TEXT);
    expect(paperOfLetter({ paper: { ...typed, text: TYPED_TEXT.latin }, strokes: [], notes: [] }).text).toBe(TYPED_TEXT.latin);
  });

  it('grows with everything else a person reads, but not past its line, and is the same letter for everybody else', () => {
    expect([0.85, 1, 1.15, 1.3, 1.5, 2, 3].map(letterSize)).toEqual([50, 50, 50, 60, 72, 86, 86]);
    expect(isPaperText(letterSize(2))).toBe(true);
    const large = paperOfLetter({ paper: kilim, strokes: [], notes: [] }, 2);
    expect(large.text).toBe(letterSize(2));
    expect(letterToSend({ paper: large, strokes: [], notes: [] }).paper).toEqual(kilim);
    expect(paperOfLetter({ paper: { ...typed, text: TYPED_TEXT.latin }, strokes: [], notes: [] }, 2).text).toBe(TYPED_TEXT.latin);
  });

  it('keeps the words at the size a drawing was made beside', () => {
    expect(paperOfLetter(drawn)).toBe(kilim);
    expect(paperOfLetter(drawn, 2)).toBe(kilim);
    expect(paperOfLetter({ ...drawn, paper })).toBe(paper);
  });

  it('is sent with the size only where something is drawn beside the words', () => {
    expect(letterToSend({ paper, strokes: [], notes: [] }).paper).toEqual(kilim);
    expect(letterToSend({ ...drawn, paper }).paper).toBe(paper);
    expect(letterToSend(drawn)).toBe(drawn);
  });
});
