import type pg from 'pg';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { isPrivileged } from '../admin/roles.js';
import { readSession, sessionRefusal, type SessionRow } from '../plugins/auth.js';
import { userLimitKey } from '../ratelimit/plugin.js';
import type { RateLimitStore } from '../ratelimit/store.js';
import type { RealtimeGateway, SessionRef } from '../realtime/gateway.js';
import type { SecurityRecorder } from '../security/log.js';
import type { ChatService } from './service.js';
import type { GroupChatService } from '../groups/chat-service.js';

/**
 * The typing indicator over the live connection the apps already hold, with the HTTP routes kept for when it is down.
 * A ping costs a frame instead of a request, and each one meets what the route's would: the route's own budget, shared
 * with it, so switching ways buys no extra pings; Hevalo being offline; the session behind the socket read again
 * (signed out, banned, closed, a guest, an unconfirmed address or a child's profile send nothing); then the friendship,
 * block and membership rules of the services the routes call. Nothing is answered: a refused ping is dropped, as the
 * apps drop the route's refusals.
 */

/** The typing routes' budget, per person, for the route and the socket together. */
export const TYPING_RATE_LIMIT = { max: 30, windowMs: 60_000, per: 'user-or-ip' as const };

/** The route each kind of ping stands for, whose budget it spends. */
export const DM_TYPING_ROUTE = '/chat/:userId/typing';
export const GROUP_TYPING_ROUTE = '/groups/:id/chat/typing';

/** `{ type: 'typing', to }` for a direct conversation, `{ type: 'typing', group }` for a group's chat. */
const typingMessage = z.union([
  z.object({ type: z.literal('typing'), to: lowerUuid() }).strict(),
  z.object({ type: z.literal('typing'), group: lowerUuid() }).strict(),
]);

export interface TypingSocketDeps {
  db: Pick<pg.Pool, 'query'>;
  chat: Pick<ChatService, 'typing'>;
  groupChat: Pick<GroupChatService, 'typing'>;
  limits: RateLimitStore;
  /** whether Hevalo is offline now (maintenance/service.ts `notice`), which only staff are let through */
  offline: () => Promise<boolean>;
  security?: Pick<SecurityRecorder, 'record'>;
  /** The session's account as the request hook reads it; `readSession` unless a cache stands in front of it. */
  readSession?: (userId: string, familyId: string | null) => Promise<SessionRow | null>;
  log?: { warn: (obj: object, msg: string) => void };
}

/** Whether this session may send a typing ping now, by the checks the routes' hooks and guards make. */
export function mayType(row: SessionRow | null): row is SessionRow {
  if (sessionRefusal(row) !== null || !row) return false;
  // requireAccount, the activation gate and the child gate, in that order on the route
  return !row.guest && row.email_verified_at !== null && row.kind !== 'child';
}

/** Spends one ping of the route's budget; false once it is used up. A store that cannot answer lets it through, as the route's limiter does. */
async function withinBudget(deps: TypingSocketDeps, route: string, userId: string): Promise<boolean> {
  const now = Date.now();
  try {
    const hit = await deps.limits.hit(userLimitKey('POST', route, userId), TYPING_RATE_LIMIT.windowMs, now, TYPING_RATE_LIMIT.max);
    if (hit.count <= TYPING_RATE_LIMIT.max) return true;
  } catch (err) {
    deps.log?.warn({ err }, 'rate limit store failed; allowing a typing ping');
    return true;
  }
  void deps.security?.record('request.rate_limited', {
    userId,
    details: { max: TYPING_RATE_LIMIT.max, windowSec: TYPING_RATE_LIMIT.windowMs / 1000, per: TYPING_RATE_LIMIT.per },
  });
  return false;
}

/** Handles one typing ping from a live connection; resolves either way, since nothing is answered. */
export async function typingOverSocket(deps: TypingSocketDeps, session: SessionRef, payload: Record<string, unknown>): Promise<void> {
  const parsed = typingMessage.safeParse(payload);
  if (!parsed.success) return;
  const ping = parsed.data;
  const route = 'to' in ping ? DM_TYPING_ROUTE : GROUP_TYPING_ROUTE;
  if (!(await withinBudget(deps, route, session.userId))) return;
  const read = deps.readSession ?? ((userId: string, familyId: string | null) => readSession(deps.db, userId, familyId));
  const row = await read(session.userId, session.familyId);
  if (!mayType(row)) return;
  if (!isPrivileged(row.roles) && (await deps.offline().catch(() => false))) return;
  try {
    if ('to' in ping) await deps.chat.typing(session.userId, ping.to);
    else await deps.groupChat.typing(session.userId, ping.group);
  } catch {
    // not a member: the route answers 403, which the apps ignore
  }
}

/** Takes typing pings on the live connection. */
export function registerTypingSocket(realtime: Pick<RealtimeGateway, 'onClientMessage'>, deps: TypingSocketDeps): void {
  realtime.onClientMessage('typing', (session, payload) => typingOverSocket(deps, session, payload));
}
