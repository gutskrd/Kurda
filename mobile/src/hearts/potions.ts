/**
 * The learner's potions as the server counts them (`GET /me/potions`), and buying one for gems. A potion fills a
 * lesson's hearts again; it is found in quest chests or bought with gems, never for Zêr or money.
 */
import { generateRequestId, type ApiClient } from '../api/client';
import type { ApiError } from '../api/types';
import { deviceStore } from '../keyboard/deviceStore';

/** How many potions the learner holds, or null when the server could not say. */
export async function readPotions(client: ApiClient): Promise<number | null> {
  const res = await client.get<{ potions: number }>('/me/potions');
  return res.ok && typeof res.data.potions === 'number' ? res.data.potions : null;
}

/** Buys one potion for gems (`POST /me/potions/buy`): the potions and gems then held, or why it could not. */
export async function buyPotion(client: ApiClient): Promise<{ ok: true; potions: number; gewher: number } | { ok: false; error: ApiError }> {
  const res = await client.post<{ potions: number; gewher: number }>('/me/potions/buy', { requestId: generateRequestId() });
  return res.ok ? { ok: true, potions: res.data.potions, gewher: res.data.gewher } : { ok: false, error: res.error };
}

/** Whether the one-time word on what hearts are ("Three hearts each lesson…") was shown on this phone. */
const HINT_KEY = 'hevalo:hearts:hinted';

export async function heartsHintSeen(): Promise<boolean> {
  return (await deviceStore.get(HINT_KEY)) !== null;
}

export function markHeartsHintSeen(): void {
  void deviceStore.set(HINT_KEY, '1');
}
