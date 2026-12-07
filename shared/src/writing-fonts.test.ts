import { describe, expect, it } from 'vitest';
import { WRITING_FACES, WRITING_FONTS, writingFace, writingFaceFiles } from './writing-fonts.js';
import { checkLetterDecor, isPlainDecor, strokeLayers, DEFAULT_PAPER, DRAW_TOOLS, STROKE_LOOK, STROKE_WIDTHS } from './letter-paper.js';
import { checkPostDecor, postProblems } from './post-composer.js';

const decor = (paper: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ paper: { ...DEFAULT_PAPER, ...paper }, strokes: [], notes: [], ...extra });
const line = { tool: 'pencil', color: 'navy', width: 4, points: [100, 200, 300, 260, 500, 240] };

describe('writing faces', () => {
  it('sets a text in the face for its own script, and the app’s own face for clean', () => {
    expect(writingFace('hand', 'Silav heval!')?.family).toBe('Caveat-Regular');
    expect(writingFace('hand', 'سڵاو هاوڕێ')?.family).toBe('ArefRuqaa-Regular');
    expect(writingFace('typewriter', 'Rojbaş, ez hatim. سڵاو')?.family).toBe('Vazirmatn-Regular');
    expect(writingFace('clean', 'Silav')).toBeNull();
    expect(writingFace(undefined, 'Silav')).toBeNull();
  });

  it('names every face of every choice once among the files', () => {
    const files = writingFaceFiles().map((f) => f.file);
    expect(new Set(files).size).toBe(files.length);
    for (const font of WRITING_FONTS.filter((f) => f !== 'clean')) {
      const pair = WRITING_FACES[font as Exclude<typeof font, 'clean'>];
      expect(files).toContain(pair.latin.file);
      expect(files).toContain(pair.arabic.file);
    }
  });
});

describe('a letter’s face', () => {
  it('keeps a chosen face, drops the app’s own, and refuses one it does not know', () => {
    const hand = checkLetterDecor(decor({ font: 'hand' }), { strokes: true });
    expect(hand.ok && hand.value.paper.font).toBe('hand');
    const clean = checkLetterDecor(decor({ font: 'clean' }), { strokes: true });
    expect(clean.ok && 'font' in clean.value.paper).toBe(false);
    expect(checkLetterDecor(decor({ font: 'comic' }), { strokes: true })).toEqual({ ok: false, problem: 'shape' });
  });

  it('counts a face as more than plain paper', () => {
    const hand = checkLetterDecor(decor({ font: 'hand' }), { strokes: true });
    expect(hand.ok && isPlainDecor(hand.value)).toBe(false);
    const none = checkLetterDecor(decor({}), { strokes: true });
    expect(none.ok && isPlainDecor(none.value)).toBe(true);
  });
});

describe('the pencil and the crayon', () => {
  it('are tools with widths and a look, and draw within their widths', () => {
    for (const tool of DRAW_TOOLS) {
      expect(STROKE_WIDTHS[tool]).toBeDefined();
      expect(STROKE_LOOK[tool]).toBeDefined();
      expect(strokeLayers({ tool, width: STROKE_WIDTHS[tool][0], points: [0, 0, 10, 10] }).length).toBeGreaterThan(0);
    }
    expect(checkLetterDecor(decor({}, { strokes: [line] }), { strokes: true }).ok).toBe(true);
    expect(checkLetterDecor(decor({}, { strokes: [{ ...line, width: 20 }] }), { strokes: true })).toEqual({ ok: false, problem: 'stroke-width' });
  });

  it('lay a pencil’s grain and a crayon’s wax as broken passes over a soft line', () => {
    const pencil = strokeLayers(line as never);
    expect(pencil.some((l) => l.dash)).toBe(true);
    const crayon = strokeLayers({ ...line, tool: 'crayon', width: 20 } as never);
    expect(crayon).toHaveLength(3);
    expect(new Set(crayon.map((l) => l.d)).size).toBe(3);
    expect(strokeLayers({ ...line, tool: 'pen' } as never)).toEqual([{ d: expect.any(String), width: 4, opacity: 1, cap: 'round', dash: null }]);
  });
});

describe('a post’s decor', () => {
  it('may carry a drawing, notes and stickers when written, and only a face over pictures', () => {
    const note = { text: 'Silav', x: 500, y: 400, size: 'm', color: 'navy', turn: 0 };
    expect(checkPostDecor(decor({ font: 'book' }, { strokes: [line], notes: [note] }), { pictures: 0 }).ok).toBe(true);
    expect(checkPostDecor(decor({ font: 'hand' }), { pictures: 2 }).ok).toBe(true);
    expect(checkPostDecor(decor({}, { strokes: [line] }), { pictures: 2 })).toEqual({ ok: false, problem: 'drawing-not-here' });
    expect(checkPostDecor(decor({}, { notes: [note] }), { pictures: 2 })).toEqual({ ok: false, problem: 'drawing-not-here' });
    const sticker = { kind: 'heart', x: 500, y: 400, size: 170, turn: 0 };
    expect(checkPostDecor(decor({}, { stickers: [sticker] }), { pictures: 0 }).ok).toBe(true);
    expect(checkPostDecor(decor({}, { stickers: [sticker] }), { pictures: 2 })).toEqual({ ok: false, problem: 'drawing-not-here' });
  });

  it('sticks stickers on a post’s pictures, by the picture and in its own units', () => {
    const onPicture = { kind: 'tea', x: 900, y: 1200, size: 240, turn: -8, on: 1 };
    const kept = checkPostDecor(decor({}, { stickers: [onPicture] }), { pictures: 2 });
    expect(kept.ok && kept.value.stickers).toEqual([onPicture]);
    // a picture the post does not have, or no pictures at all
    expect(checkPostDecor(decor({}, { stickers: [{ ...onPicture, on: 2 }] }), { pictures: 2 })).toEqual({ ok: false, problem: 'shape' });
    expect(checkPostDecor(decor({}, { stickers: [onPicture] }), { pictures: 0 })).toEqual({ ok: false, problem: 'shape' });
    expect(checkPostDecor(decor({}, { stickers: [{ ...onPicture, on: 0.5 }] }), { pictures: 2 })).toEqual({ ok: false, problem: 'shape' });
    expect(checkPostDecor(decor({}, { stickers: [{ ...onPicture, x: 1001 }] }), { pictures: 2 })).toEqual({ ok: false, problem: 'off-page' });
    expect(checkPostDecor(decor({}, { stickers: [{ ...onPicture, y: 4001 }] }), { pictures: 2 })).toEqual({ ok: false, problem: 'off-page' });
  });

  it('counts a drawing alone as something to post', () => {
    expect(postProblems({ body: '' }).map((p) => p.code)).toContain('EMPTY_POST');
    expect(postProblems({ body: '', drawn: true }).map((p) => p.code)).not.toContain('EMPTY_POST');
  });
});
