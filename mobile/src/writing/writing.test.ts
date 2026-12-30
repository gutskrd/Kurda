// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import { PixelRatio } from 'react-native';
import { DEFAULT_PAPER, TITLE_LEADING } from '@kurda/shared';
import { TRANSLATIONS } from '../i18n/translations';
import { ARABIC } from '../theme/Text';
import { typography } from '../theme/tokens';
import { caretPlace, caretSpan, caretX, carriageMove, linesIn, mirrorText } from './caret';
import { faceFamily, faceStyle, fontOf, hasArabic, pastLines, stripRoom, withFont } from './faces';
import { FIRST_LINES, typingPace } from './firstLines';

describe('the faces writing is set in', () => {
  it('leaves room for a handwritten Ê over its first line and a tail under its last, which takes no place', () => {
    const { paddingTop, marginTop, paddingBottom, marginBottom } = pastLines(45) as Record<string, number>;
    // At a title's line height the hat stands 0.3 of the size over the line, and the tail of a handwritten ع 0.35 of it under.
    expect(paddingTop).toBeGreaterThanOrEqual(45 * 0.3);
    expect(paddingBottom).toBeGreaterThanOrEqual(45 * 0.35);
    expect([paddingTop! + marginTop!, paddingBottom! + marginBottom!]).toEqual([0, 0]);
  });

  it('comes out at the very pixel Android asks for, on any phone, so a title’s j keeps its tail', () => {
    const { fround, floor, ceil, round, abs } = Math;
    const whole = (dots: number): boolean => abs(round(dots) - dots) < 1e-4;
    for (const dots of [1.5, 1.75, 2, 2.25, 2.625, 2.75, 2.8125, 3, 3.5, 4]) {
      vi.spyOn(PixelRatio, 'get').mockReturnValue(dots);
      for (let size = 17; size <= 150; size += 1) {
        const { paddingTop, paddingBottom } = pastLines(size) as Record<string, number>;
        const words = ceil(fround(round(size * TITLE_LEADING)) * dots);
        // A height that is not whole pixels gets one more; the room is rounded down. The words are cut wherever the rest is not theirs.
        const tall = fround(fround(fround(words / dots) + fround(paddingTop!)) + fround(paddingBottom!)) * dots;
        const view = whole(tall) ? round(tall) : ceil(tall);
        expect([dots, size, view - floor(fround(fround(paddingTop!) * dots)) - floor(fround(fround(paddingBottom!) * dots))]).toEqual([dots, size, words]);
      }
    }
    vi.restoreAllMocks();
  });

  it('keeps the tail of a handwritten ج on the strip behind it', () => {
    // On a strip a line is 1.3 of the size: the tail hangs 0.29 of it under the line, and a گ stands 0.2 over.
    expect(stripRoom('hand', 'پێنج', 40).paddingBottom).toBeGreaterThan(40 * 0.35);
    expect(stripRoom('hand', 'گەرم', 40).paddingTop).toBeGreaterThan(40 * 0.22);
    expect(stripRoom('hand', 'Çay', 40)).toEqual(stripRoom('clean', 'پێنج', 40));
  });

  it('sets each face at its own measure on the same line height, in the half for the words’ script', () => {
    expect(faceStyle('typewriter', 'Silav', 20, 26)).toEqual({ fontFamily: 'HevaloType-Regular', fontWeight: 'normal', fontSize: 20 * 0.936, lineHeight: 26, includeFontPadding: false });
    // A hand is drawn small, so it is set larger, and the lines stay on the rules.
    expect(faceStyle('hand', 'Silav', 20, 26)).toMatchObject({ fontFamily: 'Caveat-Regular', fontSize: 26, lineHeight: 26 });
    expect(faceStyle('hand', 'سڵاو', 20, 26)).toMatchObject({ fontFamily: 'ArefRuqaa-Regular', fontSize: 22, lineHeight: 26 });
    expect(faceStyle('book', 'ئەمڕۆ', 20, 26).fontFamily).toBe('NotoNaskhArabic-Regular');
    // A line height left out follows the size.
    expect(faceStyle('book', 'Roj baş', 20).lineHeight).toBe(26);
  });

  it('sets the app’s own face as every other word, Arabic script a little larger', () => {
    expect(faceStyle('clean', 'Silav', 20, 26)).toEqual({ fontFamily: typography.fontFamily, fontSize: 20, lineHeight: 26, includeFontPadding: false });
    expect(faceStyle(undefined, 'سڵاو', 20, 26)).toMatchObject({ fontFamily: typography.fontFamily, fontSize: 20 * ARABIC.size, lineHeight: 26 });
  });

  it('names only a face other than the app’s, for a surface with sizes of its own', () => {
    expect(faceFamily('book', 'Silav')).toEqual({ fontFamily: 'Lora-Regular', fontWeight: 'normal' });
    expect(faceFamily('typewriter', 'سڵاو')).toEqual({ fontFamily: 'Vazirmatn-Regular', fontWeight: 'normal' });
    expect(faceFamily('clean', 'Silav')).toEqual({});
    expect(faceFamily(null, 'Silav')).toEqual({});
  });

  it('never asks for a bolder one of a face carried in one weight, which Android would draw in the phone’s own', () => {
    for (const font of ['typewriter', 'hand', 'book'] as const) expect(faceStyle(font, 'Silav', 20).fontWeight).toBe('normal');
    expect(faceStyle('clean', 'Silav', 20).fontWeight).toBeUndefined();
  });

  it('keeps a chosen face on the paper, and keeps none for the app’s own', () => {
    const book = withFont(DEFAULT_PAPER, 'book');
    expect(book).toEqual({ ...DEFAULT_PAPER, font: 'book' });
    expect(DEFAULT_PAPER).not.toHaveProperty('font');
    const clean = withFont(book, 'clean');
    expect(clean).toEqual(DEFAULT_PAPER);
    expect(clean).not.toHaveProperty('font');
    expect(fontOf(book)).toBe('book');
    expect(fontOf(DEFAULT_PAPER)).toBe('clean');
    expect(fontOf(null)).toBe('clean');
  });

  it('tells Arabic script from Latin', () => {
    expect(hasArabic('Silav! سڵاو')).toBe(true);
    expect(hasArabic('Roj baş, Nazê!')).toBe(false);
    expect(hasArabic('')).toBe(false);
  });
});

describe('where the caret stands', () => {
  it('splits the writing into the paragraphs before the caret and its own up to it', () => {
    expect(caretSpan('Silav\nTu çawa yî?', 8)).toEqual({ before: 'Silav', prefix: 'Tu' });
    expect(caretSpan('Silav', 3)).toEqual({ before: null, prefix: 'Sil' });
    expect(caretSpan('ab', 99)).toEqual({ before: null, prefix: 'ab' });
    expect(caretSpan('ab', -4)).toEqual({ before: null, prefix: '' });
    // Just after a new line, and on an empty line between two.
    expect(caretSpan('ab\n', 3)).toEqual({ before: 'ab', prefix: '' });
    expect(caretSpan('a\n\nb', 3)).toEqual({ before: 'a\n', prefix: '' });
  });

  it('lays an empty line out as a line, with a mark of no width to measure it by', () => {
    expect(mirrorText('')).toBe('\u200b');
    expect(mirrorText('a\n')).toBe('a\n\u200b');
    expect(mirrorText('a')).toBe('a');
  });

  it('counts lines from a copy’s height, and puts the caret after the letters of its last line', () => {
    expect(linesIn(0, 20)).toBe(1);
    expect(linesIn(61, 20)).toBe(3);
    expect(linesIn(10, 0)).toBe(1);
    const lines = [
      { x: 0, width: 300 },
      { x: 10, width: 50 },
    ];
    expect(caretX(lines, false)).toBe(60);
    // Right to left, the letters run out at their left end.
    expect(caretX(lines, true)).toBe(10);
    expect(caretX([], false)).toBe(0);
    expect(caretPlace(2, 3, 40)).toEqual({ line: 4, x: 40 });
    expect(caretPlace(0, 0, 5)).toEqual({ line: 0, x: 5 });
  });

  it('moves the carriage along for a key, back for a new line, and straight there for anything else', () => {
    const on = (line: number, x = 10) => ({ line, x });
    expect(carriageMove(null, on(0), true)).toBe('jump');
    expect(carriageMove(on(0), on(0, 30), true)).toBe('type');
    expect(carriageMove(on(0), on(0, 30), false)).toBe('type');
    expect(carriageMove(on(0, 200), on(1), true)).toBe('return');
    // Two new lines typed in one moment are one long return.
    expect(carriageMove(on(0, 200), on(2), true)).toBe('return');
    // A tap on the next line is not a carriage return.
    expect(carriageMove(on(0), on(1), false)).toBe('jump');
    // Deleting back over a line break glides back up.
    expect(carriageMove(on(1), on(0, 200), true)).toBe('type');
    expect(carriageMove(on(4), on(1), true)).toBe('jump');
  });
});

describe('first lines for an empty page', () => {
  it('offers the same few lines in each Kurdish, each in its own script and with its meaning', () => {
    expect(FIRST_LINES.kmr.length).toBeGreaterThan(2);
    expect(FIRST_LINES.ckb.map((l) => l.meaning)).toEqual(FIRST_LINES.kmr.map((l) => l.meaning));
    for (const { line } of FIRST_LINES.kmr) expect(hasArabic(line), line).toBe(false);
    for (const { line } of FIRST_LINES.ckb) expect(hasArabic(line), line).toBe(true);
    for (const { meaning } of FIRST_LINES.kmr) expect(TRANSLATIONS.en[meaning], meaning).toBeTruthy();
    // Read in Kurdish, a line means itself, so it needs no gloss.
    for (const { line, meaning } of FIRST_LINES.kmr) expect(TRANSLATIONS.ku[meaning]).toBe(line);
    for (const { line, meaning } of FIRST_LINES.ckb) expect(TRANSLATIONS.ckb[meaning]).toBe(line);
  });

  it('types at a calm pace, a beat longer after a word and longer still after a sentence', () => {
    const pace = typingPace('Silav! Tu');
    expect(pace).toHaveLength(9);
    for (const ms of pace) expect(ms).toBeGreaterThanOrEqual(60);
    for (const ms of pace) expect(ms).toBeLessThan(300);
    // After "!", the space waits longest; after the space, "T" waits longer than a letter inside a word.
    expect(pace[6]).toBeGreaterThan(Math.max(...pace.slice(0, 6)));
    expect(pace[7]).toBeGreaterThan(pace[8]!);
    expect(typingPace('سڵاو!')).toHaveLength(5);
  });
});
