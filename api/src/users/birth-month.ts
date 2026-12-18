import type pg from 'pg';
import { z } from 'zod';
import {
  ageInYears,
  EARLIEST_BIRTH_YEAR,
  isBelowConsentAge,
  isBelowMinimumAge,
  isMinor,
  isPlausibleBirthMonth,
  MIN_SIGNUP_AGE,
  ruleCountry,
  signupAgeIn,
  type BirthMonth,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { AuditService } from '../admin/audit-service.js';
import type { GdprService } from '../gdpr/service.js';
import { inLeaguesSql, leaveThisWeek } from '../leagues/service.js';
import { inTransaction } from '../moderation/tx.js';
import { endDueLinks } from '../parental/supervision.js';
import { forgetSensitiveTags } from '../tags/service.js';

export const birthYearSchema = z.number().int().min(EARLIEST_BIRTH_YEAR).max(9999);
export const birthMonthSchema = z.number().int().min(1).max(12);

export const birthDateBodySchema = z.object({
  birthYear: birthYearSchema,
  birthMonth: birthMonthSchema,
});

/** 400 INVALID_BIRTH_MONTH: not a real month, or before 1900, or still to come. */
export function invalidBirthMonth(): AppError {
  return new AppError('INVALID_BIRTH_MONTH', 400, 'that birth month is not possible');
}

/** What a person is short of to have an account of their own: the age, and the country that asks more than 13. */
interface Shortfall {
  minimumAge: number;
  /** null for Hevalo's own 13 */
  country: string | null;
}

/**
 * Where this person is below the age an account of one's own starts at: Hevalo's 13 everywhere, or more where the
 * country they sign up from asks it (shared/src/country-rules.ts `SIGNUP_AGES`); null when they are old enough.
 */
export function signupShortfall(birth: BirthMonth, country: string | null | undefined, now: Date = new Date()): Shortfall | null {
  if (isBelowMinimumAge(birth, now)) return { minimumAge: MIN_SIGNUP_AGE, country: null };
  const minimumAge = signupAgeIn(country, now);
  return ageInYears(birth, now) < minimumAge ? { minimumAge, country: ruleCountry(country) } : null;
}

/** 403 UNDER_MINIMUM_AGE, saying the age that applies and, where a country asks more than 13, which country. */
function underMinimumAge(short: Shortfall | null, details?: Record<string, unknown>): AppError {
  const minimumAge = short?.minimumAge ?? MIN_SIGNUP_AGE;
  return new AppError('UNDER_MINIMUM_AGE', 403, `accounts are for people aged ${minimumAge} and over`, {
    minimumAge,
    country: short?.country ?? null,
    ...details,
  });
}

/**
 * The gate every sign-up passes: a plausible month and an age of at least 13, or the age the country it comes from
 * asks. Throws rather than returning a verdict.
 */
export function assertOldEnough(birth: BirthMonth, country: string | null = null, now: Date = new Date()): void {
  if (!isPlausibleBirthMonth(birth, now)) throw invalidBirthMonth();
  const short = signupShortfall(birth, country, now);
  if (short) throw underMinimumAge(short);
}

/**
 * The one-time birth month question for accounts without one (made before it was asked, or provider sign-ups, which
 * give no age). Answered once, since changing it would let anyone undo the protections for minors; a supervised teen's
 * first parent may correct it once, within 13 to 17 (parental/service.ts `correctBirthMonth`), and otherwise only a
 * superadmin can (`correct`). An answer under 13 closes the account at once, not through the cancellable fourteen-day
 * deletion.
 */
export class BirthMonthService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly gdpr: Pick<GdprService, 'closeNow'>,
    private readonly audit: Pick<AuditService, 'record'> = new AuditService(pool),
  ) {}

  /**
   * `country` is where the account is used from (users.seen_country): an answer below the age an account starts at
   * there closes it as one under 13 does.
   */
  async set(userId: string, birth: BirthMonth, country: string | null = null, now: Date = new Date()): Promise<void> {
    if (!isPlausibleBirthMonth(birth, now)) throw invalidBirthMonth();

    const client = await this.pool.connect();
    const short = signupShortfall(birth, country, now);
    let closeAccount = false;
    try {
      await client.query('BEGIN');
      const current = await client.query<{ birth_year: number | null }>(
        `SELECT birth_year FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [userId],
      );
      const row = current.rows[0];
      if (!row) throw new AppError('USER_NOT_FOUND', 404, 'no such user');
      // Checked before the age, so a second answer can never close an account that already has a birth month.
      if (row.birth_year !== null) {
        throw new AppError('BIRTH_DATE_ALREADY_SET', 409, 'your birth month is already on record');
      }

      if (short) {
        closeAccount = true;
      } else {
        await client.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [
          userId,
          birth.year,
          birth.month,
        ]);
        if (isMinor(birth, now)) await applyMinorDefaults(client, userId, now);
        // Analytics consent below 16 needs a parent, which POST /me/consent asks for; until then it is off. Sensitive tags
        // need consent a person under 16 cannot give alone, so any they claimed go.
        if (isBelowConsentAge(birth, now)) {
          await client.query(`UPDATE users SET analytics_consent = false WHERE id = $1`, [userId]);
          await forgetSensitiveTags(client, userId);
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    if (closeAccount) {
      await this.gdpr.closeNow(userId, 'under_minimum_age');
      throw underMinimumAge(short, { accountClosed: true });
    }
  }

  /**
   * A superadmin corrects an account's birth month, with a reason for the audit trail. The account then goes where that
   * month would have taken it: under 13 it is closed at once, as at sign-up; turning out a minor applies the minor's
   * defaults as a first answer does; and turning out an adult ends parental supervision as an 18th birthday does. The
   * trail keeps both months, except for a closed account, whose month is not kept. A child's profile is its parent's to
   * describe, and a minor cannot look after a teen or a child, so a parent's account is not made a minor's.
   */
  async correct(
    staff: { adminId: string; reason: string; requestId?: string | null },
    userId: string,
    birth: BirthMonth,
    now: Date = new Date(),
  ): Promise<{ birthMonth: BirthMonth | null; accountClosed: boolean }> {
    if (!isPlausibleBirthMonth(birth, now)) throw invalidBirthMonth();
    if (staff.adminId === userId) throw new AppError('SELF_ADJUST', 403, 'an admin cannot correct their own birth month; another superadmin can');
    const entry = { adminId: staff.adminId, action: 'user.birth_month.correct', targetType: 'user', targetId: userId, reason: staff.reason, requestId: staff.requestId ?? null };
    const closing = isBelowMinimumAge(birth, now);
    const was = await inTransaction(this.pool, async (client) => {
      const r = await client.query<{ birth_year: number | null; birth_month: number | null; kind: string; parent: boolean }>(
        `SELECT u.birth_year, u.birth_month, u.kind,
                EXISTS (SELECT 1 FROM parental_links l WHERE l.parent_id = u.id AND l.ended_at IS NULL)
                  OR EXISTS (SELECT 1 FROM child_profiles cp WHERE cp.parent_id = u.id) AS parent
           FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL FOR UPDATE OF u`,
        [userId],
      );
      const row = r.rows[0];
      if (!row) throw new AppError('USER_NOT_FOUND', 404, 'no such user');
      if (row.kind === 'child') throw new AppError('CHILD_PROFILE', 409, 'a child’s profile takes its birth month from its parent');
      const was = row.birth_year !== null && row.birth_month !== null ? { year: row.birth_year, month: row.birth_month } : null;
      if (closing) return was;
      if (isMinor(birth, now) && row.parent) {
        throw new AppError('STILL_A_PARENT', 409, 'this account looks after a teen or a child; that has to end before it can be a minor’s');
      }

      await client.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [userId, birth.year, birth.month]);
      const wasMinor = was !== null && isMinor(was, now);
      if (isMinor(birth, now) && !wasMinor) await applyMinorDefaults(client, userId, now);
      // As for a first answer: below 16, analytics waits for a parent's consent and sensitive tags go. Someone already
      // below 16 keeps what a parent may have agreed to since.
      if (isBelowConsentAge(birth, now) && !(was !== null && isBelowConsentAge(was, now))) {
        await client.query(`UPDATE users SET analytics_consent = false WHERE id = $1`, [userId]);
        await forgetSensitiveTags(client, userId);
      }
      if (!isMinor(birth, now) && wasMinor) await endDueLinks(client, 'teen_id', userId, now);
      await this.audit.record(client, {
        ...entry,
        before: { birthYear: was?.year ?? null, birthMonth: was?.month ?? null },
        after: { birthYear: birth.year, birthMonth: birth.month },
      });
      return was;
    });

    if (!closing) return { birthMonth: { year: birth.year, month: birth.month }, accountClosed: false };
    await this.gdpr.closeNow(userId, 'under_minimum_age');
    await this.audit.record(this.pool, {
      ...entry,
      before: { age: was === null ? 'unknown' : isMinor(was, now) ? 'minor' : 'adult' },
      after: { age: 'under_13', accountClosed: true },
    });
    return { birthMonth: null, accountClosed: true };
  }
}

/**
 * What changes when an existing account turns out to be a minor's: only settings never chosen with an age in mind,
 * since they are defaults from before anyone knew; the minor's own choices stand from here on. Leagues need nothing
 * written (their default follows age) beyond leaving this week's league, joined as an adult. Friend requests others
 * sent them are removed, since a minor cannot receive one; requests they sent stay. Their groups stay, since every
 * group member was put there by someone they chose.
 */
async function applyMinorDefaults(
  executor: Pick<pg.Pool, 'query'>,
  userId: string,
  now: Date,
): Promise<void> {
  await executor.query(
    `UPDATE users SET profile_visibility = 'friends'
      WHERE id = $1 AND profile_visibility IN ('everyone', 'members')`,
    [userId],
  );
  await executor.query(`UPDATE notification_prefs SET streak = NULL, updated_at = now() WHERE user_id = $1`, [
    userId,
  ]);
  await executor.query(
    `DELETE FROM friendships
      WHERE status = 'pending' AND requested_by <> $1 AND (user_lo = $1 OR user_hi = $1)`,
    [userId],
  );
  const leagues = await executor.query<{ taking_part: boolean }>(
    `SELECT ${inLeaguesSql('u')} AS taking_part FROM users u WHERE u.id = $1`,
    [userId],
  );
  if (!leagues.rows[0]?.taking_part) await leaveThisWeek(executor, userId, now);
}
