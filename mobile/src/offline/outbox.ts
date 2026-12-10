/**
 * Lessons finished offline, waiting to be sent (POST /offline/attempts). Each is written to the device store the moment
 * it is finished and taken off only once the server has counted it, or has said it never will, so an app closed or killed
 * at any point loses nothing, and one sent twice is counted once by its attempt id. A failed sending waits longer each
 * time (shared `offlineRetryMs`). Kept per account, so what was played before a sign-out is sent after signing in again.
 */
import { offlineRetryMs, type OfflineAttempt } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/** A finished lesson as kept: everything the server needs but the time of sending, added as it goes. */
export type FinishedAttempt = Omit<OfflineAttempt, 'sentAt'>;

export interface Waiting {
  attempt: FinishedAttempt;
  /** failed sendings so far */
  tries: number;
  /** when to try again, in ms since the epoch */
  nextAt: number;
}

/** What one round of sending came to. */
export interface Sent {
  sent: number;
  dropped: number;
  left: number;
  /** when the next one is due, or null with nothing left */
  nextAt: number | null;
}

/** The server's refusals that sending again would never change: these are let go rather than kept for ever. */
const FINAL = new Set([
  'OFFLINE_ATTEMPT_TOO_OLD',
  'OFFLINE_ATTEMPT_INVALID',
  'OFFLINE_LESSON_GONE',
  'OFFLINE_DOWNLOAD_NOT_FOUND',
  'OFFLINE_OUT_OF_HEARTS',
  'VALIDATION_ERROR',
]);

const outboxKey = (userId: string): string => `hevalo:offline:outbox:${userId}`;

export async function readOutbox(userId: string, store: DeviceStore = deviceStore): Promise<Waiting[]> {
  const raw = await store.get(outboxKey(userId));
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((w: Waiting) => typeof w?.attempt?.attemptId === 'string' && Array.isArray(w.attempt.answers)) : [];
  } catch {
    return [];
  }
}

/** One change at a time, so a lesson finished while others are being sent is never written over. */
let changing: Promise<unknown> = Promise.resolve();
function change(userId: string, store: DeviceStore, fn: (list: Waiting[]) => Waiting[]): Promise<Waiting[]> {
  const next = changing.then(async () => {
    const list = fn(await readOutbox(userId, store));
    if (list.length > 0) await store.set(outboxKey(userId), JSON.stringify(list));
    else await store.remove(outboxKey(userId));
    return list;
  });
  changing = next.catch(() => undefined);
  return next;
}

/** Keeps a finished lesson to send; the same attempt kept twice is kept once. */
export function addToOutbox(userId: string, attempt: FinishedAttempt, store: DeviceStore = deviceStore, now: number = Date.now()): Promise<Waiting[]> {
  return change(userId, store, (list) => (list.some((w) => w.attempt.attemptId === attempt.attemptId) ? list : [...list, { attempt, tries: 0, nextAt: now }]));
}

const sending = new Map<string, Promise<Sent>>();

/**
 * Sends every kept lesson that is due, oldest first; `force` sends the ones still waiting out a failure too, as when the
 * phone has just come back online. One round at a time per account: a second call while one runs gets its outcome.
 */
export function sendOutbox(
  client: ApiClient,
  userId: string,
  { store = deviceStore, now = Date.now, force = false }: { store?: DeviceStore; now?: () => number; force?: boolean } = {},
): Promise<Sent> {
  const running = sending.get(userId);
  if (running) return running;
  const round = sendRound(client, userId, store, now, force).finally(() => sending.delete(userId));
  sending.set(userId, round);
  return round;
}

async function sendRound(client: ApiClient, userId: string, store: DeviceStore, now: () => number, force: boolean): Promise<Sent> {
  let sent = 0;
  let dropped = 0;
  const without = (id: string) => (list: Waiting[]) => list.filter((w) => w.attempt.attemptId !== id);
  for (const w of await readOutbox(userId, store)) {
    if (!force && w.nextAt > now()) continue;
    const res = await client.post(`/offline/attempts`, { ...w.attempt, sentAt: new Date(now()).toISOString() });
    if (res.ok) {
      sent += 1;
      await change(userId, store, without(w.attempt.attemptId));
      continue;
    }
    if (res.error.kind === 'client' && res.error.code && FINAL.has(res.error.code)) {
      dropped += 1;
      await change(userId, store, without(w.attempt.attemptId));
      continue;
    }
    // Signed out: kept for the next sign-in, and nothing more is tried now.
    if (res.error.kind === 'unauthorized') break;
    const tries = w.tries + 1;
    const wait = Math.max(offlineRetryMs(tries), (res.error.retryAfterSec ?? 0) * 1000);
    await change(userId, store, (list) => list.map((x) => (x.attempt.attemptId === w.attempt.attemptId ? { ...x, tries, nextAt: now() + wait } : x)));
    // No network: the rest would not get through either.
    if (res.error.kind === 'network') break;
  }
  const left = await readOutbox(userId, store);
  return { sent, dropped, left: left.length, nextAt: left.length > 0 ? Math.min(...left.map((w) => w.nextAt)) : null };
}
