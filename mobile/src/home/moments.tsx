import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { timing } from '../theme/animate';

/**
 * Each of Home's tiles has one small moment (the fire's flicker on a new day, a chest's glow when it waits, the arrow
 * when the league place moved), and a visit to Home plays at most one, as on the website: once every tile has said
 * whether its newly read data has news, the first in `ORDER` that does plays and the rest wait for a later visit.
 * Nothing plays under Reduce Motion. What was shown is kept on this device per account (`Seen`).
 */
export type TileKind = 'streak' | 'quests' | 'league';

/** A chest to open comes first, then a move in the league, then the new day's fire. */
const ORDER: readonly TileKind[] = ['quests', 'league', 'streak'];

/** How long a slow tile is waited for before the others' news is played without it. */
const WAIT_MS = 1500;

/** A moment starts a little after the tiles appear, so it is seen rather than missed. */
const MOMENT_DELAY_MS = 400;

/** What this device last showed on Home for one account: the day the fire flickered, the chests that glowed, the place. */
export interface Seen {
  day?: string;
  chests?: string[];
  week?: string;
  rank?: number;
}

interface Moments {
  /** Whether what was shown before has been read from the device yet. */
  ready: boolean;
  /** Counts the times Home has come into view: each is a visit, whose news is worked out afresh. */
  visit: number;
  /** What was shown before, as kept so far, so data read later is compared with the latest. */
  read: () => Seen;
  remember: (change: Seen) => void;
  report: (kind: TileKind, news: boolean) => void;
  playing: TileKind | null;
}

const MomentsContext = createContext<Moments>({ ready: false, visit: 0, read: () => ({}), remember: () => undefined, report: () => undefined, playing: null });

export function MomentsProvider({ children, store = deviceStore }: { children: React.ReactNode; store?: DeviceStore }): React.JSX.Element {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const key = user ? `home.seen.${user.id}` : null;
  const kept = useRef<Seen>({});
  const [ready, setReady] = useState(false);
  const [visit, setVisit] = useState(0);
  const [news, setNews] = useState<Partial<Record<TileKind, boolean>>>({});
  // Undefined until chosen, then the tile whose moment plays, or null for none this visit.
  const [playing, setPlaying] = useState<TileKind | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setReady(false);
    void (key ? store.get(key) : Promise.resolve(null)).then((raw) => {
      if (!live) return;
      try {
        const parsed = JSON.parse(raw ?? '{}') as unknown;
        kept.current = parsed && typeof parsed === 'object' ? (parsed as Seen) : {};
      } catch {
        kept.current = {};
      }
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [key, store]);

  // Each time Home comes into view is a visit: the tiles read their data again, and say again what is new.
  useFocusEffect(
    useCallback(() => {
      setVisit((v) => v + 1);
      setNews({});
      setPlaying(undefined);
    }, []),
  );

  const report = useCallback((kind: TileKind, has: boolean) => setNews((was) => (was[kind] === has ? was : { ...was, [kind]: has })), []);
  useEffect(() => {
    if (playing !== undefined) return;
    const choose = (): void => setPlaying(reduce ? null : (ORDER.find((k) => news[k]) ?? null));
    if (ORDER.every((k) => news[k] !== undefined)) {
      choose();
      return;
    }
    const timer = setTimeout(choose, WAIT_MS);
    return () => clearTimeout(timer);
  }, [news, playing, reduce]);

  const remember = useCallback(
    (change: Seen) => {
      kept.current = { ...kept.current, ...change };
      if (key) void store.set(key, JSON.stringify(kept.current));
    },
    [key, store],
  );
  const read = useCallback(() => kept.current, []);
  const value = useMemo(() => ({ ready, visit, read, remember, report, playing: playing ?? null }), [ready, visit, read, remember, report, playing]);
  return <MomentsContext.Provider value={value}>{children}</MomentsContext.Provider>;
}

/**
 * A tile's part in the visit's moment. `news` is worked out from the tile's data against what was seen (undefined until
 * both are there), as a new object for each answer and each visit, so each visit hears it again.
 */
export function useMoment(kind: TileKind, news: { has: boolean } | undefined): boolean {
  const { report, playing } = useContext(MomentsContext);
  useEffect(() => {
    if (news) report(kind, news.has);
  }, [kind, news, report]);
  return playing === kind;
}

/** What was shown before, and the way to keep what is shown now: the same object until one of them changes, as on a new visit. */
export function useSeen(): Pick<Moments, 'ready' | 'visit' | 'read' | 'remember'> {
  const { ready, visit, read, remember } = useContext(MomentsContext);
  return useMemo(() => ({ ready, visit, read, remember }), [ready, visit, read, remember]);
}

/**
 * A moment's progress, 0 to 1, run once each time `play` turns on, and resting at 1 (its end, which is how the tile
 * looks anyway) the rest of the time.
 */
export function usePlayOnce(play: boolean, ms: number): Animated.Value {
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!play) return;
    value.setValue(0);
    const run = timing(value, 1, ms, { delay: MOMENT_DELAY_MS, easing: Easing.linear });
    run.start();
    return () => {
      run.stop();
      value.setValue(1);
    };
  }, [play, ms, value]);
  return value;
}
