import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JOINT_LIVE_MS, type JointEvent, type JointLive } from '@kurda/shared';
import { GONE_MS, STILL_HERE_MS, teller, together } from './together';

const [ZELAL, BARAN, P1, P2] = ['zelal', 'baran', 'p1', 'p2'];
const LOOK = { tool: 'pen', color: 'crimson', width: 6 } as const;
type Heard = Extract<JointEvent, { type: 'joint_live' }>;
const from = (by: string, more: Partial<Heard> = {}): Heard => ({ type: 'joint_live', by, page: P1, doing: 'look', ...more });

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => vi.useRealTimers());

describe('who is on a board', () => {
  it('knows which page each is on, and is the same until somebody comes, goes or turns a page', () => {
    const here = together();
    here.hear(from(ZELAL));
    const first = here.pages();
    here.hear(from(ZELAL, { at: [10, 20], doing: 'line' }));
    expect([...first]).toEqual([[ZELAL, P1]]);
    expect(here.pages()).toBe(first);
    here.hear(from(ZELAL, { page: P2 }));
    here.hear(from(BARAN));
    expect([...here.pages()]).toEqual([[ZELAL, P2], [BARAN, P1]]);
    here.hear(from(ZELAL, { bye: true }));
    expect([...here.pages()]).toEqual([[BARAN, P1]]);
  });

  it('keeps a hand where it was lifted, and nowhere on a page it has not touched yet', () => {
    const here = together();
    here.hear(from(ZELAL, { at: [10, 20], doing: 'line' }));
    here.hear(from(ZELAL));
    expect(here.hand(ZELAL)).toMatchObject({ at: [10, 20], doing: 'look' });
    here.hear(from(ZELAL, { page: P2 }));
    expect(here.hand(ZELAL)).toMatchObject({ page: P2, at: null });
  });

  it('lets go of somebody whose phone went silent', () => {
    const here = together();
    here.hear(from(ZELAL));
    vi.advanceTimersByTime(GONE_MS - 1000);
    here.hear(from(BARAN));
    here.tidy();
    expect(here.pages().size).toBe(2);
    vi.advanceTimersByTime(2000);
    here.tidy();
    expect([...here.pages().keys()]).toEqual([BARAN]);
  });
});

describe('a line under somebody’s pen', () => {
  it('grows with what is heard, and goes once it was laid', () => {
    const here = together();
    here.hear(from(ZELAL, { doing: 'line', line: { id: 'a', from: 0, points: [1, 1, 2, 2], look: LOOK } }));
    here.hear(from(ZELAL, { doing: 'line', line: { id: 'a', from: 2, points: [3, 3] } }));
    expect(here.lines()).toEqual([expect.objectContaining({ id: 'a', by: ZELAL, points: [1, 1, 2, 2, 3, 3], before: 2 })]);
    here.laid((id) => id === 'a');
    expect(here.lines()).toEqual([]);
  });

  it('is not begun in the middle, and is not waited for when its phone is gone', () => {
    const here = together();
    here.hear(from(ZELAL, { doing: 'line', line: { id: 'a', from: 40, points: [3, 3] } }));
    expect(here.lines()).toEqual([]);
    here.hear(from(ZELAL, { doing: 'line', line: { id: 'b', from: 0, points: [3, 3], look: LOOK } }));
    vi.advanceTimersByTime(10_000);
    here.tidy();
    expect([here.lines(), here.pages().size]).toEqual([[], 1]);
  });

  it('carries a thing until its finger does something else', () => {
    const here = together();
    here.hear(from(ZELAL, { doing: 'sticker', held: { id: 's', x: 5, y: 6, turn: 0 } }));
    expect(here.carried('s')).toMatchObject({ x: 5, y: 6 });
    here.hear(from(ZELAL));
    expect(here.carried('s')).toBeNull();
    here.hear(from(ZELAL, { doing: 'sticker', held: { id: 's', x: 7, y: 6, turn: 0 } }));
    here.put(['other', 's']);
    expect(here.carried('s')).toBeNull();
  });
});

describe('a face thrown to everybody', () => {
  it('rises until it has landed, a friend’s and one’s own alike, and never too many at once', () => {
    const here = together();
    here.hear(from(ZELAL, { face: '😂' }));
    here.throwFace('me', '👍');
    expect(here.faces().map(({ by, face }) => [by, face])).toEqual([[ZELAL, '😂'], ['me', '👍']]);
    here.landed(here.faces()[0]!.key);
    expect(here.faces().map(({ by }) => by)).toEqual(['me']);
    for (let i = 0; i < 20; i += 1) here.hear(from(BARAN, { face: '😲' }));
    expect(here.faces()).toHaveLength(8);
    expect(new Set(here.faces().map(({ key }) => key)).size).toBe(8);
  });
});

describe('what this phone says of its own hand', () => {
  let sent: JointLive[];
  const start = (anyone = true) => {
    sent = [];
    return teller((live) => sent.push(live) > 0, () => anyone, { page: P1 });
  };

  it('is said at once and then no more often than the others need, with every point of a line', () => {
    const own = start();
    own.say({ doing: 'line', at: [1, 1], line: { id: 'a', from: 0, points: [1, 1], look: LOOK } });
    vi.advanceTimersByTime(0);
    own.say({ at: [2, 2], line: { id: 'a', from: 1, points: [2, 2] } });
    own.say({ at: [3, 3], line: { id: 'a', from: 2, points: [3, 3] } });
    vi.advanceTimersByTime(JOINT_LIVE_MS);
    expect(sent).toEqual([
      { page: P1, doing: 'line', at: [1, 1], line: { id: 'a', from: 0, points: [1, 1], look: LOOK } },
      { page: P1, doing: 'line', at: [3, 3], line: { id: 'a', from: 1, points: [2, 2, 3, 3] } },
    ]);
  });

  it('throws a face once, with where the hand is, and never again with what follows', () => {
    const own = start();
    own.say({ at: [7, 8] });
    vi.advanceTimersByTime(0);
    own.say({ face: '😍' });
    vi.advanceTimersByTime(2 * JOINT_LIVE_MS + STILL_HERE_MS);
    expect(sent).toEqual([
      { page: P1, doing: 'look', at: [7, 8] },
      { page: P1, doing: 'look', at: [7, 8], face: '😍' },
      { page: P1, doing: 'look', at: [7, 8] },
    ]);
  });

  it('puts down what was in the finger with the word that follows, also when that was not said yet', () => {
    const own = start();
    own.say({ doing: 'sticker', at: [1, 1], held: { id: 's', x: 1, y: 1, turn: 0 } });
    vi.advanceTimersByTime(0);
    own.say({ doing: 'sticker', at: [2, 2], held: { id: 's', x: 2, y: 2, turn: 0 } });
    own.say({ doing: 'sticker', at: [3, 3] });
    vi.advanceTimersByTime(JOINT_LIVE_MS);
    expect(sent.map(({ at, held }) => [at, held?.x])).toEqual([[[1, 1], 1], [[3, 3], undefined]]);
  });

  it('says a long line in parts that fit together', () => {
    const own = start();
    const points = Array.from({ length: 300 }, (_, i) => i);
    own.say({ doing: 'line', line: { id: 'a', from: 0, points, look: LOOK } });
    vi.advanceTimersByTime(JOINT_LIVE_MS * 3);
    expect(sent.map(({ line }) => [line!.from, line!.points.length, line!.look !== undefined])).toEqual([[0, 120, true], [60, 120, false], [120, 60, false]]);
    expect(sent.flatMap(({ line }) => line!.points)).toEqual(points);
  });

  it('goes on saying that it is here while nothing moves', () => {
    const own = start();
    own.say({ page: P2 });
    vi.advanceTimersByTime(STILL_HERE_MS * 2 + 500);
    expect(sent.map(({ page, line }) => [page, line])).toEqual([[P2, undefined], [P2, undefined], [P2, undefined]]);
    own.stop();
    vi.advanceTimersByTime(STILL_HERE_MS * 3);
    expect(sent).toHaveLength(3);
  });

  it('is only a greeting while nobody else is here', () => {
    const own = start(false);
    own.say({ hello: true });
    vi.advanceTimersByTime(0);
    own.say({ doing: 'line', at: [1, 1] });
    vi.advanceTimersByTime(1000);
    own.say({ bye: true });
    expect(sent.map((live) => [live.hello, live.bye])).toEqual([[true, undefined], [undefined, true]]);
  });
});
