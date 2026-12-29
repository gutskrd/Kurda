import { useCallback, useEffect, useState } from 'react';
import { deviceStore } from '../../keyboard/deviceStore';

/** Which voice messages were listened to on this phone; a dot marks the others. Only the phone knows, so nobody is told that they were. */
const KEY = 'hevalo:chat:heard';
/** Past this many the oldest are forgotten, long after they stopped being new. */
const MOST = 400;

interface Heard {
  /** Voices from before this phone began to count are not marked as new. */
  since: string;
  ids: string[];
}

let heard: Heard | null = null;
let reading: Promise<Heard> | null = null;

function read(): Promise<Heard> {
  reading ??= deviceStore.get(KEY).then((raw) => {
    try {
      const kept = raw ? (JSON.parse(raw) as Heard) : null;
      if (kept && typeof kept.since === 'string' && Array.isArray(kept.ids)) return (heard = kept);
    } catch {
      // Begins anew below.
    }
    heard = { since: new Date().toISOString(), ids: [] };
    void deviceStore.set(KEY, JSON.stringify(heard));
    return heard;
  });
  return reading;
}

export function useHeard(): { isNew: (id: string, createdAt: string) => boolean; mark: (id: string) => void } {
  const [known, setKnown] = useState(heard);
  useEffect(() => {
    let live = true;
    void read().then((now) => live && setKnown(now));
    return () => {
      live = false;
    };
  }, []);
  const isNew = useCallback((id: string, createdAt: string): boolean => known !== null && createdAt > known.since && !known.ids.includes(id), [known]);
  const mark = useCallback((id: string): void => {
    if (!heard || heard.ids.includes(id)) return;
    heard = { ...heard, ids: [...heard.ids, id].slice(-MOST) };
    setKnown(heard);
    void deviceStore.set(KEY, JSON.stringify(heard));
  }, []);
  return { isNew, mark };
}

/** For tests: nothing is known yet. */
export function resetHeard(): void {
  heard = null;
  reading = null;
}
