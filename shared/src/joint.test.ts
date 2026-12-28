import { describe, expect, it } from 'vitest';
import {
  JOINT_ALL, JOINT_PAGES_MAX, JOINT_PHOTOS_MAX, JOINT_SHEET, NO_LOAD, bindJoint, checkJointWhat, isJointId, jointFull, jointLoad, jointSheet, loadWith,
  type JointThing, type JointWhat,
} from './joint.js';
import { DEFAULT_PAPER, NOTE_MAX, PAPER_H, PAPER_W, PHOTOS_MAX } from './letter-paper.js';
import { checkPostDecor } from './post-composer.js';
import { pagesWith } from './post-pages.js';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const line = (points: number[] = [10, 10, 20, 30]): JointWhat => ({ kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points } });
const note = (text = 'Silav'): JointWhat => ({ kind: 'note', note: { text, x: 500, y: 700, size: 'm', color: 'crimson', turn: 0 } });
const sticker: JointWhat = { kind: 'sticker', sticker: { kind: 'rose', x: 500, y: 400, size: 170, turn: 0 } };
const photo = (mediaKey: string, y = 400): JointWhat => ({ kind: 'photo', photo: { x: 500, y, size: 520, turn: 4 }, mediaKey });
let n = 0;
const lay = (what: JointWhat, page = id(1), at = ++n, by = id(900)): JointThing => ({ ...what, id: id(1000 + at), page, by, n: at });

describe('one thing on a shared sheet', () => {
  it('is held to what a letter’s are', () => {
    for (const what of [line(), note(), sticker, photo('image-post/a.webp')]) expect(checkJointWhat(what)).toEqual({ ok: true, value: what });
    expect(checkJointWhat({ kind: 'line', line: { tool: 'spray', color: 'crimson', width: 6, points: [1, 1, 2, 2] } }).ok).toBe(false);
    expect(checkJointWhat({ kind: 'video' })).toEqual({ ok: false, problem: 'shape' });
    expect(checkJointWhat(null)).toEqual({ ok: false, problem: 'shape' });
  });

  it('lies on its one sheet, which does not go on below as a letter’s paper does', () => {
    expect(checkJointWhat(line([10, 10, 20, PAPER_H + 1]))).toEqual({ ok: false, problem: 'off-page' });
    expect(checkJointWhat({ ...photo('image-post/a.webp', PAPER_H + 1) }).ok).toBe(false);
  });

  it('has an id of the server’s own shape', () => {
    expect([isJointId(id(1)), isJointId('A'.repeat(36)), isJointId(7)]).toEqual([true, false, false]);
  });
});

describe('a board as the post it becomes', () => {
  it('has its sheets in order with the empty ones left out, and its pictures counted through them', () => {
    const things = [lay(photo('b'), id(3)), lay(line(), id(1)), lay(photo('a'), id(1)), lay(note(), id(3))];
    const { decor, mediaKeys } = bindJoint(DEFAULT_PAPER, [{ id: id(1) }, { id: id(2) }, { id: id(3) }], things);
    expect(mediaKeys).toEqual(['a', 'b']);
    expect(decor.photos?.map((p) => p.picture)).toEqual([0]);
    expect(decor.pages).toHaveLength(1);
    expect(decor.pages![0]!.photos?.map((p) => p.picture)).toEqual([1]);
    expect(checkPostDecor(decor, { pictures: 2, joint: true })).toMatchObject({ ok: true });
  });

  it('paints what was laid first under what came later, whichever order it is heard in', () => {
    const [first, second] = [lay(line([1, 1, 2, 2])), lay(line([3, 3, 4, 4]))];
    expect(jointSheet([second, first]).on.strokes.map((s) => s.points[0])).toEqual([1, 3]);
  });

  it('says which lines are whose where more than one drew, the same on every page', () => {
    const by = (who: number, page = id(1)): JointThing => lay(line(), page, ++n, id(who));
    const things = [by(901), by(902), by(902, id(2)), by(901, id(2)), by(903, id(2))];
    const { decor } = bindJoint(DEFAULT_PAPER, [{ id: id(1) }, { id: id(2) }], things);
    expect([decor.strokes, decor.pages![0]!.strokes].map((lines) => lines.map((l) => l.hand))).toEqual([[undefined, 1], [1, undefined, 2]]);
    const checked = checkPostDecor(decor, { pictures: 0, joint: true });
    expect(checked.ok && checked.value).toEqual(decor);
    expect(checkPostDecor(decor, { pictures: 0 }).ok).toBe(false);
  });

  it('loses only the print when one of its pictures is taken down', () => {
    const { decor } = bindJoint(DEFAULT_PAPER, [{ id: id(1) }], [lay(photo('a')), lay(photo('b')), lay(line())]);
    const left = pagesWith({ body: '', decor }, ['a', 'b'], ['b']).decor!;
    expect([left.photos?.map((p) => p.picture), left.strokes]).toEqual([[0], decor.strokes]);
  });

  it('is refused when its prints are not the post’s pictures, each once and in order', () => {
    const { decor } = bindJoint(DEFAULT_PAPER, [{ id: id(1) }], [lay(photo('a')), lay(photo('b'))]);
    const [first, second] = decor.photos!;
    expect(checkPostDecor({ ...decor, photos: [second, first] }, { pictures: 2, joint: true }).ok).toBe(false);
    expect(checkPostDecor({ ...decor, photos: [first] }, { pictures: 2, joint: true }).ok).toBe(false);
  });

  it('can always be posted, however full it was drawn', () => {
    const pages = Array.from({ length: JOINT_PAGES_MAX }, (_, i) => ({ id: id(i + 1) }));
    const each = Math.floor(JOINT_ALL.points / JOINT_ALL.strokes);
    const points = Array.from({ length: each * 2 }, (_, i) => (i % 2 ? PAPER_H - 1 - i / 100 : PAPER_W - 1 - i / 100));
    const things: JointThing[] = [];
    for (let i = 0; i < JOINT_ALL.strokes; i += 1) things.push(lay(line(points), id((i % JOINT_PAGES_MAX) + 1)));
    for (let i = 0; i < JOINT_ALL.notes; i += 1) things.push(lay(note('ڵ'.repeat(NOTE_MAX)), id((i % JOINT_PAGES_MAX) + 1)));
    for (let i = 0; i < JOINT_ALL.stickers; i += 1) things.push(lay(sticker, id((i % JOINT_PAGES_MAX) + 1)));
    for (let i = 0; i < JOINT_PHOTOS_MAX; i += 1) things.push(lay(photo(`p${i}`), id((i % JOINT_PAGES_MAX) + 1)));
    for (const { id: page } of pages) expect(jointFull(jointLoad(things.filter((t) => t.page === page)), jointLoad(things))).toBeNull();
    const { decor, mediaKeys } = bindJoint(DEFAULT_PAPER, pages, things);
    const checked = checkPostDecor(decor, { pictures: mediaKeys.length, joint: true });
    expect(checked.ok ? 'fits' : checked.problem).toBe('fits');
  });
});

describe('how full a sheet is', () => {
  it('goes up with what is laid and down again with what is taken away', () => {
    const on = jointLoad([line(), line([1, 1, 2, 2, 3, 3]), note(), sticker, photo('a')]);
    expect(on).toEqual({ strokes: 2, points: 5, notes: 1, stickers: 1, photos: 1 });
    expect(loadWith(loadWith(NO_LOAD, 'line', 3), 'line', 3, -1)).toEqual(NO_LOAD);
  });

  it('is said by what there is too much of', () => {
    expect(jointFull(NO_LOAD, NO_LOAD)).toBeNull();
    expect(jointFull({ ...NO_LOAD, points: JOINT_SHEET.points + 1 }, NO_LOAD)).toBe('too-many-points');
    expect(jointFull(NO_LOAD, { ...NO_LOAD, strokes: JOINT_ALL.strokes + 1 })).toBe('too-many-strokes');
    expect(jointFull({ ...NO_LOAD, photos: PHOTOS_MAX + 1 }, NO_LOAD)).toBe('too-many-photos');
    expect(jointFull(NO_LOAD, { ...NO_LOAD, photos: JOINT_PHOTOS_MAX + 1 })).toBe('too-many-photos');
  });
});
