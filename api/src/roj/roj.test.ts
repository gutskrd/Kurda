import { describe, expect, it, vi } from 'vitest';
import { ROJ_MEMORY_TITLE_MAX, type RojLayers } from '@kurda/shared';
import { toItems, type ItemRow } from './items.js';
import { memoryTitle } from './memories.js';
import { checkNewRoj } from './service.js';

const NONE: RojLayers = { texts: [], stickers: [], word: null };
const words = { texts: [{ text: 'Roj baş', x: 1, y: 2, size: 90, turn: 0, font: 'clean', ink: 'white', plate: false }], stickers: [], word: null };
const problemOf = (run: () => unknown): unknown => {
  try {
    run();
  } catch (err) {
    return (err as { details?: { problem?: string } }).details?.problem;
  }
  return null;
};

describe('what a new Roj may be', () => {
  it('takes exactly the pictures its kind has, the view first', () => {
    expect(checkNewRoj({ kind: 'photo', pictureKey: 'a' })).toEqual({ keys: ['a'], ground: null, layers: NONE });
    expect(checkNewRoj({ kind: 'rubiru', pictureKey: 'a', faceKey: 'b' }).keys).toEqual(['a', 'b']);
    expect(checkNewRoj({ kind: 'words', ground: 'tea', layers: words })).toMatchObject({ keys: [], ground: 'tea' });
    for (const input of [
      { kind: 'photo' }, { kind: 'photo', faceKey: 'a' }, { kind: 'photo', pictureKey: 'a', faceKey: 'b' }, { kind: 'rubiru', pictureKey: 'a' },
      { kind: 'rubiru', faceKey: 'a' }, { kind: 'rubiru', pictureKey: 'a', faceKey: 'a' }, { kind: 'words', ground: 'tea', layers: words, pictureKey: 'a' },
    ] as const) {
      expect(problemOf(() => checkNewRoj(input)), JSON.stringify(input)).toBe('pictures');
    }
  });

  it('has a ground only when it is words, and then always', () => {
    expect(problemOf(() => checkNewRoj({ kind: 'words', layers: words }))).toBe('ground');
    expect(problemOf(() => checkNewRoj({ kind: 'words', ground: 'constructor', layers: words }))).toBe('ground');
    expect(problemOf(() => checkNewRoj({ kind: 'photo', pictureKey: 'a', ground: 'tea' }))).toBe('ground');
    expect(problemOf(() => checkNewRoj({ kind: 'words', ground: 'tea' }))).toBe('empty');
  });

  it('has a page of words on the other side of a photo, and on no other kind', () => {
    const page = { text: 'Roj baş', ground: 'dawn', font: 'book' };
    const layers = { ...NONE, page };
    expect(checkNewRoj({ kind: 'photo', pictureKey: 'a', layers }).layers).toEqual({ ...NONE, page });
    expect(checkNewRoj({ kind: 'rubiru', pictureKey: 'a', faceKey: 'b', layers }).layers).not.toHaveProperty('page');
    expect(checkNewRoj({ kind: 'words', ground: 'tea', layers: { ...words, page } }).layers).not.toHaveProperty('page');
    expect(checkNewRoj({ kind: 'card', card: { of: 'garden' }, layers }).layers).not.toHaveProperty('page');
    expect(problemOf(() => checkNewRoj({ kind: 'photo', pictureKey: 'a', layers: { ...NONE, page: { ...page, ground: 'lava' } } }))).not.toBeNull();
  });
});

describe('a new card', () => {
  it('names what it is of, brings no picture or ground, and needs no words', () => {
    expect(checkNewRoj({ kind: 'card', card: { of: 'garden' } })).toEqual({ keys: [], ground: null, layers: NONE });
    expect(problemOf(() => checkNewRoj({ kind: 'card' }))).toBe('card');
    expect(problemOf(() => checkNewRoj({ kind: 'photo', pictureKey: 'a', card: { of: 'garden' } }))).toBe('card');
    expect(problemOf(() => checkNewRoj({ kind: 'card', card: { of: 'garden' }, ground: 'tea' }))).toBe('ground');
    expect(problemOf(() => checkNewRoj({ kind: 'card', card: { of: 'garden' }, pictureKey: 'a' }))).toBe('pictures');
  });
});

describe('a memory’s name', () => {
  it('is kept without the space around and inside it, up to its length in letters', () => {
    expect(memoryTitle('  Havîna   li Wanê ')).toBe('Havîna li Wanê');
    expect(memoryTitle('🌞'.repeat(ROJ_MEMORY_TITLE_MAX))).toHaveLength(ROJ_MEMORY_TITLE_MAX * 2);
    for (const bad of ['', ' \n ', 'x'.repeat(ROJ_MEMORY_TITLE_MAX + 1)]) expect(problemOf(() => memoryTitle(bad))).toBe('title');
  });
});

describe('a Roj as its reader gets it', () => {
  const row = (over: Partial<ItemRow> = {}): ItemRow => ({
    id: 'r', author_id: 'owner', kind: 'rubiru', picture_key: 'view', face_key: 'face', video_key: null, video_state: null, video_ms: null, ground: null, card: null, layers: NONE, status: 'published',
    audience: 'friends', answers: 'friends', may_react: true, may_write: true,
    created_at: new Date(0), expires_at: new Date(1), picture_state: 'clear', face_state: 'clear', seen: false, reaction: null,
    reaction_face_key: null, reaction_face_state: null, seen_by: null, reacted: null, ...over,
  });
  const links = () => ({ publicUrl: (key: string) => `public/${key}`, ownerLinks: vi.fn(async (keys: readonly string[]) => new Map(keys.map((k) => [k, `private/${k}`]))) });

  it('gives a picture that waits to its owner alone, through a private link', async () => {
    const waiting = row({ status: 'held', face_state: 'held', seen_by: 0 });
    const mine = links();
    expect((await toItems([waiting], 'owner', mine))[0]).toMatchObject({ picture: 'public/view', face: 'private/face', checking: true, seenBy: 0, seen: true });
    const theirs = links();
    const [shown] = await toItems([waiting], 'friend', theirs);
    expect(shown).toMatchObject({ picture: 'public/view', face: null });
    expect(shown).not.toHaveProperty('checking');
    expect(shown).not.toHaveProperty('seenBy');
    expect(theirs.ownerLinks).not.toHaveBeenCalled();
  });

  it('gives a picture that was taken down to nobody, and asks for no private link when nothing waits', async () => {
    const asked = links();
    expect((await toItems([row({ picture_state: 'removed', seen_by: 2 })], 'owner', asked))[0]).toMatchObject({ picture: null, face: 'public/face', seenBy: 2 });
    expect(asked.ownerLinks).not.toHaveBeenCalled();
  });

  it('tells its owner who it is for, and a reader only what is closed to them', async () => {
    const who = { audience: 'everyone' as const, answers: 'nobody' as const };
    const closed = row({ ...who, may_react: false, may_write: false });
    const [mine] = await toItems([row({ ...who })], 'owner', links());
    expect(mine).toMatchObject({ who });
    expect(mine).not.toHaveProperty('mayReact');
    const [open, shut] = await toItems([row(), closed], 'friend', links());
    for (const key of ['who', 'mayReact', 'mayWrite']) expect(open, key).not.toHaveProperty(key);
    expect(shut).toMatchObject({ mayReact: false, mayWrite: false });
    expect(shut).not.toHaveProperty('who');
  });

  it('gives a reader the face behind their own reaction, and none for the emoji alone', async () => {
    const kept = links();
    const mine = { reaction: '😂' as const, reaction_face_key: 'mine', seen: true };
    const [clear, held, gone, plain] = await toItems(
      [row({ ...mine, reaction_face_state: 'clear' }), row({ ...mine, reaction_face_state: 'held' }), row({ ...mine, reaction_face_state: 'removed' }), row({ reaction: '😂' })], 'friend', kept,
    );
    expect([clear, held, gone, plain].map((i) => [i!.reaction, i!.reactionFace])).toEqual([['😂', 'public/mine'], ['😂', 'private/mine'], ['😂', null], ['😂', null]]);
    expect(kept.ownerLinks).toHaveBeenCalledExactlyOnceWith(['mine']);
  });

  it('has no reaction left of a face taken on the spot once that is gone', async () => {
    const now = { reaction: 'now' as const, reaction_face_key: 'mine' };
    const [held, gone, deleted] = await toItems([row({ ...now, reaction_face_state: 'held' }), row({ ...now, reaction_face_state: 'removed' }), row({ reaction: 'now' })], 'friend', links());
    expect([held, gone, deleted].map((i) => [i!.reaction, i!.reactionFace])).toEqual([['now', 'private/mine'], [null, null], [null, null]]);
  });
});
