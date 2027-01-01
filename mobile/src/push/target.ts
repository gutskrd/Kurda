import { resolveDeepLink, type DeepLink } from '../notifications/inbox';

/**
 * Where a tapped push opens. The push carries the same `data` the in-app list stores (a `kind` with its ids) plus
 * its send category (api push/service.ts), so it goes through the list's resolver and lands where tapping the
 * same list row would:
 *
 * - a badge → Badges; a league promotion or Pêla week → the league; an invite → its game; a gift → its chat; a
 *   letter
 *   → the letters window, with its bird named; a report outcome or account decision → where those live
 *   (notifications/inbox.ts);
 * - a streak reminder names no screen → the lessons, waiting under a lesson, practice or post already under way;
 * - anything else (a test send, an unknown kind, a caring message read in full in the list) → the notifications,
 *   Activity on Messages, also waiting under anything already under way.
 */
export type PushTarget = { kind: 'link'; link: DeepLink } | { kind: 'learn' } | { kind: 'inbox' };

export function pushTarget(data: Record<string, unknown> | null | undefined): PushTarget {
  const fields = data ?? {};
  const link = resolveDeepLink(fields);
  if (link && link.screen !== 'CaringMessage') return { kind: 'link', link };
  if (!link && fields.category === 'streak') return { kind: 'learn' };
  return { kind: 'inbox' };
}
