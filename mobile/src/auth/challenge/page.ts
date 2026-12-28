/**
 * The human check's page on the website (web/public/challenge.html), which the phone opens out of sight because the
 * check only runs in a browser: where it is, and what it may say back through the view's message channel.
 */

import { namedAsSite } from '../../theme/pageHeard';

/** The page, on the website's own address so the check's key accepts it. */
export const CHALLENGE_PAGE = 'https://hevalo.app/challenge';

/** What the check is guarding; the server reads it back from the token. */
export type ChallengeAction = 'signup' | 'claim' | 'reset' | 'login' | 'lesson';

/** A token for one request, the token running out, the check failing, or it wanting a tap and then having had it. */
export type ChallengeMessage = { kind: 'token'; token: string } | { kind: 'expired' } | { kind: 'error' } | { kind: 'ask' } | { kind: 'asked' };

/** The page for one check, in the reader's language and the screen's scheme. */
export function challengeUrl(action: ChallengeAction, locale: string, dark: boolean): string {
  const query = new URLSearchParams({ action, l: locale, theme: dark ? 'dark' : 'light' });
  return `${CHALLENGE_PAGE}?${query.toString()}`;
}

/** Only the page itself, never a page the view was somehow taken to. */
export function fromPage(url: string | undefined): boolean {
  return url === CHALLENGE_PAGE || (url?.startsWith(`${CHALLENGE_PAGE}?`) ?? false);
}

/** Who a message is from: the page, by its address or, on Android, by its site. */
export function saidByPage(sender: string | undefined): boolean {
  return fromPage(sender) || namedAsSite(sender, CHALLENGE_PAGE);
}

/** One message from the page, or null for anything else. */
export function readMessage(data: string): ChallengeMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const { kind, token } = parsed as { kind?: unknown; token?: unknown };
  if (kind === 'token') return typeof token === 'string' && token.length > 0 && token.length <= 3000 ? { kind, token } : null;
  if (kind === 'expired' || kind === 'error' || kind === 'ask' || kind === 'asked') return { kind };
  return null;
}
