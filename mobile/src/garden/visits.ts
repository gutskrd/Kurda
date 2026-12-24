import { useCallback, useEffect, useRef, useState } from 'react';
import { GARDEN_SIDE, isOpen, type GardenLevel, type GardenVisitorKey, visitorsMet } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * What this phone remembers of a learner's garden, so a moment is shown once rather than on every visit: the day it
 * last showed the rain that greeted them back, how many visiting animals it has greeted and the last learning day of the
 * first week whose news it told. Kept on the device per
 * account, never sent; a failing store only means a moment may be shown again.
 */
export interface GardenSeen {
  /** the learner's own day (YYYY-MM-DD) the rain was last shown */
  rain: string | null;
  /** how many of the visiting animals have been greeted, in the order they come */
  met: number | null;
  /** the last learning day whose news was told */
  told: number | null;
}

const NOTHING_SEEN: GardenSeen = { rain: null, met: null, told: null };

export const gardenSeenKey = (userId: string): string => `hevalo_garden_seen_v1_${userId}`;

/** What was stored, read field by field; anything else counts as nothing seen. */
export function parseGardenSeen(raw: string | null | undefined): GardenSeen {
  if (!raw) return NOTHING_SEEN;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof GardenSeen, unknown>> | null;
    if (!v || typeof v !== 'object') return NOTHING_SEEN;
    return {
      rain: typeof v.rain === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.rain) ? v.rain : null,
      met: typeof v.met === 'number' && Number.isInteger(v.met) && v.met >= 0 ? v.met : null,
      told: typeof v.told === 'number' && Number.isInteger(v.told) && v.told >= 0 ? v.told : null,
    };
  } catch {
    return NOTHING_SEEN;
  }
}

/** The learner's own day on this phone, as YYYY-MM-DD. */
export function localDay(at: Date = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/**
 * The next animal this phone has not greeted yet, with how many are greeted once it is; null when there is none. Of two
 * met at once the second is greeted the next time the garden opens, so each has its own welcome. A phone that has never
 * greeted any greets only the newest of those already met, once, rather than a parade of them.
 */
export function arrivingVisitor(beauty: number, greeted: number | null): { kind: GardenVisitorKey; greeted: number } | null {
  const met = visitorsMet(beauty);
  const at = greeted ?? met.length - 1;
  const kind = met[at];
  return kind ? { kind, greeted: at + 1 } : null;
}

/**
 * The square a visiting animal stands on: the free open square nearest the front of the hill, where it is in sight,
 * the one nearest the middle of that row first. Never one something stands on: on a full hill it stands on the grass
 * just outside the land's front corner, which is clear of the hut, the stall and the apple tree.
 */
export function visitorSquare(level: GardenLevel, taken: ReadonlyArray<{ u: number | null; v: number | null }>): [number, number] {
  let best: [number, number] | null = null;
  const rank = (u: number, v: number): [number, number, number] => [-(u + v), Math.abs(u - v), u];
  for (let u = 0; u < GARDEN_SIDE; u++) {
    for (let v = 0; v < GARDEN_SIDE; v++) {
      if (!isOpen(u, v, level) || taken.some((t) => t.u === u && t.v === v)) continue;
      if (!best) {
        best = [u, v];
        continue;
      }
      const [a, b] = [rank(u, v), rank(best[0], best[1])];
      if (a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])))) best = [u, v];
    }
  }
  if (best) return best;
  let front = GARDEN_SIDE - 1;
  while (!isOpen(front, front, level)) front--;
  return [front + 1, front];
}

/**
 * The garden's remembered moments for one account, and the ways to mark them seen. `loaded` is false until the store has
 * answered, so nothing is shown twice while it is read.
 */
export function useGardenSeen(
  userId: string | null,
  store: DeviceStore = deviceStore,
): { seen: GardenSeen; loaded: boolean; markRain: (day: string) => void; markMet: (count: number) => void; markTold: (days: number) => void } {
  const [state, setState] = useState<{ userId: string | null; seen: GardenSeen } | null>(null);
  const latest = useRef<GardenSeen>(NOTHING_SEEN);

  useEffect(() => {
    let live = true;
    latest.current = NOTHING_SEEN;
    if (!userId) {
      setState({ userId, seen: NOTHING_SEEN });
      return;
    }
    void store.get(gardenSeenKey(userId)).then((raw) => {
      if (!live) return;
      latest.current = parseGardenSeen(raw);
      setState({ userId, seen: latest.current });
    });
    return () => {
      live = false;
    };
  }, [userId, store]);

  const save = useCallback(
    (next: GardenSeen) => {
      latest.current = next;
      setState({ userId, seen: next });
      if (userId) void store.set(gardenSeenKey(userId), JSON.stringify(next));
    },
    [userId, store],
  );
  const markRain = useCallback((day: string) => save({ ...latest.current, rain: day }), [save]);
  const markMet = useCallback((count: number) => save({ ...latest.current, met: Math.max(count, latest.current.met ?? 0) }), [save]);
  const markTold = useCallback((days: number) => save({ ...latest.current, told: Math.max(days, latest.current.told ?? 0) }), [save]);

  const loaded = state !== null && state.userId === userId;
  return { seen: loaded ? state.seen : NOTHING_SEEN, loaded, markRain, markMet, markTold };
}
