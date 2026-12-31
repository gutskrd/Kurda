import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import type { ApiClient } from '../api/client';
import { notReached } from '../api/errors';
import type { ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { sendWaitingComments } from '../comments/waiting';
import { groupHistory, sendToGroup } from '../groups/api';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useBackOnline } from '../net/backOnline';
import { useRealtimeReconnect } from '../realtime/RealtimeProvider';
import { deliver, same, withoutFirst, type Outgoing, type Said, type Told } from './sending';
import { keepSent } from './voice/files';
import { VOICE_SENT } from './voice/send';
import { useNewest } from '../theme/useNewest';

/**
 * Messages sent and not yet answered by the server, by conversation (`dmDraft` and `groupDraft` name them, chat/drafts.ts).
 * A message stands in its thread as on its way the moment it is sent and gives way to the server's copy when that
 * arrives. One the server was not reached for stays, also when the chat is left or the app closes, and goes out by itself
 * once Hevalo can be reached (`OutboxHost`). One it refused is removed, so nothing unaccepted looks sent, and the screen
 * restores the words to the field with the reason.
 *
 * Kept apart from a thread's own messages because those are replaced wholesale when the thread catches up after a
 * dropped connection (`mergeLatest`). Only for the account that wrote them, on this phone, and gone at sign-out.
 */

export const OUTBOX_KEY = 'hevalo_chat_outbox_v1';
const KEEP_MS = 30 * 86_400_000;
/** What was written longer ago than this has lost its moment: it waits for the writer's own Try again. */
export const BY_ITSELF_MS = 86_400_000;
/** Most messages are answered sooner, and are then never written to storage. */
const WRITE_AFTER_MS = 1000;
/** How far this phone's clock may be ahead of the server's, where only its own time of a message is known. */
const CLOCK_MS = 120_000;

interface Box {
  who: string;
  places: Record<string, Outgoing[]>;
}

const NONE: Outgoing[] = [];
let store: DeviceStore = deviceStore;
let box: Box | null = null;
let read: { who: string; done: Promise<void> } | null = null;
let writing: ReturnType<typeof setTimeout> | null = null;
let written = false;
let count = 0;
/** The server's id of a message sent from here, and the key it was drawn under on its way. */
const keys = new Map<string, string>();
const watchers = new Set<() => void>();

const watch = (watcher: () => void): (() => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
const listOf = (who: string, place: string): Outgoing[] => (box?.who === who ? (box.places[place] ?? NONE) : NONE);

function writeSoon(): void {
  if (writing !== null) clearTimeout(writing);
  writing = setTimeout(() => {
    writing = null;
    const waiting = box && Object.keys(box.places).length > 0 ? box : null;
    if (!waiting && !written) return;
    written = waiting !== null;
    void (waiting ? store.set(OUTBOX_KEY, JSON.stringify(waiting)) : store.remove(OUTBOX_KEY)).catch(() => undefined);
  }, WRITE_AFTER_MS);
}

/** Changes one conversation's list; nothing once another account is here. */
function change(who: string, place: string, next: (list: Outgoing[]) => Outgoing[]): void {
  if (box?.who !== who) return;
  const list = next(listOf(who, place));
  const places = { ...box.places };
  if (list.length > 0) places[place] = list;
  else delete places[place];
  box = { who, places };
  writeSoon();
  for (const watcher of [...watchers]) watcher();
}

/** Whether a recording that waited while the app was closed is still on this phone. */
async function stillHere({ voice }: Outgoing): Promise<boolean> {
  if (!voice) return true;
  if (Platform.OS === 'web') return false;
  return (await FileSystem.getInfoAsync(voice.uri).catch(() => ({ exists: false }))).exists;
}

/** Reads what waited for `who` when the app was last open, once. */
function load(who: string): Promise<void> {
  if (read?.who === who) return read.done;
  if (box?.who !== who) box = { who, places: {} };
  const done = store
    .get(OUTBOX_KEY)
    .catch(() => null)
    .then(async (raw) => {
      if (!raw) return;
      written = true;
      let found: Box | null = null;
      try {
        const parsed = JSON.parse(raw) as Box;
        if (parsed?.who === who && parsed.places && typeof parsed.places === 'object') found = parsed;
      } catch {
        // An unreadable store counts as empty.
      }
      for (const [place, list] of Object.entries(found?.places ?? {})) {
        const kept: Outgoing[] = [];
        // Whatever was on its way when the app closed counts as not sent; whether it arrived is looked up before it goes again.
        for (const m of Array.isArray(list) ? list : []) if (Date.now() - Date.parse(m.createdAt) < KEEP_MS && (await stillHere(m))) kept.push({ ...m, failed: true });
        change(who, place, (now) => [...kept.filter((m) => !now.some((n) => n.id === m.id)), ...now]);
      }
      writeSoon();
    });
  read = { who, done };
  return done;
}

const mark = (who: string, place: string, id: string, now: Pick<Outgoing, 'failed' | 'refused'>): void =>
  change(who, place, (list) => list.map((m) => (m.id === id ? { ...m, ...now } : m)));

/** `id` is on its way once more; what it says, or null if it is gone or on its way already. */
function again(who: string, place: string, id: string): Said | null {
  const message = listOf(who, place).find((m) => m.id === id && m.failed);
  if (!message) return null;
  mark(who, place, id, { failed: false, refused: false });
  return message;
}

function settled(who: string, place: string, id: string, as?: string): void {
  if (as) keys.set(as, id);
  change(who, place, (list) => list.filter((m) => m.id !== id));
}

/** Whether a message that did not go will go out by itself. */
export const goesByItself = ({ refused, createdAt }: { refused?: boolean; createdAt: string }, now: number = Date.now()): boolean => !refused && now - Date.parse(createdAt) < BY_ITSELF_MS;

/** One conversation's messages on their way, for its screen; `newest` is when the newest message it has from the server was sent. */
export function useOutgoing(
  who: string,
  place: string,
  newest: string | undefined,
): {
  outgoing: Outgoing[];
  /** This is on its way: shown at once, and named by what this returns. */
  begin: (said: Said) => string;
  /** The server answered for it, either way, so it is no longer pending; `as` is its id in the server's copy. */
  settle: (id: string, as?: string) => void;
  /** The server's copy of the same, `as`, arrived another way (a room's echo) before the send was answered. */
  echoed: (said: Told, as: string) => void;
  /** The key a message's row is drawn under: one sent from here keeps the key it had on its way, so it is not redrawn. */
  keyOf: (id: string) => string;
  /** The server was not reached for `id`: it stays, marked as not sent. */
  hold: (id: string) => void;
  /** Try again: `id` is on its way once more; what it says, or null if it is gone. */
  resend: (id: string) => Said | null;
  /** Cancel: `id` leaves the thread; what it said, its words for the field, or null if it is gone. */
  discard: (id: string) => Said | null;
} {
  const outgoing = useSyncExternalStore(watch, () => listOf(who, place));
  const after = useRef(newest);
  after.current = newest;
  useEffect(() => void load(who), [who]);
  const begin = useCallback(
    (said: Said): string => {
      if (box?.who !== who) void load(who);
      count += 1;
      const createdAt = new Date().toISOString();
      const id = `sending-${Date.now().toString(36)}-${count}`;
      change(who, place, (list) => [...list, { ...said, id, createdAt, ...(after.current ? { after: after.current } : null) }]);
      return id;
    },
    [who, place],
  );
  const settle = useCallback((id: string, as?: string): void => settled(who, place, id, as), [who, place]);
  const echoed = useCallback(
    (said: Told, as: string): void => {
      const first = listOf(who, place).find((m) => same(m, said));
      if (!first) return;
      keys.set(as, first.id);
      change(who, place, (list) => withoutFirst(list, said));
    },
    [who, place],
  );
  const keyOf = useCallback((id: string): string => keys.get(id) ?? id, []);
  const hold = useCallback((id: string): void => mark(who, place, id, { failed: true }), [who, place]);
  const resend = useCallback((id: string): Said | null => again(who, place, id), [who, place]);
  const discard = useCallback(
    (id: string): Said | null => {
      const message = listOf(who, place).find((m) => m.id === id);
      if (!message) return null;
      settled(who, place, id);
      return message;
    },
    [who, place],
  );
  return { outgoing, begin, settle, echoed, keyOf, hold, resend, discard };
}

/** A message as either kind of thread has it. */
type Copy = Told & { id: string; senderId: string; createdAt: string };

const DM = 'dm:';
const idOf = (place: string): string => place.slice(place.indexOf(':') + 1);

async function latest(client: ApiClient, place: string): Promise<ApiResult<Copy[]>> {
  const res = await (place.startsWith(DM) ? client.get<{ messages: Copy[] }>(`/chat/${idOf(place)}/messages`) : groupHistory(client, idOf(place)));
  return res.ok ? { ok: true, data: res.data.messages as Copy[] } : res;
}

/** Told what went out by itself: the server's copy, or null where the thread has to be read again to have it. */
type Heard = (copy: Copy | null) => void;
const hearing = new Map<string, Set<Heard>>();
const tell = (place: string, copy: Copy | null): void => {
  for (const heard of [...(hearing.get(place) ?? [])]) heard(copy);
};

/** For an open thread: `heard` for each of its messages that went out by itself. */
export function useSentByItself(place: string, heard: Heard): void {
  const handler = useRef(heard);
  useNewest(handler, heard);
  useEffect(() => {
    const own: Heard = (copy) => handler.current(copy);
    const here = hearing.get(place) ?? new Set<Heard>();
    hearing.set(place, here.add(own));
    return () => {
      here.delete(own);
      if (here.size === 0) hearing.delete(place);
    };
  }, [place]);
}

/** Sends what waits in one conversation, in the order it was written; false once the server is not reached, so the rest waits. */
async function sendPlace(client: ApiClient, who: string, place: string): Promise<boolean> {
  const due = (): Outgoing[] => listOf(who, place).filter((m) => m.failed && goesByItself(m));
  if (due().length === 0) return true;
  // An earlier try may have arrived and only its answer been lost, so what the thread has already is not said twice.
  const there = await latest(client, place);
  if (!there.ok && (notReached(there.error) || there.error.kind === 'rate_limited')) return false;
  for (const message of due()) {
    const since = message.after ? Date.parse(message.after) : Date.parse(message.createdAt) - CLOCK_MS;
    const copy = there.ok ? there.data.find((m) => m.senderId === who && !keys.has(m.id) && same(message, m) && Date.parse(m.createdAt) > since) : undefined;
    if (copy) {
      settled(who, place, message.id, copy.id);
      tell(place, copy);
      continue;
    }
    const said = again(who, place, message.id);
    if (!said) continue;
    const res = await deliver(client, said, (saying): Promise<ApiResult<Copy>> =>
      place.startsWith(DM) ? client.post<Copy>(`/chat/${idOf(place)}/messages`, saying) : (sendToGroup(client, idOf(place), saying) as Promise<ApiResult<Copy>>),
    );
    if (res.ok || res.error.code === VOICE_SENT) {
      settled(who, place, message.id, res.ok ? res.data.id : undefined);
      tell(place, res.ok ? res.data : null);
      if (res.ok && said.voice) void keepSent(said.voice.uri, res.data.id);
    } else if (notReached(res.error) || res.error.kind === 'rate_limited') {
      mark(who, place, message.id, { failed: true });
      return false;
    } else {
      // Nobody asked just now, so the reason is said when the writer asks for it with Try again.
      mark(who, place, message.id, { failed: true, refused: true });
    }
  }
  return true;
}

let going: Promise<void> | null = null;
/** Sends everything that waits, one conversation after another; once at a time. */
export function sendWaiting(client: ApiClient, who: string): Promise<void> {
  going ??= (async () => {
    await load(who);
    for (const place of box?.who === who ? Object.keys(box.places) : []) if (!(await sendPlace(client, who, place))) return;
  })().finally(() => {
    going = null;
  });
  return going;
}

/** Sends what waits, comments too, as the app opens, and each time the connection or Hevalo is back. Mounted once, inside the realtime connection. */
export function OutboxHost(): null {
  const { client, user } = useAuth();
  const who = user?.id ?? null;
  const send = useCallback(() => {
    if (who) void sendWaiting(client, who).then(() => sendWaitingComments(client, who));
  }, [client, who]);
  useEffect(send, [send]);
  useBackOnline(send);
  useRealtimeReconnect(send);
  return null;
}

/** Forgets every waiting message, in memory and on the phone, at sign-out. */
export function forgetOutbox(): Promise<void> {
  clear();
  return store.remove(OUTBOX_KEY).catch(() => undefined);
}

function clear(): void {
  box = null;
  read = null;
  written = false;
  keys.clear();
  if (writing !== null) clearTimeout(writing);
  writing = null;
  for (const watcher of [...watchers]) watcher();
}

/** Forgets what is in memory, for tests, with the phone's storage to use in its place. */
export function resetOutbox(next: DeviceStore = deviceStore): void {
  store = next;
  clear();
}
