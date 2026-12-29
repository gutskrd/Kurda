import type { JointBoard, JointChange, JointEvent, JointPerson, JointRefusal, JointSpoken, JointView, LetterPaper } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiError } from '../api/types';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { openBoard, sendChanges } from './api';
import { answered, caughtUp, deskFrom, did, heard, isBehind, nextRedone, nextUndone, redone, seenOn, sending, undone, unsent, type Desk } from './desk';

/**
 * One board open on this phone (desk.ts has the arithmetic): it asks for the board, sends what the hand lays on it, hears
 * what the others lay, and asks again for whatever it missed. Changes that could not go up wait on the phone, also when
 * the app is closed, and go up the next time the board is open with a connection.
 */

/** What is laid goes up at most this often, in milliseconds, so a quick hand's lines go together. */
const GAP = 450;
/** How long something heard too early may wait for what came before it, before the board is asked for. */
const LATE = 700;
/** How long to wait before trying again after a failure, growing to the most. */
const AGAIN = 1500;
const AGAIN_MOST = 20_000;
/** How long after a change it is kept on the phone, in case the app is closed before it went up. */
const KEEP = 500;

export type BoardEnd = 'gone' | 'posted';

export interface BoardState {
  /** Null until it has been read. */
  board: JointBoard | null;
  starter: string;
  people: readonly JointPerson[];
  /** Whether this hand has something to take back, or to do again. */
  back: boolean;
  forth: boolean;
  /** Something laid here is still on this phone only. */
  waits: boolean;
  /** The last try did not reach the server. */
  cutOff: boolean;
  /** Why it could not be read at all. */
  failed: ApiError | null;
  /** It is over for this person: posted, thrown away, or they are not on it any more. */
  over: BoardEnd | null;
  postId: string | null;
}

export interface BoardSession {
  get: () => BoardState;
  subscribe: (told: () => void) => () => void;
  /** Reads the board, or what is new on it. */
  read: () => Promise<void>;
  /** Something the hand did; `goesOn` with the last thing, it is taken back together with that. */
  act: (changes: readonly JointChange[], goesOn?: boolean) => void;
  undo: () => void;
  redo: () => void;
  /** What the undo or redo would change. */
  desk: () => Desk | null;
  hear: (event: JointEvent) => void;
  people: (people: readonly JointPerson[]) => void;
  paper: (kept: { seq: number; paper: LetterPaper }) => void;
  /** What came of a recording put on it or taken off. */
  spoken: (said: JointSpoken) => void;
  end: (how: BoardEnd, postId?: string) => void;
  /** Sends all that waits and says whether nothing does any more. */
  settle: () => Promise<boolean>;
  close: () => void;
}

export const waitingKey = (me: string, board: string): string => `hevalo:joint:${me}:${board}`;

function changesIn(raw: string | null): JointChange[] {
  try {
    const kept: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(kept) ? (kept as JointChange[]) : [];
  } catch {
    return [];
  }
}

export function boardSession(
  client: ApiClient,
  id: string,
  me: string,
  news: {
    /** Changes the server would not keep. */
    onRefused: (why: readonly JointRefusal[]) => void;
    /** Changes it would not take at all, as from somebody who may not post now. */
    onStopped: (error: ApiError) => void;
  },
  { store = deviceStore, now = Date.now }: { store?: DeviceStore; now?: () => number } = {},
): BoardSession {
  const told = new Set<() => void>();
  let desk: Desk | null = null;
  let state: BoardState = { board: null, starter: '', people: [], back: false, forth: false, waits: false, cutOff: false, failed: null, over: null, postId: null };
  let closed = false;
  let busy: Promise<void> | null = null;
  let reading: Promise<void> | null = null;
  let sentAt = -GAP;
  let failures = 0;
  const timers: Partial<Record<'send' | 'late' | 'keep', ReturnType<typeof setTimeout>>> = {};
  const after = (which: keyof typeof timers, ms: number, then: () => void): void => {
    clearTimeout(timers[which]);
    timers[which] = setTimeout(() => {
      timers[which] = undefined;
      then();
    }, ms);
  };

  const show = (more: Partial<BoardState> = {}): void => {
    state = {
      ...state,
      ...(desk ? { board: seenOn(desk, me), back: nextUndone(desk, me).length > 0, forth: nextRedone(desk, me).length > 0, waits: desk.sent.length + desk.waiting.length > 0 } : {}),
      ...more,
    };
    for (const tell of [...told]) tell();
  };
  const keep = (): void => {
    if (!desk) return;
    const left = [...desk.sent, ...desk.waiting];
    void (left.length > 0 ? store.set(waitingKey(me, id), JSON.stringify(left)) : store.remove(waitingKey(me, id)));
  };
  /** The desk as it is now; what is new on it is shown, kept on the phone and sent. */
  const set = (next: Desk, more?: Partial<BoardState>): void => {
    desk = next;
    show(more);
    if (!closed) after('keep', KEEP, keep);
    if (isBehind(next) && !timers.late) after('late', LATE, () => void (desk && isBehind(desk) ? read() : undefined));
    push();
  };

  const over = (how: BoardEnd, postId: string | null = null): void => {
    if (state.over) return;
    desk = desk && { ...desk, sent: [], waiting: [] };
    void store.remove(waitingKey(me, id));
    show({ over: how, postId });
  };

  /** Sends what waits, a moment after the last time or once the wait after a failure is over. */
  function push(wait = Math.max(0, sentAt + GAP - now())): void {
    if (closed || state.over || busy || timers.send || !desk || desk.waiting.length === 0) return;
    after('send', wait, () => void send());
  }
  function send(): Promise<void> {
    busy ??= sendOnce().finally(() => {
      busy = null;
      if (failures > 0) push(Math.min(AGAIN_MOST, AGAIN * 2 ** (failures - 1)));
      else push();
    });
    return busy;
  }
  async function sendOnce(): Promise<void> {
    if (!desk || state.over) return;
    desk = sending(desk);
    if (desk.sent.length === 0) return;
    sentAt = now();
    const changes = desk.sent;
    const res = await sendChanges(client, id, changes);
    if (!desk || state.over) return;
    if (res.ok) {
      failures = 0;
      set(answered(desk, res.data), { cutOff: false });
      const why = res.data.refused.filter(({ at }) => !('take' in (changes[at] ?? {}))).map((one) => one.why);
      if (why.length > 0) news.onRefused(why);
      return;
    }
    const { kind, status, code } = res.error;
    if (code === 'JOINT_NOT_FOUND') return void (await read());
    if (kind === 'network' || kind === 'server' || kind === 'rate_limited' || kind === 'unauthorized' || status === 408) {
      failures += 1;
      set(unsent(desk), { cutOff: kind === 'network' });
      return;
    }
    // Asked again it would be refused again, so it is let go of and said.
    failures = 0;
    set(answered(desk, { from: desk.kept.seq, seq: desk.kept.seq, things: [], refused: changes.map((_, at) => ({ at, why: 'shape' as const })) }));
    news.onStopped(res.error);
  }

  function read(): Promise<void> {
    reading ??= readOnce().finally(() => {
      reading = null;
    });
    return reading;
  }
  async function readOnce(): Promise<void> {
    if (state.over) return;
    const res = await openBoard(client, id, desk?.kept.seq ?? 0);
    if (state.over) return;
    if (!res.ok) {
      if (res.error.code === 'JOINT_NOT_FOUND') over('gone');
      else show(desk ? { cutOff: res.error.kind === 'network' } : { failed: res.error });
      return;
    }
    const view: JointView = res.data;
    if (view.status === 'posted') return over('posted', view.postId);
    const next = desk ? caughtUp(desk, view) : deskFrom(view, changesIn(await store.get(waitingKey(me, id))));
    failures = 0;
    // With the connection back, what waited for a later try goes now.
    clearTimeout(timers.send);
    timers.send = undefined;
    set(next, { starter: view.starter, people: view.people, failed: null, cutOff: false });
  }

  return {
    get: () => state,
    subscribe: (tell) => {
      told.add(tell);
      return () => void told.delete(tell);
    },
    read,
    act: (changes, goesOn) => desk && !state.over && set(did(desk, changes, me, goesOn)),
    undo: () => desk && !state.over && set(undone(desk, me)),
    redo: () => desk && !state.over && set(redone(desk, me)),
    desk: () => desk,
    hear: (event) => {
      if (event.type === 'joint_people') return show({ people: event.people });
      if (event.type === 'joint_posted') return over('posted', event.postId);
      if (event.type === 'joint_over') return over('gone');
      if (event.type === 'joint_behind') return void read();
      if (event.type === 'joint_things' && desk) set(heard(desk, event));
    },
    people: (people) => show({ people }),
    paper: ({ seq, paper }) => desk && set(heard(desk, { from: seq - 1, seq, things: [], paper })),
    spoken: ({ from, seq, people }) => desk && set(heard(desk, { from, seq, things: [] }), { people }),
    end: over,
    settle: async () => {
      for (let tries = 0; tries < 6 && desk && desk.sent.length + desk.waiting.length > 0 && !state.over; tries++) {
        if (failures > 1) return false;
        clearTimeout(timers.send);
        timers.send = undefined;
        await send();
      }
      return desk !== null && desk.sent.length + desk.waiting.length === 0 && !state.over;
    },
    close: () => {
      closed = true;
      clearTimeout(timers.send);
      clearTimeout(timers.late);
      clearTimeout(timers.keep);
      keep();
      told.clear();
      // The last lines still go up, and stay on the phone if they cannot.
      if (desk && !state.over && desk.waiting.length > 0) void (busy ?? Promise.resolve()).then(sendOnce).then(keep);
    },
  };
}
