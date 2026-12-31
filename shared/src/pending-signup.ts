/** The numbers of a sign-up whose address is not yet confirmed, shared by the server and the apps; the rules are in api/src/auth/pending-signups.ts. */

import { westernDigits } from './digits.js';

/** How long an unconfirmed sign-up is kept, from the day it was made or the day a guest gave the address. */
export const UNCONFIRMED_SIGNUP_DAYS = 7;

/** How long a guest account nobody uses is kept (api/src/gdpr/service.ts `purgeIdleGuests`); the app says so to its guests. */
export const GUEST_IDLE_DAYS = 60;

/** Confirmation emails a day, per address and per account: the first code, a few resends and one corrected address. */
export const VERIFICATION_EMAILS_PER_DAY = 6;

/** How many digits the emailed code has (made by api/src/auth/verification-codes.ts). */
export const VERIFICATION_CODE_LENGTH = 6;

/**
 * The digits of a confirmation code from whatever was typed or pasted, for both apps' code boxes. Arabic and Persian
 * digits are read as the digits they are. A run of exactly six digits standing alone is taken whole, so a code pasted
 * with its sentence ("Your code is 482913.") or a space ("482 913") still works; otherwise digits are kept in order and
 * the rest dropped. The server decides whether a code is right.
 */
export function codeDigits(typed: string, length: number = VERIFICATION_CODE_LENGTH): string {
  const western = westernDigits(typed);
  const alone = new RegExp(`(?<!\\d)\\d{${length}}(?!\\d)`).exec(western);
  return alone ? alone[0] : western.replace(/\D/g, '').slice(0, length);
}
