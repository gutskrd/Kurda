import { useEffect, useRef, useState } from 'react';
import { onAccountChange } from '../auth/accountReset';
import { APP_VERSION } from '../feedback/appInfo';
import { deviceStore } from '../keyboard/deviceStore';

/**
 * What a page last showed its person, kept on this phone, so that on a slow connection or none the page opens on that
 * rather than on grey shapes or an empty field. It is a picture of the last time: the server's answer always replaces it.
 * Read back only for the same account and by the same version of the app, and gone once another account signs in.
 */
export interface LastSeen<T> {
  /** What was kept for this account, or null when there is nothing this app can show. */
  parse(raw: string | null, userId: string): T | null;
  /** Keeps `seen` for this account's next time. */
  keep(userId: string, seen: T): void;
  /** Undefined until the phone has said, null when nothing was kept. Keeps `now` for the next time. */
  useLast(userId: string | null, now: T | null): T | null | undefined;
}

export function lastSeen<T>(key: string, read: (kept: unknown) => T | null): LastSeen<T> {
  onAccountChange(() => void deviceStore.remove(key));

  const parse = (raw: string | null, userId: string): T | null => {
    try {
      const kept = JSON.parse(raw ?? 'null') as { userId?: unknown; app?: unknown; seen?: unknown } | null;
      return kept?.userId === userId && kept.app === APP_VERSION && kept.seen ? read(kept.seen) : null;
    } catch {
      return null;
    }
  };

  const written = (userId: string, seen: T): string => JSON.stringify({ userId, app: APP_VERSION, seen });
  const keep = (userId: string, seen: T): void => void deviceStore.set(key, written(userId, seen));

  function useLast(userId: string | null, now: T | null): T | null | undefined {
    const [last, setLast] = useState<T | null>();
    const stored = useRef<string | null>(null);
    useEffect(() => {
      let live = true;
      void (userId ? deviceStore.get(key) : Promise.resolve(null)).then((raw) => {
        if (live) setLast(userId ? parse(raw, userId) : null);
      });
      return () => {
        live = false;
      };
    }, [userId]);
    useEffect(() => {
      if (!userId || !now) return;
      const next = written(userId, now);
      if (next === stored.current) return;
      stored.current = next;
      void deviceStore.set(key, next);
    }, [userId, now]);
    return last;
  }

  return { parse, keep, useLast };
}
