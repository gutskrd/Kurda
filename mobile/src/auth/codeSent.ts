/**
 * When this phone last had an email code sent (sign-up, claiming a guest account), so the code screen says "I sent a
 * code" only when one is really on its way, and greets someone signing in later with how to get a new one.
 */

/** How long a code lasts, as the code screen says ('auth.verify.expiresIn15'). */
const CODE_LIFETIME_MS = 15 * 60_000;

let sentAt: number | null = null;

export function noteCodeSent(now = Date.now()): void {
  sentAt = now;
}

/** A code sent from this phone may still be waiting in the inbox. */
export function codeOnItsWay(now = Date.now()): boolean {
  return sentAt !== null && now - sentAt < CODE_LIFETIME_MS;
}

/** Forget it (tests, and signing out). */
export function forgetCodeSent(): void {
  sentAt = null;
}
