/**
 * What changing a username takes. Everybody's first change is free, so a typo or a second thought costs nothing. After
 * that a known adult pays `USERNAME_CHANGE_ZER`, which keeps names steady for the people who know someone by theirs. Anyone
 * else pays nothing, since nobody under 18 is shown a price here, and waits `USERNAME_CHANGE_WAIT_DAYS` between changes.
 * A ticket from Hevalo's team pays for one change wherever it would cost Zêr or a wait, for instance for someone who is
 * being harassed under the name they have. The server decides with this rule and both apps say it.
 */

export const USERNAME_CHANGE_ZER = 100;
export const USERNAME_CHANGE_WAIT_DAYS = 30;
/** How long a name given up is kept for its last owner: longer than the wait, so that they can take it back. */
export const USERNAME_HOLD_DAYS = 60;

/** How the next change is made: free, with the team's ticket, for Zêr, or not before the wait is over. */
export type UsernameChangeWay = 'free' | 'ticket' | 'zer' | 'wait';

export interface UsernameChangeFacts {
  /** when the username was last changed; null when it never was */
  changedAt: Date | null;
  knownAdult: boolean;
  /** an unused ticket is there */
  ticket: boolean;
}

/** How the next change is made, and for a wait when it ends. A free change goes before a ticket, which then stays. */
export function usernameChangeWay(facts: UsernameChangeFacts, now: Date = new Date()): { way: UsernameChangeWay; availableAt: Date | null } {
  if (facts.changedAt === null) return { way: 'free', availableAt: null };
  const waited = new Date(facts.changedAt.getTime() + USERNAME_CHANGE_WAIT_DAYS * 86_400_000);
  if (!facts.knownAdult && waited.getTime() <= now.getTime()) return { way: 'free', availableAt: null };
  if (facts.ticket) return { way: 'ticket', availableAt: null };
  return facts.knownAdult ? { way: 'zer', availableAt: null } : { way: 'wait', availableAt: waited };
}

/** What a person is told before changing their username (GET /me/username). */
export interface UsernameStatus {
  username: string;
  /** Whether the current password must be given; false for an account that signs in only through another service. */
  needsPassword: boolean;
  way: UsernameChangeWay;
  /** what the next change costs in Zêr; 0 unless `way` is 'zer' */
  price: number;
  /** their Zêr, so the apps can say what is missing */
  zer: number;
  /** what a change after a free one costs in Zêr; null for someone who waits instead and is told no price */
  nextPrice: number | null;
  /** when a wait ends; null when a change can be made now */
  availableAt: string | null;
  waitDays: number;
  holdDays: number;
  /** the names this account gave up that are still kept for it, the latest first */
  held: Array<{ username: string; heldUntil: string }>;
}

/** What the console shows about a person's next change (GET /admin/users/:id/username-ticket). */
export interface UsernameTicketView {
  /** whether their next change is free without a ticket */
  nextFree: boolean;
  /** the unused ticket they hold */
  ticket: { at: string; by: string | null; reason: string } | null;
}
