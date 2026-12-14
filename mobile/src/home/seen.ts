import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * What this device last showed of Home's day for one account, so the row moves on from there rather than replay the
 * day: the streak's number to roll on from, each quest's filled share to sweep on from, and the day the row folded away.
 */
export interface Seen {
  streak?: number;
  bars?: Record<string, number>;
  /** The learner's date (YYYY-MM-DD) the row last folded away on; it stays folded on later visits that day. */
  folded?: string;
}

const seenKey = (who: string): string => `home.day.${who}`;

/**
 * The record as the last visit left it, read once (`ready` once read; empty where nothing was kept or it could not be
 * read), and `write` to merge a change into it. A write that fails is harmless: the row may roll or fold again.
 */
export function useSeen(who: string, store: DeviceStore = deviceStore): { ready: boolean; seen: Seen; write: (change: Seen) => void } {
  const [state, setState] = useState<{ ready: boolean; seen: Seen }>({ ready: false, seen: {} });
  // What is kept, merged as writes come, so two quick writes do not undo each other; a write before the read is held
  // until the read has come, so it never replaces what was kept with the change alone.
  const kept = useRef<Seen>({});
  const held = useRef(false);
  const read = useRef(false);
  useEffect(() => {
    if (!who) return undefined;
    let live = true;
    void store.get(seenKey(who)).then((raw) => {
      if (!live) return;
      let seen: Seen = {};
      try {
        const parsed = JSON.parse(raw ?? '{}') as unknown;
        if (parsed && typeof parsed === 'object') seen = parsed as Seen;
      } catch {
        // Something else under the key: read as nothing kept.
      }
      kept.current = { ...seen, ...kept.current };
      read.current = true;
      if (held.current) void store.set(seenKey(who), JSON.stringify(kept.current));
      setState({ ready: true, seen });
    });
    return () => {
      live = false;
    };
  }, [who, store]);
  const write = useCallback(
    (change: Seen) => {
      if (!who) return;
      kept.current = { ...kept.current, ...change };
      if (read.current) void store.set(seenKey(who), JSON.stringify(kept.current));
      else held.current = true;
    },
    [who, store],
  );
  return { ...state, write };
}
