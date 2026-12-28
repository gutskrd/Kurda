import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER, JOINT_BATCH_MAX, JOINT_SHEET, thingsOn, type JointChange, type JointThing, type JointView, type JointWhat } from '@kurda/shared';
import { answered, caughtUp, deskFrom, did, heard, isBehind, mayTake, nextUndone, noRoomFor, redone, roomToDraw, seenOn, sending, undone, unsent, type Desk } from './desk';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ME, FRIEND, P1, P2] = [id(1), id(2), id(11), id(12)];
const line = (at = 10): JointWhat => ({ kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points: [at, at, at + 50, at] } });
const note = (text: string): JointWhat => ({ kind: 'note', note: { text, x: 500, y: 700, size: 'm', color: 'crimson', turn: 0 } });
const put = (n: number, what: JointWhat = line(), page = P1): JointChange => ({ put: { id: id(n), page, ...what } });
const kept = (n: number, by: string, what: JointWhat = line(), page = P1, at = n): JointThing => ({ ...what, id: id(n), page, by, n: at });

const view = (seq: number, things: JointThing[] = [], pages = [{ id: P1, by: FRIEND }]): JointView => ({
  id: id(99), status: 'open', starter: FRIEND, paper: DEFAULT_PAPER, seq, people: [], pages, things, postId: null,
});
const on = (desk: Desk, page = P1): string[] => thingsOn(seenOn(desk, ME), page).map((thing) => thing.id);
/** The server keeps what is on its way, as the next number. */
const keeps = (desk: Desk, from = desk.kept.seq): Desk =>
  answered(desk, { from, seq: from + 1, refused: [], things: desk.sent.map((change, i) => ('put' in change ? { ...change.put, by: ME, n: 500 + i } : { id: 'take' in change ? change.take : '', gone: true })) });

describe('what a hand lays on a board made together', () => {
  it('is there at once, over what was kept, and stays when the server has it', () => {
    let desk = did(deskFrom(view(3, [kept(20, FRIEND)])), [put(30)], ME);
    expect(on(desk)).toEqual([id(20), id(30)]);
    desk = sending(desk);
    expect([desk.sent.length, desk.waiting.length]).toEqual([1, 0]);
    expect(on(desk)).toEqual([id(20), id(30)]);
    desk = keeps(desk);
    expect([desk.sent.length, desk.kept.seq]).toEqual([0, 4]);
    expect(on(desk)).toEqual([id(20), id(30)]);
  });

  it('goes again when nobody answered, with what came after it', () => {
    let desk = sending(did(deskFrom(view(1)), [put(30)], ME));
    desk = did(desk, [put(30, line(80))], ME);
    desk = unsent(did(desk, [put(31)], ME));
    expect(desk.waiting).toEqual([put(30, line(80)), put(31)]);
  });

  it('is sent in its last state only, and not at all when it is gone before it went', () => {
    let desk = did(deskFrom(view(1)), [put(30, note('Sil'))], ME);
    desk = did(desk, [put(30, note('Silav'))], ME);
    expect(desk.waiting).toEqual([put(30, note('Silav'))]);
    desk = did(desk, [{ take: id(30) }], ME);
    expect(desk.waiting).toEqual([]);
    expect(on(desk)).toEqual([]);
  });

  it('takes a page of its own away with what lies on it, and puts all of it back', () => {
    const mine = [{ id: P1, by: FRIEND }, { id: P2, by: ME }];
    const desk = did(deskFrom(view(1, [kept(20, ME, line(), P2)], mine)), [{ takePage: P2 }], ME);
    expect([seenOn(desk, ME).pages, on(desk, P2)]).toEqual([[{ id: P1, by: FRIEND }], []]);
    expect([seenOn(undone(desk, ME), ME).pages, on(undone(desk, ME), P2)]).toEqual([mine, [id(20)]]);
  });

  it('never takes a page a friend has used since', () => {
    const board = (things: JointThing[], pages = [{ id: P1, by: FRIEND }, { id: P2, by: ME }]) => seenOn(deskFrom(view(1, things, pages)), ME);
    expect(mayTake(board([kept(20, ME, line(), P2)]), P2, ME)).toBe(true);
    expect(mayTake(board([kept(20, FRIEND, line(), P2)]), P2, ME)).toBe(false);
    expect(mayTake(board([]), P1, ME)).toBe(false);
    expect(mayTake(board([], [{ id: P2, by: ME }]), P2, ME)).toBe(false);
    // Its own way back then goes to what it did before the page.
    let desk = did(did(deskFrom(view(1)), [put(30)], ME), [{ addPage: P2 }], ME);
    expect(nextUndone(desk, ME)).toEqual([{ takePage: P2 }]);
    desk = heard(keeps(sending(desk)), { from: 2, seq: 3, things: [kept(21, FRIEND, line(), P2)], pages: [{ id: P1, by: FRIEND }, { id: P2, by: ME }] });
    expect(nextUndone(desk, ME)).toEqual([{ take: id(30) }]);
    expect(seenOn(undone(desk, ME), ME).pages).toHaveLength(2);
  });

  it('takes more words in the same note back together with the first', () => {
    let desk = did(deskFrom(view(1)), [put(30, note('Si'))], ME);
    desk = did(desk, [put(30, note('Silav'))], ME, true);
    desk = did(desk, [put(31, note('Bira'))], ME, true);
    expect(desk.before).toHaveLength(2);
    const none = undone(undone(desk, ME), ME);
    expect(on(none)).toEqual([]);
    expect(seenOn(redone(none, ME), ME).things.get(id(30))).toMatchObject(note('Silav'));
  });

  it('goes as many at a time as the server takes', () => {
    const desk = sending(did(deskFrom(view(1)), Array.from({ length: JOINT_BATCH_MAX + 5 }, (_, i) => put(100 + i)), ME));
    expect([desk.sent.length, desk.waiting.length]).toEqual([JOINT_BATCH_MAX, 5]);
    expect(sending(desk)).toBe(desk);
  });

  it('is gone again when it was refused, and is no step to take back', () => {
    let desk = sending(did(did(deskFrom(view(1)), [put(30)], ME), [put(31)], ME));
    desk = answered(desk, { from: 1, seq: 2, things: [{ ...(line() as JointThing), id: id(30), page: P1, by: ME, n: 1 }], refused: [{ at: 1, why: 'too-many-strokes' }] });
    expect(on(desk)).toEqual([id(30)]);
    expect(desk.before).toHaveLength(1);
  });
});

describe('a hand’s own way back and forward', () => {
  it('goes over its own things only, whatever the others did in between', () => {
    let desk = did(deskFrom(view(1)), [put(30)], ME);
    desk = keeps(sending(desk));
    desk = heard(desk, { from: 2, seq: 3, things: [kept(20, FRIEND, line(), P1, 600)] });
    desk = undone(desk, ME);
    expect(on(desk)).toEqual([id(20)]);
    expect(desk.waiting).toEqual([{ take: id(30) }]);
    desk = redone(desk, ME);
    expect(on(desk)).toEqual([id(30), id(20)]);
    expect([undone(undone(desk, ME), ME).before.length, redone(desk, ME)]).toEqual([0, desk]);
  });

  it('puts back where a thing was, and what was taken away', () => {
    const mine = kept(30, ME, note('Silav'));
    const moved: JointWhat = { kind: 'note', note: { ...(mine as Extract<JointThing, { kind: 'note' }>).note, x: 100 } };
    let desk = did(deskFrom(view(5, [mine])), [put(30, moved)], ME);
    expect(undone(desk, ME).waiting).toEqual([put(30, note('Silav'))]);
    desk = did(desk, [{ take: id(30) }], ME);
    desk = undone(desk, ME);
    expect(seenOn(desk, ME).things.get(id(30))).toMatchObject({ kind: 'note', note: { x: 100 } });
  });

  it('brings a page back where it was with what this hand had on it', () => {
    const pages = [{ id: P1, by: FRIEND }, { id: P2, by: ME }, { id: id(13), by: FRIEND }];
    const desk = did(deskFrom(view(5, [kept(30, ME, line(), P2), kept(31, ME, note('Silav'), P2)], pages)), [{ takePage: P2 }], ME);
    expect(seenOn(desk, ME).pages).toHaveLength(2);
    expect(on(desk, P2)).toEqual([]);
    const again = undone(desk, ME);
    expect(seenOn(again, ME).pages.map((page) => page.id)).toEqual([P1, P2, id(13)]);
    expect(on(again, P2)).toEqual([id(30), id(31)]);
    // A page taken away and added again are both sent, in that order.
    expect(again.waiting.map((change) => Object.keys(change)[0])).toEqual(['takePage', 'addPage', 'put', 'put']);
  });

  it('forgets what was taken back once the hand does something new', () => {
    const desk = did(undone(did(deskFrom(view(1)), [put(30)], ME), ME), [put(31)], ME);
    expect(desk.after).toEqual([]);
  });
});

describe('what the others do', () => {
  it('is shown at once also when it overtook something, and is in order once that is here', () => {
    let desk = heard(deskFrom(view(1)), { from: 2, seq: 3, things: [kept(21, FRIEND, line(), P1, 2)] });
    expect([isBehind(desk), on(desk)]).toEqual([true, [id(21)]]);
    desk = heard(desk, { from: 1, seq: 2, things: [kept(20, FRIEND, line(), P1, 1)] });
    expect([isBehind(desk), desk.kept.seq, on(desk)]).toEqual([false, 3, [id(20), id(21)]]);
    // Heard twice changes nothing.
    expect(heard(desk, { from: 1, seq: 2, things: [{ id: id(20), gone: true }] }).kept).toBe(desk.kept);
  });

  it('is asked for when it was missed, without losing what is on its way', () => {
    let desk = sending(did(deskFrom(view(1)), [put(30)], ME));
    desk = heard(desk, { from: 4, seq: 5, things: [kept(24, FRIEND, line(), P1, 5)] });
    desk = caughtUp(desk, view(5, [kept(22, FRIEND, line(), P1, 3), kept(24, FRIEND, line(), P1, 5)]));
    expect([isBehind(desk), on(desk)]).toEqual([false, [id(22), id(24), id(30)]]);
  });
});

describe('room on a sheet', () => {
  it('is what the page and all of them still take', () => {
    const things = Array.from({ length: JOINT_SHEET.notes }, (_, i) => kept(100 + i, FRIEND, note('Silav')));
    const { kept: board } = deskFrom(view(5, things));
    expect(noRoomFor(board, P1, note('Bash'))).toBe('too-many-notes');
    expect(noRoomFor(board, P2, note('Bash'))).toBeNull();
    expect(roomToDraw(board, P1)).toEqual({ strokes: JOINT_SHEET.strokes, points: JOINT_SHEET.points });
  });
});
