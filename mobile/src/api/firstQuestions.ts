import { todayPath } from '../daily/todayPath';
import { FIRST_HOME } from '../feed/api';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * The questions a signed-in phone asks as soon as its first screen opens, in the order the screen needs them, since a
 * phone may send only a few at a time: who is signed in, which everything waits for, then Home's first pages and the
 * rows above them, then the frame's (the social panel, unread counts, invites, gifts, standing, events). They go out
 * together (`ApiClient.prefetch`), so no screen waits for the first of them before asking its own.
 */
export const FIRST_QUESTIONS: readonly string[] = [
  '/me',
  FIRST_HOME,
  '/roj',
  '/me/quests',
  '/me/social',
  '/chat/unread',
  '/me/followers/new',
  '/me/notifications/unread-count',
  '/play/invites',
  '/gifts/bag',
  '/me/gifts/unseen',
  '/me/standing',
  '/me/badges/unseen',
  '/me/inventory',
  '/events/active',
  '/me/league',
];

/** Asked by an account only: a guest or a child's profile would be refused each one. */
const ACCOUNT_ONLY: ReadonlySet<string> = new Set([
  '/roj',
  '/me/social',
  '/chat/unread',
  '/me/followers/new',
  '/play/invites',
  '/gifts/bag',
  '/me/gifts/unseen',
  '/me/league',
]);

/** A child's profile reads only its own learning (api/src/family/child-gate.ts), so it asks only these. */
const CHILD_QUESTIONS: readonly string[] = ['/me', '/me/badges/unseen', '/me/inventory', '/events/active'];

const GUEST_QUESTIONS: readonly string[] = FIRST_QUESTIONS.filter((path) => !ACCOUNT_ONLY.has(path));

/** Who signed in on this phone last, as far as the first questions care. */
export type SessionKind = 'person' | 'guest' | 'child';

/** The kind of the session last shown, with its account id, so a new sign-in is never taken for the last one. */
const KIND_KEY = 'hevalo:first-questions:kind';

/** A token this close to running out is left to the client, which renews it before asking. */
const MARGIN_S = 60;

/** A token's payload, read without checking it (the server checks). */
function payloadOf(accessToken: string): { exp?: unknown; sub?: unknown } | null {
  try {
    const part = accessToken.split('.')[1] ?? '';
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown; sub?: unknown };
  } catch {
    return null;
  }
}

/** Whose session a token is, or null when it cannot be read. */
export function sessionOf(accessToken: string): string | null {
  const sub = payloadOf(accessToken)?.sub;
  return typeof sub === 'string' ? sub : null;
}

/** Whether an access token has more than a minute left. */
export function lastsAMinute(accessToken: string, now = Date.now()): boolean {
  const payload = payloadOf(accessToken);
  return typeof payload?.exp === 'number' && payload.exp - now / 1000 > MARGIN_S;
}

export function sessionKindOf(user: { kind?: string; guest?: boolean }): SessionKind {
  if (user.kind === 'child') return 'child';
  return user.guest === true ? 'guest' : 'person';
}

/** Remembers which kind of session this account is, for the next launch's first questions. */
export async function rememberSessionKind(id: string, kind: SessionKind, store: DeviceStore = deviceStore): Promise<void> {
  await store.set(KIND_KEY, JSON.stringify({ id, kind }));
}

/** The session kind remembered on this phone, with the account it belongs to, or null. */
export async function rememberedSessionKind(store: DeviceStore = deviceStore): Promise<{ id: string; kind: SessionKind } | null> {
  try {
    const value = JSON.parse((await store.get(KIND_KEY)) ?? 'null') as { id?: unknown; kind?: unknown } | null;
    if (typeof value?.id !== 'string') return null;
    return value.kind === 'child' || value.kind === 'guest' || value.kind === 'person' ? { id: value.id, kind: value.kind } : null;
  } catch {
    return null;
  }
}

/**
 * The first questions for this token: an account's full set unless the phone remembers this very account as a guest or
 * a child's profile, which ask only what they may read, so a launch sends nothing the server will refuse. Today's row
 * starts its week where the reader's language does.
 */
export function firstQuestionsFor(accessToken: string, remembered: { id: string; kind: SessionKind } | null, locale: string): readonly string[] {
  const kind = remembered && remembered.id === sessionOf(accessToken) ? remembered.kind : 'person';
  if (kind === 'child') return CHILD_QUESTIONS;
  if (kind === 'guest') return GUEST_QUESTIONS;
  const [who, home, ...rest] = FIRST_QUESTIONS as [string, string, ...string[]];
  return [who, home, todayPath(locale), ...rest];
}
