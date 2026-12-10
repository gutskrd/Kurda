/**
 * The learner's potions as the server counts them (`GET /me/potions`). A potion fills a lesson's hearts again; it is
 * only ever found in quest chests, never sold.
 */
import type { ApiClient } from '../api/client';
import { deviceStore } from '../keyboard/deviceStore';

/** How many potions the learner holds, or null when the server could not say. */
export async function readPotions(client: ApiClient): Promise<number | null> {
  const res = await client.get<{ potions: number }>('/me/potions');
  return res.ok && typeof res.data.potions === 'number' ? res.data.potions : null;
}

/** Whether the one-time word by the hearts ("Three hearts each lesson…") was shown on this phone. */
const HINT_KEY = 'hevalo:hearts:hinted';

export async function heartsHintSeen(): Promise<boolean> {
  return (await deviceStore.get(HINT_KEY)) !== null;
}

export function markHeartsHintSeen(): void {
  void deviceStore.set(HINT_KEY, '1');
}
