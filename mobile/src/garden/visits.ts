import { useCallback, useEffect, useRef, useState } from 'react';
import { visitorSpots, visitorsOn, type GardenGlimpse, type GardenVisitorKey, type VisitedGarden } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import type { SceneVisitor } from './GardenScene';

/**
 * What this phone remembers of a learner's garden, so a moment is shown once rather than on every visit: the day it
 * last showed the rain that greeted them back, how many visiting animals it has greeted and the last learning day of the
 * first week whose news it told. Kept on the device per
 * account, never sent; a failing store only means a moment may be shown again.
 */
export interface GardenSeen {
  /** the learner's own day (YYYY-MM-DD) the rain was last shown */
  rain: string | null;
  /** how many of the garden's animals have been greeted, in the order they came */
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
 * that came at once the second is greeted the next time the garden opens, so each has its own welcome. A phone that has
 * never greeted any greets only the newest of those that came, once, rather than a parade of them.
 */
export function arrivingVisitor(came: readonly GardenVisitorKey[], greeted: number | null): { kind: GardenVisitorKey; greeted: number } | null {
  const at = greeted ?? came.length - 1;
  const kind = came[at];
  return kind ? { kind, greeted: at + 1 } : null;
}

/** The animals on a garden's hill on a day, each on its square, those with something to do there `first`. */
export const animalsOn = (garden: Pick<GardenGlimpse, 'level' | 'stones' | 'visitors'> & { things: VisitedGarden['things'] }, day: string, first: readonly GardenVisitorKey[] = []): SceneVisitor[] =>
  visitorSpots(visitorsOn(garden.visitors ?? [], day, first), garden);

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
