import { useMemo } from 'react';
import { knownGarden, type GardenGlimpse, type MyGarden } from '@kurda/shared';
import { lastSeen } from '../api/lastSeen';

/**
 * How the learner's garden last looked on this phone, drawn while the garden is read, so that a slow answer never shows
 * them an empty field. It is only a picture: what is ready, what it pays and the purse wait for the server.
 */
const lookOf = (garden: MyGarden): GardenGlimpse => ({
  level: garden.level,
  theme: garden.theme,
  tiles: garden.tiles,
  stones: garden.asking?.stones ?? 0,
  things: garden.things.flatMap(({ kind, u, v, stage, level }) => (u === null || v === null ? [] : [{ kind, u, v, stage, level, ready: false }])),
});

export const lastGarden = lastSeen('hevalo_garden_last_v1', (kept) => knownGarden(kept as GardenGlimpse));

/** The garden as it last looked: undefined until the phone has said, null when it never showed one. Keeps `garden` for the next time. */
export function useLastGarden(userId: string | null, garden: MyGarden | null): GardenGlimpse | null | undefined {
  return lastGarden.useLast(userId, useMemo(() => (garden ? lookOf(garden) : null), [garden]));
}
