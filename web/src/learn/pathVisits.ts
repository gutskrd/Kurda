/**
 * What the course path remembers from one visit to the next, and the return it plays from that: the path as last drawn,
 * so coming back from a lesson can show what changed (`PATH_RETURN`), the finished stops already stamped in wax, and the
 * units that have already risen.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PATH_RETURN,
  PATH_STAMP_REPRESS,
  PATH_WAX_FIRE,
  PATH_WAX_GOLD,
  TOPIC_STARS,
  pathChanges,
  pathSnapshot,
  type LessonPath as Path,
  type PathChanges,
  type PathSnapshot,
  type SkillStop,
} from '@kurda/shared';
import type { Stop } from './pathStops';
import type { SkillNode } from './types';

/*
 * The path as last drawn in this tab, per course, so a return from a lesson can play what changed (shared
 * `pathChanges`). Without a snapshot the path is simply drawn.
 */
const snapshotKey = (courseId: string): string => `hevalo:path:${courseId}`;

export function readSnapshot(courseId: string): PathSnapshot | null {
  try {
    const raw = sessionStorage.getItem(snapshotKey(courseId));
    const value: unknown = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' ? (value as PathSnapshot) : null;
  } catch {
    return null;
  }
}

export function writeSnapshot(courseId: string, snapshot: PathSnapshot): void {
  try {
    sessionStorage.setItem(snapshotKey(courseId), JSON.stringify(snapshot));
  } catch {
    // Storage blocked: the next visit draws the path without the moment.
  }
}

/*
 * The finished stops already stamped on this device, per course, kept across visits so each is stamped once, the first
 * time the learner is back on the road after finishing it. The first visit counts everything finished so far as stamped.
 */
const stampsKey = (courseId: string): string => `hevalo:stamped:${courseId}`;

export function readStamps(courseId: string): Set<string> | null {
  try {
    const raw = localStorage.getItem(stampsKey(courseId));
    const value: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(value) ? new Set(value.filter((k): k is string => typeof k === 'string')) : null;
  } catch {
    return null;
  }
}

export function writeStamps(courseId: string, keys: ReadonlySet<string>): void {
  try {
    localStorage.setItem(stampsKey(courseId), JSON.stringify([...keys]));
  } catch {
    // Storage blocked: a stop may be stamped again on a later visit, which does no harm.
  }
}

/** Every finished topic on the road, by key. */
export function finishedKeys(path: Path<SkillNode>): string[] {
  return path.units.flatMap((u) => u.stops.filter((p) => p.stop.kind === 'skill' && p.stop.state === 'done').map((p) => p.stop.key));
}

export interface PathReturn {
  changes: PathChanges;
  prev: PathSnapshot;
  /** The stop that was current, where the page opens before it moves on. */
  from: string | null;
}

/**
 * The moments of a return (`PATH_RETURN`, counted from the draw as on the phone): the bar fills, a finished stop is
 * sealed in wax or a sealed one pressed again with its new star, a full bar starts its next round, an opened stop loses
 * its lock, and the bubble moves on.
 */
export const STEP = { fill: 1, finish: 2, next: 3, open: 4, bubble: 5 } as const;

/** A return being played: what changed, and the moment (`STEP`) it has reached. */
export interface ReturnMoment {
  ret: PathReturn;
  step: number;
}

/** Where the return has got to (`STEP`), from 0 (drawn as it was) to `STEP.bubble`; null once over or with nothing to show. */
function useReturnStep(ret: PathReturn | null): number | null {
  const [at, setAt] = useState<{ ret: PathReturn | null; step: number | null }>({ ret: null, step: null });
  useEffect(() => {
    if (!ret) return;
    const { settleMs, finishAtMs, nextAtMs, openAtMs, bubbleAtMs, bubbleMs, popMs } = PATH_RETURN;
    const marks = [settleMs, finishAtMs, nextAtMs, openAtMs, bubbleAtMs];
    // In order, each a moment after the last.
    const timers = marks.map((ms, i) => window.setTimeout(() => setAt({ ret, step: i + 1 }), ms));
    // Over once the bubble has moved on and a stop pressed again has been gilded by fire, if its third apple made it so.
    const pressed = finishAtMs + PATH_STAMP_REPRESS.ms + PATH_WAX_GOLD.afterMs + PATH_WAX_FIRE.ms;
    timers.push(window.setTimeout(() => setAt({ ret, step: null }), Math.max(bubbleAtMs + Math.max(bubbleMs, popMs, 400), pressed + 40)));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [ret]);
  if (!ret) return null;
  // Until its first moment it is drawn as it was, from the very first frame.
  return at.ret === ret ? at.step : 0;
}

/**
 * The return from a lesson, if there is one to play: what changed since the path was last drawn here, read once on the
 * first draw, and the moment it has reached. The path as drawn now is kept for next time.
 */
export function usePathReturn(path: Path<SkillNode> | null, courseId: string, reduceMotion: boolean): { ret: PathReturn | null; step: number | null } {
  const returned = useRef<{ ret: PathReturn | null } | null>(null);
  if (path && !returned.current) {
    const prev = readSnapshot(courseId);
    const changes = reduceMotion ? null : pathChanges(prev, path);
    const from = prev ? (Object.keys(prev).find((key) => prev[key]!.state === 'current') ?? null) : null;
    returned.current = { ret: changes && prev ? { changes, prev, from } : null };
  }
  const ret = returned.current?.ret ?? null;
  const step = useReturnStep(ret);
  useEffect(() => {
    if (path) writeSnapshot(courseId, pathSnapshot(path));
  }, [path, courseId]);
  return { ret, step };
}

/** A stop as drawn now: during a return, a finished or opened one looks as it was until its moment. */
export function drawnAs(stop: Stop, moment: ReturnMoment | null): Stop {
  if (!moment || stop.kind !== 'skill') return stop;
  const { ret, step } = moment;
  const before = ret.prev[stop.key];
  if (!before) return stop;
  if (step < STEP.finish && ret.changes.finished.includes(stop.key)) return { ...stop, state: before.state, finish: null };
  if (step < STEP.open && ret.changes.opened.includes(stop.key)) return { ...stop, state: 'locked', finish: null };
  return stop;
}

/** A topic's bar at this moment of a return, or as it is otherwise. */
export function barNow(stop: SkillStop<SkillNode>, moment: ReturnMoment | null): { filled: number; whole: boolean; from?: number } {
  const of = stop.lessonsTotal;
  const now = { filled: stop.pieces, whole: false };
  const change = moment?.ret.changes.ring.find((r) => r.key === stop.key);
  if (!moment || !change) return now;
  const { step } = moment;
  const before = change.from.rounds < TOPIC_STARS ? change.from.pieces : of;
  if (step < STEP.fill) return { filled: before, whole: false };
  // A round made whole: the bar full and gold as the stop is stamped, then its next round.
  if (change.to.rounds > change.from.rounds && step < STEP.next) return { filled: of, whole: step >= STEP.finish, from: before };
  return { ...now, from: before };
}

/**
 * A sealed topic's seal at this moment: the apples pressed in it and whether fire is gilding it. A round made whole
 * on the return is pressed in by the stamp as the stop finishes, `from` the apples it had before; a stop sealed in its
 * moment on this visit (`fresh`) is gilded once it has all three.
 */
export function waxNow(
  stop: SkillStop<SkillNode>,
  moment: ReturnMoment | null,
  fresh: ReadonlySet<string>,
  reduceMotion: boolean,
): { apples: number; from: number | null; warming: boolean } {
  const change = moment?.ret.changes.ring.find((r) => r.key === stop.key);
  const three = (n: number): number => Math.min(TOPIC_STARS, n);
  if (moment && change && change.to.rounds > change.from.rounds && change.from.rounds >= 1) {
    const [from, to] = [three(change.from.rounds), three(stop.rounds)];
    if (moment.step < STEP.finish) return { apples: from, from: null, warming: false };
    // The third apple, pressed in now, turns it gold.
    return { apples: to, from, warming: to === TOPIC_STARS && from !== TOPIC_STARS && !reduceMotion };
  }
  return { apples: three(stop.rounds), from: null, warming: fresh.has(stop.key) && stop.rounds >= TOPIC_STARS && !reduceMotion };
}

/**
 * The stops stamped on this device, read once the road is drawn (on a first visit, every finished stop so far), and
 * those sealed in their moment on this visit, whose wax fire gilds once it has three apples.
 */
export function usePathStamps(
  path: Path<SkillNode> | null,
  courseId: string,
  reduceMotion: boolean,
): { stamped: ReadonlySet<string> | null; fresh: ReadonlySet<string>; stampDone: (key: string) => void } {
  const [stamped, setStamped] = useState<ReadonlySet<string> | null>(null);
  if (path && stamped === null) setStamped(readStamps(courseId) ?? new Set(finishedKeys(path)));
  useEffect(() => {
    if (!path || !stamped) return;
    // Under reduced motion there is no moment to wait for: what is finished is stamped as it is drawn.
    const next = reduceMotion ? new Set([...stamped, ...finishedKeys(path)]) : stamped;
    if (next.size !== stamped.size) setStamped(next);
    writeStamps(courseId, next);
  }, [path, stamped, reduceMotion, courseId]);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const stampDone = useCallback((key: string) => {
    setStamped((had) => (had && !had.has(key) ? new Set([...had, key]) : had));
    setFresh((had) => new Set([...had, key]));
  }, []);
  return { stamped, fresh, stampDone };
}

/** Units whose stops have already risen in this tab, by course; each rises once. */
const RISEN = new Set<string>();

/**
 * The units that have risen, each the first time it can be seen (unseen units wait under the ground), and those that
 * rose on an earlier visit, which are simply there.
 */
export function useRisenUnits(
  seen: ReadonlySet<string> | null,
  reduceMotion: boolean,
  courseId: string,
): { risen: ReadonlySet<string>; risenBefore: ReadonlySet<string> } {
  const [risen, setRisen] = useState<ReadonlySet<string>>(() => new Set(RISEN));
  const [risenBefore] = useState<ReadonlySet<string>>(() => new Set(RISEN));
  useEffect(() => {
    if (!seen || reduceMotion) return;
    let more = false;
    for (const id of seen) {
      const mark = `${courseId}:${id}`;
      if (!RISEN.has(mark)) {
        RISEN.add(mark);
        more = true;
      }
    }
    if (more) setRisen(new Set(RISEN));
  }, [seen, reduceMotion, courseId]);
  return { risen, risenBefore };
}
