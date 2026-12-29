import { useSyncExternalStore } from 'react';
import { JOINT_LIVE_MS, JOINT_LIVE_POINTS, type JointDoing, type JointEvent, type JointLive, type PaperStroke, type RojReaction } from '@kurda/shared';

/**
 * Who is on a board this moment and what their hands do there (shared joint.ts `JointLive`), heard over the live
 * connection and kept nowhere else. Every phone says where it is as it moves, and now and then while it does not, so one
 * that lost its connection is not shown for long as if it were still there.
 */

/** A phone that only looks says so this often, and one not heard of for this long has left. */
export const STILL_HERE_MS = 20_000;
export const GONE_MS = 50_000;
/** A line whose pen says nothing more for this long is not waited for. */
const LOST_LINE_MS = 9_000;

export interface Hand {
  /** The page they have open. */
  page: string;
  /** Where they last touched it, in page units; null since they have not yet. */
  at: readonly [x: number, y: number] | null;
  doing: JointDoing;
  /** When they last did something but look, and when they were last heard. */
  since: number;
  heard: number;
}

/** A line under somebody's pen, as far as it was heard. */
export interface FriendLine {
  id: string;
  by: string;
  page: string;
  look: Omit<PaperStroke, 'points'>;
  points: number[];
  /** How many points had been heard before the last, and when those came: they are drawn over the time to the next. */
  before: number;
  at: number;
}

/** A face somebody just threw to everyone. */
export interface ThrownFace {
  key: number;
  by: string;
  face: RojReaction;
}
/** More than this many at once and the oldest goes. */
const FACES_MAX = 8;

export type Carried = NonNullable<JointLive['held']>;

export interface Together {
  subscribe: (told: () => void) => () => void;
  hear: (event: Extract<JointEvent, { type: 'joint_live' }>) => void;
  /** Everybody here, by who they are; a new map only when somebody came, left or went to another page. */
  pages: () => ReadonlyMap<string, string>;
  hand: (person: string) => Hand | null;
  /** The lines being drawn on any page. */
  lines: () => readonly FriendLine[];
  /** Where somebody has one of their things in their fingers, or null. */
  carried: (thing: string) => Carried | null;
  /** The faces rising now; one is let go once it has (`landed`). This phone's own are thrown here too. */
  faces: () => readonly ThrownFace[];
  throwFace: (by: string, face: RojReaction) => void;
  landed: (key: number) => void;
  /** These were laid down, so they are no longer under a pen or in somebody's fingers. */
  laid: (has: (id: string) => boolean) => void;
  /** These were put down where they are now kept, whatever was heard of them on the way. */
  put: (things: readonly string[]) => void;
  /** Lets go of who has gone silent. */
  tidy: () => void;
  clear: () => void;
}

export function together(now: () => number = Date.now): Together {
  const told = new Set<() => void>();
  const hands = new Map<string, Hand>();
  let pages: ReadonlyMap<string, string> = new Map();
  let lines: readonly FriendLine[] = [];
  const carried = new Map<string, Carried & { by: string }>();
  let faces: readonly ThrownFace[] = [];
  let count = 0;

  const tell = (): void => {
    if (pages.size !== hands.size || [...hands].some(([person, { page }]) => pages.get(person) !== page)) pages = new Map([...hands].map(([person, { page }]) => [person, page]));
    for (const each of [...told]) each();
  };
  const leaves = (person: string): void => {
    hands.delete(person);
    lines = lines.filter((line) => line.by !== person);
    for (const [thing, { by }] of [...carried]) if (by === person) carried.delete(thing);
  };

  const throwFace = (by: string, face: RojReaction): void => {
    faces = [...faces, { key: (count += 1), by, face }].slice(-FACES_MAX);
    tell();
  };

  return {
    subscribe: (listen) => {
      told.add(listen);
      return () => void told.delete(listen);
    },
    hear: ({ by, page, at, doing, line, held, face, bye }) => {
      if (bye) {
        leaves(by);
        return tell();
      }
      const [was, time] = [hands.get(by), now()];
      const moved = at !== undefined || line !== undefined || held !== undefined;
      hands.set(by, { page, at: at ?? (was?.page === page ? was.at : null), doing, since: moved ? time : (was?.since ?? time), heard: time });
      if (line) {
        const known = lines.find((one) => one.id === line.id);
        if (known) {
          // What was missed in between is only left out here: the whole line comes once it is laid.
          const points = [...known.points.slice(0, line.from * 2), ...line.points];
          lines = lines.map((one) => (one === known ? { ...known, points, before: known.points.length / 2, at: time } : one));
        } else if (line.look) lines = [...lines, { id: line.id, by, page, look: line.look, points: line.points, before: 0, at: time }];
      }
      for (const [thing, one] of [...carried]) if (one.by === by && thing !== held?.id) carried.delete(thing);
      if (held) carried.set(held.id, { ...held, by });
      if (face) return throwFace(by, face);
      tell();
    },
    pages: () => pages,
    hand: (person) => hands.get(person) ?? null,
    lines: () => lines,
    carried: (thing) => carried.get(thing) ?? null,
    faces: () => faces,
    throwFace,
    landed: (key) => {
      faces = faces.filter((face) => face.key !== key);
      tell();
    },
    laid: (has) => {
      const left = lines.filter((line) => !has(line.id));
      if (left.length === lines.length) return;
      lines = left;
      tell();
    },
    put: (things) => {
      if (things.filter((thing) => carried.delete(thing)).length > 0) tell();
    },
    tidy: () => {
      const time = now();
      const silent = [...hands].filter(([, { heard }]) => time - heard > GONE_MS).map(([person]) => person);
      silent.forEach(leaves);
      const kept = lines.filter((line) => time - line.at <= LOST_LINE_MS);
      const lost = kept.length < lines.length;
      lines = lost ? kept : lines;
      if (silent.length > 0 || lost) tell();
    },
    clear: () => {
      [...hands.keys()].forEach(leaves);
      tell();
    },
  };
}

export const usePages = (here: Together): ReadonlyMap<string, string> => useSyncExternalStore(here.subscribe, here.pages, here.pages);
export const useThrown = (here: Together): readonly ThrownFace[] => useSyncExternalStore(here.subscribe, here.faces, here.faces);
export function useHandOf(here: Together, person: string): Hand | null {
  const get = (): Hand | null => here.hand(person);
  return useSyncExternalStore(here.subscribe, get, get);
}
export function useCarried(here: Together, thing: string): Carried | null {
  const get = (): Carried | null => here.carried(thing);
  return useSyncExternalStore(here.subscribe, get, get);
}

/** What this phone says of its own hand: the last of each thing, no more often than the others need it. */
export interface Teller {
  /** Says this as soon as it may; what was still to be said and is not said again goes with it. */
  say: (more: Partial<JointLive>) => void;
  stop: () => void;
}

/**
 * `send` answers whether it went. Nothing but a greeting is sent while nobody else is here (`anyone`), and points of a line
 * are gathered until they go.
 */
export function teller(send: (live: JointLive) => boolean, anyone: () => boolean, first: Pick<JointLive, 'page'>, now: () => number = Date.now): Teller {
  let next: JointLive | null = null;
  let last: Pick<JointLive, 'page' | 'at' | 'doing'> = { page: first.page, doing: 'look' };
  let sentAt = -JOINT_LIVE_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let still: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const go = (): void => {
    timer = null;
    const live = next;
    next = null;
    if (!live || stopped) return;
    // More of a line than one message takes goes with the next.
    const rest = live.line && live.line.points.length > JOINT_LIVE_POINTS ? live.line : null;
    if (rest) live.line = { ...rest, points: rest.points.slice(0, JOINT_LIVE_POINTS) };
    if (live.hello || live.bye || anyone()) send(live);
    sentAt = now();
    if (rest) say({ doing: live.doing, line: { id: rest.id, from: rest.from + JOINT_LIVE_POINTS / 2, points: rest.points.slice(JOINT_LIVE_POINTS) } });
    if (still) clearTimeout(still);
    still = setTimeout(() => say({}), STILL_HERE_MS);
  };
  const say = (more: Partial<JointLive>): void => {
    if (stopped) return;
    // What was in the finger is put down by a word of where the hand is without it, sent or not.
    const from = next && more.at && !more.held ? { ...next, held: undefined } : (next ?? last);
    const line = more.line && next?.line?.id === more.line.id ? { ...next.line, points: [...next.line.points, ...more.line.points] } : (more.line ?? next?.line);
    next = { ...from, ...more, doing: more.doing ?? from.doing, ...(line ? { line } : {}) };
    const { page, at, doing } = next;
    last = { page, doing, ...(at ? { at } : {}) };
    if (more.bye) {
      if (timer) clearTimeout(timer);
      return go();
    }
    timer ??= setTimeout(go, Math.max(0, sentAt + JOINT_LIVE_MS - now()));
  };
  return {
    say,
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (still) clearTimeout(still);
    },
  };
}
