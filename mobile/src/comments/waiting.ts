import type { AnySticker } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { notReached } from '../api/errors';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { THREAD_CALLS } from './api';
import { keepForLater } from './draft';
import type { CommentSurface } from './thread';

/**
 * Comments written without a connection. While the post is open its thread sends them (useCommentThread.ts); once it is
 * left, or the app was closed, they go out from here as soon as there is a connection (`OutboxHost`, chat/outbox.ts).
 * Only for the account that wrote them, on this phone, and gone at sign-out.
 */

export const WAITING_KEY = 'hevalo_comments_waiting_v1';
const KEEP_MS = 30 * 86_400_000;
/** How far this phone's clock may be ahead of the server's. */
const CLOCK_MS = 120_000;

export interface WaitingComment {
  /** The id its row has until the server gives it one. */
  id: string;
  surface: CommentSurface;
  postId: string;
  /** The comment it answers, and the name of who wrote that. */
  parent: { id: string; name: string } | null;
  body: string | null;
  sticker: AnySticker | null;
  createdAt: string;
  /** Sent once more with a connection, so it may have arrived and only the answer been lost. */
  tried?: boolean;
}

interface Kept {
  who: string;
  list: WaitingComment[];
  read: Promise<void>;
}

let store: DeviceStore = deviceStore;
let kept: Kept | null = null;
let going: Promise<void> | null = null;
/** Those on their way this moment, from here or from an open thread: nobody else sends them. */
const inHand = new Set<string>();
/** The posts whose comments are open, which send their own. */
const open = new Map<string, number>();
const placeOf = (surface: CommentSurface, postId: string): string => `${surface}:${postId}`;

function load(who: string): Promise<void> {
  if (kept?.who === who) return kept.read;
  const mine: Kept = { who, list: [], read: Promise.resolve() };
  kept = mine;
  mine.read = store
    .get(WAITING_KEY)
    .catch(() => null)
    .then((raw) => {
      if (!raw) return;
      try {
        const found = JSON.parse(raw) as { who?: string; list?: WaitingComment[] };
        if (found.who === who && Array.isArray(found.list)) mine.list = found.list.filter((c) => Date.now() - Date.parse(c.createdAt) < KEEP_MS);
      } catch {
        // An unreadable store counts as empty.
      }
    });
  return mine.read;
}

async function change(who: string, next: (list: WaitingComment[]) => WaitingComment[]): Promise<void> {
  await load(who);
  if (kept?.who !== who) return;
  const list = next(kept.list);
  if (list.length === 0 && kept.list.length === 0) return;
  kept.list = list;
  await (list.length > 0 ? store.set(WAITING_KEY, JSON.stringify({ who, list })) : store.remove(WAITING_KEY)).catch(() => undefined);
}

/** `comment` waits for a connection from now on. */
export function keepWaiting(who: string, comment: WaitingComment): Promise<void> {
  inHand.delete(comment.id);
  return change(who, (list) => [...list.filter((c) => c.id !== comment.id), comment]);
}

/** It is on its way once more; should the app close before the answer, whether it arrived is looked up first. */
export function goesAgain(who: string, id: string): Promise<void> {
  inHand.add(id);
  return change(who, (list) => list.map((c) => (c.id === id ? { ...c, tried: true } : c)));
}

/** It went out, was refused or was taken back. */
export const waitsNoLonger = (who: string, id: string): Promise<void> => change(who, (list) => list.filter((c) => c.id !== id)).finally(() => inHand.delete(id));

/** One that may have arrived already is looked up by `sendWaitingComments`, not sent by a thread. */
const mayGoFromThread = (c: WaitingComment): boolean => !c.tried && !inHand.has(c.id);

/** What waits under one post, for its thread as it opens. */
export async function waitingUnder(who: string, surface: CommentSurface, postId: string): Promise<WaitingComment[]> {
  await load(who);
  return kept?.who === who ? kept.list.filter((c) => c.surface === surface && c.postId === postId && mayGoFromThread(c)) : [];
}

/** A post's comments are open, so its thread sends what waits there; until the function returned is called. */
export function threadOpened(surface: CommentSurface, postId: string): () => void {
  const place = placeOf(surface, postId);
  open.set(place, (open.get(place) ?? 0) + 1);
  return () => {
    const left = (open.get(place) ?? 1) - 1;
    if (left > 0) open.set(place, left);
    else open.delete(place);
  };
}

/** Whether an earlier try did arrive: true, false, or null while the server cannot say. */
async function arrived(client: ApiClient, who: string, c: WaitingComment): Promise<boolean | null> {
  const calls = THREAD_CALLS[c.surface];
  const res = await (c.parent ? calls.replies(client, c.parent.id) : calls.list(client, c.postId));
  if (!res.ok) return notReached(res.error) ? null : false;
  return res.data.comments.some(
    (there) => there.authorId === who && there.body === c.body && (there.sticker ?? null) === c.sticker && Date.parse(there.createdAt) > Date.parse(c.createdAt) - CLOCK_MS,
  );
}

/** Sends one; false once the server is not reached, so the rest waits. */
async function sendOne(client: ApiClient, who: string, c: WaitingComment): Promise<boolean> {
  if (c.tried) {
    const there = await arrived(client, who, c);
    if (there === null) return false;
    if (there) {
      await waitsNoLonger(who, c.id);
      return true;
    }
  }
  await goesAgain(who, c.id);
  const res = await THREAD_CALLS[c.surface].say(client, c.postId, c, c.parent?.id);
  if (!res.ok && (notReached(res.error) || res.error.kind === 'rate_limited')) return false;
  // Refused while nobody was looking: the words are back in the box, and why is said when they are sent from there.
  if (!res.ok && c.body) keepForLater(c.surface, c.postId, [c.body]);
  await waitsNoLonger(who, c.id);
  return true;
}

/** Sends every comment that waits under a post nobody has open, in the order they were written; once at a time. */
export function sendWaitingComments(client: ApiClient, who: string): Promise<void> {
  going ??= (async () => {
    await load(who);
    for (const c of kept?.who === who ? [...kept.list] : []) {
      if (inHand.has(c.id) || (!c.tried && open.has(placeOf(c.surface, c.postId)))) continue;
      inHand.add(c.id);
      const reached = await sendOne(client, who, c);
      inHand.delete(c.id);
      if (!reached) return;
    }
  })().finally(() => {
    going = null;
  });
  return going;
}

/** Forgets every waiting comment, in memory and on the phone, at sign-out. */
export function forgetWaitingComments(): Promise<void> {
  kept = null;
  return store.remove(WAITING_KEY).catch(() => undefined);
}

/** Forgets what is in memory, for tests, with the phone's storage to use in its place. */
export function resetWaitingComments(next: DeviceStore = deviceStore): void {
  store = next;
  kept = null;
  open.clear();
  inHand.clear();
}
