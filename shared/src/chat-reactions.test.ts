import { describe, expect, it } from 'vitest';
import { applyFace, applyReaction, hasFace, isMessageMark, MESSAGE_MARKS, MESSAGE_REACTIONS, messagePile, myReaction, orderReactions, toggledReaction, type MessageFace } from './chat-reactions.js';

describe('message reactions', () => {
  it('offers the six that can be faces, one taken on the spot, and three that are only emoji', () => {
    expect(MESSAGE_MARKS).toEqual(['😍', '✌️', '👍', '😃', '😲', '😂', 'now', '❤️', '😢', '🙏']);
    expect(MESSAGE_REACTIONS).toEqual(MESSAGE_MARKS.filter((m) => m !== 'now'));
    expect(MESSAGE_MARKS.filter(hasFace)).toEqual(MESSAGE_MARKS.slice(0, 7));
    expect(['❤️', 'now', '🍎', '😮', null].map(isMessageMark)).toEqual([true, true, false, false, false]);
  });

  it('orders chips by the set and drops empty or unknown ones', () => {
    expect(
      orderReactions([
        { emoji: '👍', count: 2, mine: false },
        { emoji: '🍎', count: 3, mine: false },
        { emoji: '❤️', count: 1, mine: true },
        { emoji: '😢', count: 0, mine: false },
      ]),
    ).toEqual([
      { emoji: '👍', count: 2, mine: false },
      { emoji: '❤️', count: 1, mine: true },
    ]);
  });

  it('puts the reader’s reaction on, swaps it, and takes it off', () => {
    const on = applyReaction([], { was: null, now: '😂', mine: true });
    expect(on).toEqual([{ emoji: '😂', count: 1, mine: true }]);
    const swapped = applyReaction([...on, { emoji: '❤️', count: 2, mine: false }], { was: '😂', now: '❤️', mine: true });
    expect(swapped).toEqual([{ emoji: '❤️', count: 3, mine: true }]);
    expect(applyReaction(swapped, { was: '❤️', now: null, mine: true })).toEqual([{ emoji: '❤️', count: 2, mine: false }]);
  });

  it('counts the reader’s own change once when it is echoed back', () => {
    const shown = applyReaction(undefined, { was: null, now: '👍', mine: true });
    expect(applyReaction(shown, { was: null, now: '👍', mine: true })).toEqual(shown);
  });

  it('applies someone else’s change from what they had', () => {
    const list = [{ emoji: '❤️' as const, count: 2, mine: true }];
    expect(applyReaction(list, { was: null, now: '😲', mine: false })).toEqual([
      { emoji: '😲', count: 1, mine: false },
      { emoji: '❤️', count: 2, mine: true },
    ]);
    expect(applyReaction(list, { was: '❤️', now: null, mine: false })).toEqual([{ emoji: '❤️', count: 1, mine: true }]);
  });

  it('reads and toggles the reader’s reaction', () => {
    const list = [{ emoji: '🙏' as const, count: 1, mine: true }];
    expect(myReaction(list)).toBe('🙏');
    expect(myReaction(undefined)).toBeNull();
    expect(toggledReaction(list, '🙏')).toBeNull();
    expect(toggledReaction(list, '😢')).toBe('😢');
  });

  const face = (userId: string, reaction: MessageFace['reaction']): MessageFace => ({ userId, reaction, face: `https://cdn.test/${userId}.jpg`, faceId: userId });
  const given = (...rows: [emoji: MessageFace['reaction'], count: number][]) => rows.map(([emoji, count]) => ({ emoji, count, mine: false }));

  it('puts a new face first, in place of the one that person had, and keeps none without a picture', () => {
    const faces = applyFace([face('zelal', '👍')], 'azad', face('azad', '😂'));
    expect(faces.map((f) => f.userId)).toEqual(['azad', 'zelal']);
    expect(applyFace(faces, 'zelal', face('zelal', '😍')).map((f) => [f.userId, f.reaction])).toEqual([['zelal', '😍'], ['azad', '😂']]);
    expect(applyFace(faces, 'azad', { reaction: '❤️', face: null, faceId: null }).map((f) => f.userId)).toEqual(['zelal']);
    expect(applyFace(undefined, 'azad', null)).toEqual([]);
  });

  it('stands three rounds for everybody: faces, then each emoji once, then the ones given most again', () => {
    expect(messagePile([], [])).toEqual({ count: 0, rounds: [] });
    const marks = (...args: Parameters<typeof messagePile>): string[] => messagePile(...args).rounds.map((r) => (r.face ? `${r.reaction} face` : r.reaction));
    expect(marks(given(['❤️', 2]), [])).toEqual(['❤️', '❤️']);
    expect(marks(given(['👍', 1], ['❤️', 4]), [])).toEqual(['❤️', '👍', '❤️']);
    expect(marks(given(['😂', 1], ['👍', 2], ['❤️', 1]), [face('azad', '👍')])).toEqual(['👍 face', '😂', '👍']);
    expect(messagePile(given(['😂', 9]), [face('a', '😂'), face('b', '😂'), face('c', '😂'), face('d', '😂')])).toMatchObject({ count: 9, rounds: [{ faceId: 'a' }, { faceId: 'b' }, { faceId: 'c' }] });
    // a face that came with a count that no longer holds it
    expect(marks(given(['❤️', 1]), [face('azad', '👍')])).toEqual(['❤️']);
  });
});
