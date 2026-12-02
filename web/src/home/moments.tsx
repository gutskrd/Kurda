import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/**
 * Each of Home's tiles has one small moment (the fire's flicker on a new day, a chest's glow when it waits, the arrow
 * when the league place moved), and a visit plays at most one: once every tile has said whether it has news, the
 * first in `ORDER` that does plays and the rest wait for a later visit. Nothing plays under reduced motion.
 */
export type TileKind = 'streak' | 'quests' | 'league';

/** A chest to open comes first, then a move in the league, then the new day's fire. */
const ORDER: readonly TileKind[] = ['quests', 'league', 'streak'];

/** How long a slow tile is waited for before the others' news is played without it. */
const WAIT_MS = 1500;

interface Moments {
  report: (kind: TileKind, news: boolean) => void;
  playing: TileKind | null;
}

const MomentsContext = createContext<Moments>({ report: () => undefined, playing: null });

export function MomentsProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [news, setNews] = useState<Partial<Record<TileKind, boolean>>>({});
  // Undefined until chosen, then the tile whose moment plays, or null for none this visit.
  const [playing, setPlaying] = useState<TileKind | null | undefined>(undefined);
  const report = useCallback((kind: TileKind, has: boolean) => setNews((was) => (was[kind] === has ? was : { ...was, [kind]: has })), []);

  useEffect(() => {
    if (playing !== undefined) return;
    const choose = (): void => setPlaying(prefersReducedMotion() ? null : (ORDER.find((k) => news[k]) ?? null));
    if (ORDER.every((k) => news[k] !== undefined)) {
      choose();
      return;
    }
    const timer = setTimeout(choose, WAIT_MS);
    return () => clearTimeout(timer);
  }, [news, playing]);

  return <MomentsContext.Provider value={{ report, playing: playing ?? null }}>{children}</MomentsContext.Provider>;
}

/** Says whether this tile has news (undefined while it loads) and whether its moment is the one playing. */
export function useMoment(kind: TileKind, news: boolean | undefined): boolean {
  const { report, playing } = useContext(MomentsContext);
  useEffect(() => {
    if (news !== undefined) report(kind, news);
  }, [kind, news, report]);
  return playing === kind;
}

/** What this browser last showed on Home for one account: the day the fire flickered, the chests that glowed, the place. */
export interface Seen {
  day?: string;
  chests?: string[];
  week?: string;
  rank?: number;
}

const seenKey = (who: string): string => `hevalo_home_seen_${who}`;

/** Read from this browser alone; empty where storage is blocked or holds something else. */
export function readSeen(who: string): Seen {
  try {
    const raw = JSON.parse(localStorage.getItem(seenKey(who)) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? (raw as Seen) : {};
  } catch {
    return {};
  }
}

export function writeSeen(who: string, change: Seen): void {
  try {
    localStorage.setItem(seenKey(who), JSON.stringify({ ...readSeen(who), ...change }));
  } catch {
    // Not kept: the moment may play again on the next visit, which is harmless.
  }
}
