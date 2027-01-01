import type { FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { ADULT_AGE, DIGITAL_CONSENT_AGE, MIN_SIGNUP_AGE, SOCIAL_RULES, isBelowConsentAge, isMinor, type BirthMonth, type SocialPart, type SocialRule } from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { requireAuth } from '../plugins/auth.js';

/**
 * Minor status, worked out when needed (@kurda/shared `age`), in two forms that must agree: one for a row in hand,
 * one in SQL for filtering many users (search, suggestions, leagues), built from the same constants and treating the
 * birth month itself as "not yet". Two questions differ only for an account with no birth month on record (a provider
 * sign-up that has not answered, or one from before it was asked):
 *
 * - is a minor: known to be 13–17. What a person may do themselves (open a game to strangers, choose the public web)
 *   is refused on this.
 * - is not known to be an adult: a minor, or unknown. What decides whether a stranger may find or reach someone
 *   (search, suggestions, lists of people, boards, following) uses this, since no answer is not "adult". Clients ask
 *   first, and such an account cannot write anything social (`requireBirthMonth`).
 */

export interface BirthColumns {
  birth_year: number | null;
  birth_month: number | null;
}

export function birthMonthOf(row: BirthColumns): BirthMonth | null {
  if (row.birth_year == null || row.birth_month == null) return null;
  return { year: row.birth_year, month: row.birth_month };
}

/** Known to be 13–17 right now. */
export function isMinorRow(row: BirthColumns, now: Date = new Date()): boolean {
  const birth = birthMonthOf(row);
  return birth !== null && isMinor(birth, now);
}

/** Known to be 18 or over right now: a birth month on record, and not a minor's. */
export function isKnownAdultRow(row: BirthColumns, now: Date = new Date()): boolean {
  const birth = birthMonthOf(row);
  return birth !== null && !isMinor(birth, now);
}

/** Known to be under the age of digital consent (16) right now. */
export function isBelowConsentAgeRow(row: BirthColumns, now: Date = new Date()): boolean {
  const birth = birthMonthOf(row);
  return birth !== null && isBelowConsentAge(birth, now);
}

/** SQL: born no longer than `years` years ago, to the month, the birth month itself counting as "not yet"; NULL where no birth month is on record. */
function bornWithinSql(alias: string, years: string): string {
  return `make_date(${alias}.birth_year, ${alias}.birth_month, 1) >= date_trunc('month', now() AT TIME ZONE 'UTC') - ${years} * interval '1 year'`;
}

/** SQL: the user behind `alias` is known to be under `years` now. These tests stand many times in the longer questions, so they are kept short. */
function knownBelowSql(alias: string, years: number): string {
  return `COALESCE(${bornWithinSql(alias, String(years))}, false)`;
}

/** SQL twin of `isMinorRow`: the user behind `alias` is known to be under 18 now. `alias` is always a literal from this codebase. */
export function minorSql(alias: string): string {
  return knownBelowSql(alias, ADULT_AGE);
}

/**
 * SQL: the user behind `alias` is known to be 16 or over now, the age at which a person may consent alone under Dutch
 * law; false for a minor below it and for an account with no birth month on record.
 */
export function knownConsentAgeSql(alias: string): string {
  return `NOT COALESCE(${bornWithinSql(alias, String(DIGITAL_CONSENT_AGE))}, true)`;
}

/** SQL twin of `!isKnownAdultRow`: the user behind `alias` is a minor or has no birth month on record; the test for who strangers may find or reach. */
export function notKnownAdultSql(alias: string): string {
  return `COALESCE(${bornWithinSql(alias, String(ADULT_AGE))}, true)`;
}

/** The band of known adults in `playBandSql`, the only one whose members see each other's names in an open game. */
export const ADULT_PLAY_BAND = '18+';

/**
 * SQL: the band the user behind `alias` meets strangers' games in: '18+', '16-17' or '13-15', known to the month, the
 * same lines letters and circles draw; NULL for a guest, a child's profile or an account of unknown age, who meet only
 * friends and family. A game open to anyone with its code holds one band, so a 13-year-old never writes to a stranger
 * of 17, and no teen to an adult.
 */
export function playBandSql(alias: string): string {
  return `(CASE WHEN ${alias}.guest OR ${alias}.kind = 'child' OR ${alias}.birth_year IS NULL THEN NULL
                WHEN NOT ${minorSql(alias)} THEN '${ADULT_PLAY_BAND}'
                WHEN ${knownBelowSql(alias, MIN_SIGNUP_AGE)} THEN NULL
                WHEN ${knownBelowSql(alias, DIGITAL_CONSENT_AGE)} THEN '13-15'
                ELSE '16-17' END)`;
}

/**
 * SQL: `a` and `b` (uuid columns or placeholders) are friends. Pairs are stored once, so both orders are tried. A NULL
 * on either side (a signed-out reader) is nobody's friend.
 */
export function areFriendsSql(a: string, b: string): string {
  return `EXISTS (
    SELECT 1 FROM friendships fr
     WHERE fr.status = 'accepted'
       AND ((fr.user_lo = ${a} AND fr.user_hi = ${b}) OR (fr.user_lo = ${b} AND fr.user_hi = ${a})))`;
}

/** SQL: `a` follows `b`, friends included, since friends follow each other. A NULL on either side follows nobody. */
export function followsSql(a: string, b: string): string {
  return `EXISTS (
    SELECT 1 FROM friendships fo
     WHERE (fo.status = 'accepted' OR fo.requested_by = ${a})
       AND ((fo.user_lo = ${a} AND fo.user_hi = ${b}) OR (fo.user_lo = ${b} AND fo.user_hi = ${a})))`;
}

/**
 * SQL: following the user behind `alias` is asked for, since their account is private. Never said of a minor or an account
 * without an age, whose own answer to being followed is to say nothing (friends/service.ts).
 */
export function asksFirstSql(alias: string): string {
  return `(${alias}.private_account AND NOT ${notKnownAdultSql(alias)})`;
}

/**
 * SQL twin of the shared `socialRuleFor` for one part: the user behind `alias` is kept from `part` by the rule of the
 * country they last used Hevalo from (`seen_country`), or of its state (`seen_subdivision`), at their age or at any
 * age, where that rule is in force and, for a rule a parent's consent lifts, no parent is linked. A state's rule comes
 * before its country's, as in the shared function. Never a child's profile, which the child gate holds already. Built
 * from the shared table's codes and dates, which its test holds to the codes' shapes and real days.
 */
export function closedHereSql(alias: string, part: SocialPart): string {
  const begun = (r: SocialRule): string => (r.from ? ` AND now() >= '${r.from}T00:00:00Z'::timestamptz` : '');
  const inState = (r: SocialRule): string => `${alias}.seen_subdivision = '${r.subdivision}'${begun(r)}`;
  const holds = (r: SocialRule): string => {
    const there = `${alias}.seen_country = '${r.country}'`;
    if (r.subdivision !== undefined) return `${there} AND ${inState(r)}`;
    // a country's rule holds where no state rule of it is in force
    const states = SOCIAL_RULES.filter((s) => s.country === r.country && s.subdivision !== undefined).map(inState);
    return `${there}${begun(r)}${states.length ? ` AND NOT COALESCE(${states.join(' OR ')}, false)` : ''}`;
  };
  const rules = SOCIAL_RULES.filter((r) => r.closes.includes(part));
  const forAll = rules.filter((r) => r.opensAt === null).map((r) => `(${holds(r)})`);
  // The age is worked out once, against the line of whichever rule holds.
  const aged = rules.filter((r) => r.opensAt !== null);
  const line = `CASE ${aged.map((r) => `WHEN ${holds(r)} THEN ${r.opensAt}`).join(' ')} END`;
  const byParent = aged.filter((r) => r.parentOpens).map((r) => `'${r.country}'`);
  const parent = byParent.length
    ? ` AND NOT (${alias}.seen_country IN (${byParent.join(', ')}) AND EXISTS (SELECT 1 FROM parental_links hl WHERE hl.teen_id = ${alias}.id AND hl.ended_at IS NULL))`
    : '';
  const closed = [...forAll, ...(aged.length ? [`(${bornWithinSql(alias, line)}${parent})`] : [])];
  // false, never null, for an account with no country or birth month on record, so `NOT` of it keeps them in view
  return closed.length ? `COALESCE(${alias}.kind <> 'child' AND (${closed.join(' OR ')}), false)` : 'false';
}

/**
 * SQL: the user behind `alias` may be shown to `viewer` (a uuid placeholder or column, NULL when signed out) in a list
 * of people: a known adult, the viewer, or a friend of the viewer. Every list a stranger can read goes through this,
 * so minors and accounts of unknown age are never names a stranger can collect. Someone whose country keeps friends
 * from their age is in nobody's list but their own.
 */
export function shownToSql(alias: string, viewer: string): string {
  return `(${alias}.id = ${viewer} OR ((NOT ${notKnownAdultSql(alias)} OR ${areFriendsSql(`${alias}.id`, viewer)}) AND NOT ${closedHereSql(alias, 'friends')}))`;
}

/**
 * SQL: what `authorIdExpr` posted may be shown to `viewer`: what they may write to them at all (`commentedForSql`), and
 * where the account is private only to the people it let in. The one to use for anything but a comment.
 */
export function writtenForSql(authorIdExpr: string, viewer: string): string {
  return `(${commentedForSql(authorIdExpr, viewer)} AND NOT EXISTS (
    SELECT 1 FROM users wp
     WHERE wp.id = ${authorIdExpr} AND wp.private_account AND wp.id IS DISTINCT FROM ${viewer} AND NOT ${followsSql(viewer, 'wp.id')}))`;
}

/**
 * SQL: what `authorIdExpr` wrote under somebody else's post may be shown to `viewer`, a private account's too, since
 * whoever writes there writes to that post's readers: anyone's, unless the author is a minor, whose writing is for
 * them and their friends. Unlike `shownToSql` this asks "is a minor", or everything written before anyone was asked
 * would vanish; an account that has not answered cannot post anything new anyway. Where a country keeps posts from
 * someone's age (`closedHereSql`), what they wrote is shown to nobody else, and nobody else's writing to them but
 * Hevalo's own (the library's stories), while the rule holds; it comes back as it was once it no longer does.
 */
export function commentedForSql(authorIdExpr: string, viewer: string): string {
  return `(NOT EXISTS (
    SELECT 1 FROM users wa
     WHERE wa.id = ${authorIdExpr} AND wa.id IS DISTINCT FROM ${viewer}
       AND ((${minorSql('wa')} AND NOT ${areFriendsSql('wa.id', viewer)}) OR ${closedHereSql('wa', 'posts')}))
    AND (${authorIdExpr} IS NOT DISTINCT FROM ${viewer}
         OR NOT EXISTS (SELECT 1 FROM users wv WHERE wv.id = ${viewer} AND ${closedHereSql('wv', 'posts')})
         OR EXISTS (SELECT 1 FROM users ws WHERE ws.id = ${authorIdExpr} AND 'admin' = ANY (ws.roles))))`;
}

/** Not known to be an adult now (a minor, or no birth month), by id; true for an unknown id too, the safe direction. */
export async function isNotKnownAdultUser(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<boolean> {
  const r = await executor.query<{ shielded: boolean }>(
    `SELECT ${notKnownAdultSql('u')} AS shielded FROM users u WHERE u.id = $1`,
    [userId],
  );
  return r.rows[0]?.shielded ?? true;
}

/**
 * Known to be an adult now, and an account of a person's own: not a guest, whose age nobody asked, and not a child's
 * profile. What decides whether the apps may suggest buying or giving back; false for an unknown id.
 */
export async function isKnownAdultAccount(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<boolean> {
  const r = await askOften<{ adult: boolean }>(
    executor,
    `SELECT NOT u.guest AND u.kind <> 'child' AND NOT ${notKnownAdultSql('u')} AS adult FROM users u WHERE u.id = $1`,
    [userId],
  );
  return r.rows[0]?.adult ?? false;
}

/** Whether the user has a birth month on record. False for an unknown id. */
export async function hasBirthMonth(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<boolean> {
  const r = await executor.query<{ known: boolean }>(
    `SELECT birth_year IS NOT NULL AS known FROM users WHERE id = $1`,
    [userId],
  );
  return r.rows[0]?.known ?? false;
}

/** The one refusal for an account that has not answered the birth month question. */
export function birthDateRequired(): AppError {
  return new AppError('BIRTH_DATE_REQUIRED', 428, 'answer the one-time birth month question first');
}

/**
 * preHandler: signed in with a birth month on record, on every route that reaches other people. Clients ask first, so
 * only an older app build meets this, and then it is right: the protections for minors cannot be decided without it.
 */
export async function requireBirthMonth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.user) {
    await requireAuth(req, reply);
    return;
  }
  // Read with the account by the auth middleware on this request; asked here only when something else signed it in.
  const known = req.user.birthMonthKnown ?? (await hasBirthMonth(req.server.db, req.user.id));
  if (!known) throw birthDateRequired();
}
