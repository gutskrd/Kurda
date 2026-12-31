import { useEffect } from 'react';
import { AppState } from 'react-native';
import { bringBack, heldNow } from '../api/kept';
import { lastSeen } from '../api/lastSeen';
import { useAuth } from '../auth/AuthContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { KEPT_CHATS, KEPT_GROUPS, type DirectConversation, type GroupConversation } from './list';

/**
 * The conversations and the chats last open, taken from what screens hold in memory (api/kept.ts) and kept on this phone, so
 * that Messages opens at once and can be read without a connection. Written as the app goes to the background and
 * given back a moment after it opens; the server's answer replaces it as ever. Gone at sign-out.
 */
const KEY = 'hevalo_chats_last_v1';
/** The newest conversations listed, the chats opened last, and the messages of each. */
const CHATS = 50;
const THREADS = 8;
const MESSAGES = 30;
/** What was written longer ago than this is no longer shown. */
const FOR_MS = 30 * 86_400_000;
/** Home comes first. */
const AFTER_MS = 1000;

interface Kept {
  at: number;
  held: Record<string, unknown>;
}

const store = lastSeen<Kept>(KEY, (kept) => {
  const { at, held } = kept as Partial<Kept>;
  return typeof at === 'number' && Math.abs(Date.now() - at) < FOR_MS && held !== null && typeof held === 'object' ? { at, held } : null;
});

/** What is worth keeping of `held`: a chat only while its person or group is on the list, so none that was blocked or left. */
export function worthKeeping(held: ReadonlyMap<string, unknown>): Record<string, unknown> | null {
  const all = held.get(KEPT_CHATS) as DirectConversation[] | null | undefined;
  if (!all) return null;
  const chats = all.slice(0, CHATS);
  const groups = (held.get(KEPT_GROUPS) as GroupConversation[] | undefined) ?? [];
  const threads = new Map<string, string | null>([
    ...chats.map((c) => [`dm:${c.userId}`, null] as const),
    ...groups.map((g) => [`group:${g.id}:thread`, `group:${g.id}`] as const),
  ]);
  // Whether somebody is in the app is only true now.
  const kept: Record<string, unknown> = { [KEPT_CHATS]: chats.map(({ online: _now, ...chat }) => chat), [KEPT_GROUPS]: groups };
  for (const key of [...held.keys()].filter((k) => threads.has(k)).slice(-THREADS)) {
    kept[key] = (held.get(key) as unknown[]).slice(-MESSAGES);
    const about = threads.get(key);
    if (about && held.has(about)) kept[about] = held.get(about);
  }
  return kept;
}

/** Gives the screens back what this account's phone kept, where they hold nothing newer. */
export async function giveBack(userId: string, from: DeviceStore = deviceStore): Promise<void> {
  const last = store.parse(await from.get(KEY), userId);
  if (last) bringBack(last.held);
}

/**
 * Keeps the signed-in person's chats on the phone, for the app's root. Not for a child, nor for a teen whose parent looks
 * after the account: whether they may chat is asked each time.
 */
export function ChatsOnPhone(): null {
  const { user } = useAuth();
  const userId = user?.id;
  const may = user?.kind !== 'child' && !user?.supervision;
  useEffect(() => {
    if (!userId) return undefined;
    if (!may) {
      void deviceStore.remove(KEY);
      return undefined;
    }
    const back = setTimeout(() => void giveBack(userId), AFTER_MS);
    const leaving = AppState.addEventListener('change', (state) => {
      const held = state === 'background' ? worthKeeping(heldNow()) : null;
      if (held) store.keep(userId, { at: Date.now(), held });
    });
    return () => {
      clearTimeout(back);
      leaving.remove();
    };
  }, [userId, may]);
  return null;
}
