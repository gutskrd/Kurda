import { useEffect, useRef, useState } from 'react';
import { knownGarden, type GardenGlimpse, type MyGarden } from '@kurda/shared';
import { onAccountChange } from '../auth/accountReset';
import { deviceStore } from '../keyboard/deviceStore';

/**
 * How the learner's garden last looked on this phone, drawn while the garden is read, so that a slow answer never shows
 * them an empty field. It is only a picture: what is ready, what it pays and the purse wait for the server.
 */
const LAST_GARDEN_KEY = 'hevalo_garden_last_v1';
onAccountChange(() => void deviceStore.remove(LAST_GARDEN_KEY));

const lookOf = (garden: MyGarden): GardenGlimpse => ({
  level: garden.level,
  theme: garden.theme,
  tiles: garden.tiles,
  stones: garden.asking?.stones ?? 0,
  things: garden.things.flatMap(({ kind, u, v, stage, level }) => (u === null || v === null ? [] : [{ kind, u, v, stage, level, ready: false }])),
});

/** What was stored for this account; anything else, or another account's garden, is none. */
export function parseLastGarden(raw: string | null, userId: string): GardenGlimpse | null {
  try {
    const kept = JSON.parse(raw ?? 'null') as { userId?: unknown; garden?: GardenGlimpse } | null;
    return kept?.userId === userId && kept.garden ? knownGarden(kept.garden) : null;
  } catch {
    return null;
  }
}

/** The garden as it last looked: undefined until the phone has said, null when it never showed one. Keeps `garden` for the next time. */
export function useLastGarden(userId: string | null, garden: MyGarden | null): GardenGlimpse | null | undefined {
  const [last, setLast] = useState<GardenGlimpse | null>();
  const stored = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    void (userId ? deviceStore.get(LAST_GARDEN_KEY) : Promise.resolve(null)).then((raw) => {
      if (live) setLast(userId ? parseLastGarden(raw, userId) : null);
    });
    return () => {
      live = false;
    };
  }, [userId]);
  useEffect(() => {
    if (!userId || !garden) return;
    const next = JSON.stringify({ userId, garden: lookOf(garden) });
    if (next === stored.current) return;
    stored.current = next;
    void deviceStore.set(LAST_GARDEN_KEY, next);
  }, [userId, garden]);
  return last;
}
