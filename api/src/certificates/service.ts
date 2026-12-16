/**
 * Road certificates: who has earned one and with which stamp, issuing it, correcting it, and checking a number.
 *
 * Everything is worked out here from the learner's own records, never taken from the app: the road is the course's
 * published lessons, and a lesson counts as finished only for a finish that answered at least half its items right
 * (streaks/streak-logic.ts `countsAsLearningSql`), so tapping through a lesson earns nothing. The stamp is the fewest
 * times any lesson was finished that way, at most three. A certificate is earned once every chapter of the road is out
 * and every lesson on it is finished.
 *
 * A certificate as printed never changes (migration road-certificates): a better stamp, a longer road or a corrected
 * name or language is a new certificate with a new number, and the one it replaces still checks out as genuine, marked
 * as replaced. Staff can withdraw one, after which its holder cannot claim another.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  APP_LOCALE_CODES,
  CERTIFICATE_NAME_CHANGES,
  certificateCodeFrom,
  certificateName,
  certificateTier,
  type AppLocale,
  type CertificateTier,
} from '@kurda/shared';
import { ROAD_COURSE } from '../content/road-seed.js';
import { AppError } from '../plugins/errors.js';
import { filterText } from '../moderation/filter.js';
import { countsAsLearningSql, localDate, safeTimeZone } from '../streaks/streak-logic.js';

type Executor = Pick<pg.Pool, 'query'>;

/** The road as it stands: how many chapters it has, how many are out, and how many lessons are out. */
export interface RoadSize {
  chapters: number;
  chaptersOut: number;
  lessons: number;
  /** every chapter is out, so finishing every lesson finishes the road */
  whole: boolean;
}

/** One certificate, as its holder and the page that checks it see it. */
export interface CertificateView {
  code: string;
  name: string;
  locale: AppLocale;
  tier: CertificateTier;
  chapters: number;
  lessons: number;
  /** `YYYY-MM-DD`, the day the stamp was earned */
  earnedOn: string;
  issuedAt: string;
  status: 'valid' | 'replaced' | 'withdrawn';
}

/** Where a learner stands: the road, how far they are, what they have earned and the certificate they hold. */
export interface CertificateStanding {
  road: RoadSize;
  /** lessons on the road finished (in the way that counts) at least once, twice and three times */
  finished: { once: number; twice: number; thrice: number };
  /** the stamp the road earns them now, null until it earns one */
  earned: CertificateTier | null;
  certificate: CertificateView | null;
  /** claiming now issues a certificate, a first one or a better one */
  canClaim: boolean;
  /** corrections of name or language left on the current certificate */
  correctionsLeft: number;
  /** the name the claim form starts from; a child's profile is always certified under its own name */
  suggestedName: string | null;
  nameFixed: boolean;
}

interface CertificateRow {
  id: string;
  code: string;
  name: string;
  locale: string;
  tier: number;
  chapters: number;
  lessons: number;
  earned_on: string;
  issued_at: Date;
  replaced_by: string | null;
  withdrawn_at: Date | null;
}

const ROW = `id, code, name, locale, tier, chapters, lessons, to_char(earned_on, 'YYYY-MM-DD') AS earned_on, issued_at, replaced_by, withdrawn_at`;

const isLocale = (v: unknown): v is AppLocale => typeof v === 'string' && (APP_LOCALE_CODES as readonly string[]).includes(v);

function view(row: CertificateRow): CertificateView {
  return {
    code: row.code,
    name: row.name,
    locale: isLocale(row.locale) ? row.locale : 'en',
    tier: row.tier as CertificateTier,
    chapters: row.chapters,
    lessons: row.lessons,
    earnedOn: row.earned_on,
    issuedAt: row.issued_at.toISOString(),
    status: row.withdrawn_at ? 'withdrawn' : row.replaced_by ? 'replaced' : 'valid',
  };
}

/**
 * The stamp from how many lessons were finished once, twice and three times, of all the road's lessons. The counts are
 * spread back over the lessons so the stamp itself comes from the one rule the apps also read (`certificateTier`).
 */
export function earnedTier(road: RoadSize, finished: CertificateStanding['finished']): CertificateTier | null {
  if (!road.whole) return null;
  const times = Array.from({ length: road.lessons }, (_, i) => (i < finished.thrice ? 3 : i < finished.twice ? 2 : i < finished.once ? 1 : 0));
  return certificateTier(times);
}

/**
 * Whether a newly earned stamp and road make a better certificate than the one held: never a lesser stamp, and either
 * a better stamp or the same stamp over a longer road.
 */
export function improves(held: { tier: number; lessons: number } | null, earned: CertificateTier | null, road: RoadSize): boolean {
  if (earned === null) return false;
  if (!held) return true;
  return earned > held.tier || (earned === held.tier && road.lessons > held.lessons);
}

/**
 * A child's name as anyone holding a certificate's number sees it: the first name and the initial of the last, so
 * "Rojda Kaya" shows as "Rojda K.". A single name is shown as it is, since it says no more than the short form would.
 */
export function childPublicName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return words[0] ?? '';
  const initial = Array.from(words[words.length - 1]!)[0]!.toLocaleUpperCase();
  return `${words[0]} ${initial}.`;
}

/** A name for a certificate: tidy, readable, and clear of anything the word filter catches. Throws a field error when not. */
export function acceptName(input: string): string {
  const name = certificateName(input);
  if (!name) throw new AppError('INVALID_NAME', 400, 'write your name as it should be printed, 2 to 60 letters, without links or symbols');
  if (filterText(name).flagged) throw new AppError('INVALID_NAME', 400, 'that name cannot be printed on a certificate');
  return name;
}

/** The road's chapters and published lessons; a chapter is out when every lesson place in it has a published lesson. */
export async function roadSize(db: Executor, course: string = ROAD_COURSE): Promise<RoadSize> {
  const { rows } = await db.query<{ chapters: number; held_back: number; lessons: number; places: number }>(
    `WITH places AS (
       SELECT s.unit_id, l.skill_id, l.position, bool_or(l.status = 'published') AS out
         FROM courses c JOIN units u ON u.course_id = c.id JOIN skills s ON s.unit_id = u.id JOIN lessons l ON l.skill_id = s.id
        WHERE c.slug = $1 AND l.status <> 'archived'
        GROUP BY s.unit_id, l.skill_id, l.position)
     SELECT count(DISTINCT unit_id)::int AS chapters, count(DISTINCT unit_id) FILTER (WHERE NOT out)::int AS held_back,
            count(*) FILTER (WHERE out)::int AS lessons, count(*)::int AS places
       FROM places`,
    [course],
  );
  const r = rows[0] ?? { chapters: 0, held_back: 0, lessons: 0, places: 0 };
  return { chapters: r.chapters, chaptersOut: r.chapters - r.held_back, lessons: r.lessons, whole: r.places > 0 && r.lessons === r.places };
}

/** How many of the road's published lessons the learner finished, in the way that counts, at least once, twice and three times. */
export async function roadFinished(db: Executor, userId: string, course: string = ROAD_COURSE): Promise<CertificateStanding['finished']> {
  const { rows } = await db.query<{ once: number; twice: number; thrice: number }>(
    `WITH road AS (
       SELECT DISTINCT l.skill_id, l.position
         FROM courses c JOIN units u ON u.course_id = c.id JOIN skills s ON s.unit_id = u.id JOIN lessons l ON l.skill_id = s.id
        WHERE c.slug = $2 AND l.status = 'published'),
     times AS (
       SELECT l.skill_id, l.position, count(*)::int AS times
         FROM lesson_sessions ls JOIN lessons l ON l.id = ls.lesson_id
         JOIN road r ON r.skill_id = l.skill_id AND r.position = l.position
        WHERE ls.user_id = $1 AND ls.completed_at IS NOT NULL
          AND ${countsAsLearningSql('(SELECT count(*) FROM session_answers a WHERE a.session_id = ls.id AND a.accepted)', 'ls.total_count')}
        GROUP BY l.skill_id, l.position)
     SELECT count(*) FILTER (WHERE t.times >= 1)::int AS once, count(*) FILTER (WHERE t.times >= 2)::int AS twice,
            count(*) FILTER (WHERE t.times >= 3)::int AS thrice
       FROM road r JOIN times t ON t.skill_id = r.skill_id AND t.position = r.position`,
    [userId, course],
  );
  return rows[0] ?? { once: 0, twice: 0, thrice: 0 };
}

/** Whether the learner has finished the whole road, as earns a first certificate; the cheap size is asked first. */
export async function roadDone(db: Executor, userId: string, course: string = ROAD_COURSE): Promise<boolean> {
  const road = await roadSize(db, course);
  if (!road.whole) return false;
  return earnedTier(road, await roadFinished(db, userId, course)) !== null;
}

export class CertificateService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly course: string = ROAD_COURSE,
  ) {}

  async road(db: Executor = this.pool): Promise<RoadSize> {
    return roadSize(db, this.course);
  }

  async finished(userId: string, db: Executor = this.pool): Promise<CertificateStanding['finished']> {
    return roadFinished(db, userId, this.course);
  }

  private async current(userId: string, db: Executor, lock = false): Promise<CertificateRow | null> {
    const { rows } = await db.query<CertificateRow>(
      `SELECT ${ROW} FROM certificates WHERE user_id = $1 AND course = $2 AND replaced_by IS NULL${lock ? ' FOR UPDATE' : ''}`,
      [userId, this.course],
    );
    return rows[0] ?? null;
  }

  private async corrections(userId: string, db: Executor): Promise<number> {
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM certificates WHERE user_id = $1 AND course = $2 AND reason = 'corrected'`, [
      userId,
      this.course,
    ]);
    return rows[0]?.n ?? 0;
  }

  private async person(userId: string, db: Executor): Promise<{ name: string | null; child: boolean; locale: string | null; timezone: string | null }> {
    const { rows } = await db.query<{ display_name: string | null; kind: string; locale: string | null; timezone: string | null }>(
      `SELECT display_name, kind, locale, timezone FROM users WHERE id = $1`,
      [userId],
    );
    const row = rows[0];
    if (!row) throw new AppError('USER_NOT_FOUND', 404, 'user not found');
    return { name: row.display_name ? certificateName(row.display_name) : null, child: row.kind === 'child', locale: row.locale, timezone: row.timezone };
  }

  async standing(userId: string): Promise<CertificateStanding> {
    const [road, finished, row, used, person] = await Promise.all([
      this.road(),
      this.finished(userId),
      this.current(userId, this.pool),
      this.corrections(userId, this.pool),
      this.person(userId, this.pool),
    ]);
    const earned = earnedTier(road, finished);
    const withdrawn = row?.withdrawn_at != null;
    return {
      road,
      finished,
      earned,
      certificate: row ? view(row) : null,
      canClaim: !withdrawn && improves(row, earned, road),
      correctionsLeft: row && !withdrawn ? Math.max(0, CERTIFICATE_NAME_CHANGES - used) : 0,
      suggestedName: row?.name ?? person.name,
      nameFixed: person.child,
    };
  }

  /**
   * Issues the certificate the road has earned: a first one under `name` in `locale`, or a better one carrying the held
   * one's name and language. A claim that would not improve on the held certificate returns it unchanged.
   */
  async claim(userId: string, input: { name?: string; locale?: string }): Promise<{ certificate: CertificateView; issued: boolean }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // one claim per person at a time, so two taps never issue two certificates
      await client.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const held = await this.current(userId, client, true);
      if (held?.withdrawn_at) throw new AppError('CERTIFICATE_WITHDRAWN', 409, 'your certificate was withdrawn; write to support if you think this is a mistake');
      // one connection runs one query at a time
      const road = await this.road(client);
      const finished = await this.finished(userId, client);
      const person = await this.person(userId, client);
      const earned = earnedTier(road, finished);
      if (earned === null) throw new AppError('CERTIFICATE_NOT_EARNED', 409, 'finish every lesson on the road to earn the certificate');
      if (!improves(held, earned, road)) {
        await client.query('ROLLBACK');
        return { certificate: view(held!), issued: false };
      }
      let name: string;
      let locale: AppLocale;
      if (held) {
        name = held.name;
        locale = isLocale(held.locale) ? held.locale : 'en';
      } else {
        if (person.child) {
          if (!person.name) throw new AppError('INVALID_NAME', 400, 'ask a parent to give your profile a name first');
          name = person.name;
        } else {
          if (input.name === undefined) throw new AppError('INVALID_NAME', 400, 'write your name as it should be printed');
          name = acceptName(input.name);
        }
        locale = isLocale(input.locale) ? input.locale : isLocale(person.locale) ? person.locale : 'en';
      }
      const made = await this.insert(client, held, { userId, name, locale, tier: earned, chapters: road.chapters, lessons: road.lessons, reason: 'earned', timezone: person.timezone });
      await client.query('COMMIT');
      return { certificate: view(made), issued: true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Reprints the held certificate with its name or language corrected, under a new number; twice at most. */
  async correct(userId: string, input: { name?: string; locale?: string }): Promise<CertificateView> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const held = await this.current(userId, client, true);
      if (!held) throw new AppError('NO_CERTIFICATE', 404, 'you have no certificate yet');
      if (held.withdrawn_at) throw new AppError('CERTIFICATE_WITHDRAWN', 409, 'your certificate was withdrawn; write to support if you think this is a mistake');
      if ((await this.corrections(userId, client)) >= CERTIFICATE_NAME_CHANGES) {
        throw new AppError('CORRECTIONS_USED', 409, 'this certificate has been corrected as often as it can be');
      }
      const person = await this.person(userId, client);
      let name = held.name;
      if (input.name !== undefined) {
        if (person.child) throw new AppError('NAME_FIXED', 403, 'a child’s certificate carries the name a parent gave the profile');
        name = acceptName(input.name);
      }
      const locale = input.locale === undefined ? held.locale : input.locale;
      if (!isLocale(locale)) throw new AppError('INVALID_LOCALE', 400, 'that language is not offered');
      if (name === held.name && locale === held.locale) {
        await client.query('ROLLBACK');
        return view(held);
      }
      const made = await this.insert(client, held, {
        userId,
        name,
        locale,
        tier: held.tier as CertificateTier,
        chapters: held.chapters,
        lessons: held.lessons,
        reason: 'corrected',
        earnedOn: held.earned_on,
        timezone: person.timezone,
      });
      await client.query('COMMIT');
      return view(made);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * A new row under a fresh number, replacing `held` if there is one; a number already taken (one chance in 2^80) is
   * drawn again. The held row is marked first, since only one row per holder and road may be current.
   */
  private async insert(
    db: Executor,
    held: CertificateRow | null,
    c: {
      userId: string;
      name: string;
      locale: AppLocale;
      tier: CertificateTier;
      chapters: number;
      lessons: number;
      reason: 'earned' | 'corrected';
      earnedOn?: string;
      timezone: string | null;
    },
  ): Promise<CertificateRow> {
    const id = randomUUID();
    if (held) await db.query(`UPDATE certificates SET replaced_by = $2 WHERE id = $1`, [held.id, id]);
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = certificateCodeFrom(randomBytes(10));
      const { rows } = await db.query<CertificateRow>(
        `INSERT INTO certificates (id, code, user_id, course, name, locale, tier, chapters, lessons, reason, earned_on)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::date)
         ON CONFLICT (code) DO NOTHING
         RETURNING ${ROW}`,
        [id, code, c.userId, this.course, c.name, c.locale, c.tier, c.chapters, c.lessons, c.reason, c.earnedOn ?? localDate(new Date(), safeTimeZone(c.timezone))],
      );
      if (rows[0]) return rows[0];
    }
    throw new Error('certificates: could not draw an unused number');
  }

  /**
   * A certificate by its number, for the page that checks it and the PDF anyone with the number can fetch; a withdrawn
   * one says only that. A child profile's certificate shows only the first name and an initial (`childPublicName`).
   */
  async check(code: string): Promise<CertificateView | { code: string; status: 'withdrawn' } | null> {
    const { rows } = await this.pool.query<CertificateRow & { child: boolean }>(
      `SELECT ${ROW}, EXISTS (SELECT 1 FROM users u WHERE u.id = certificates.user_id AND u.kind = 'child') AS child
         FROM certificates WHERE code = $1`,
      [code],
    );
    const row = rows[0];
    if (!row) return null;
    if (row.withdrawn_at) return { code: row.code, status: 'withdrawn' };
    const shown = view(row);
    return row.child ? { ...shown, name: childPublicName(shown.name) } : shown;
  }

  /** Staff: a certificate with its holder, whichever its state. */
  async lookup(code: string): Promise<(CertificateView & { userId: string; withdrawnReason: string | null }) | null> {
    const { rows } = await this.pool.query<CertificateRow & { user_id: string; withdrawn_reason: string | null }>(
      `SELECT ${ROW}, user_id, withdrawn_reason FROM certificates WHERE code = $1`,
      [code],
    );
    const row = rows[0];
    return row ? { ...view(row), userId: row.user_id, withdrawnReason: row.withdrawn_reason } : null;
  }

  /** Staff: withdraws a certificate and every one its holder holds for the course, recording who and why. */
  async withdraw(db: Executor, code: string, by: string, reason: string): Promise<number> {
    const res = await db.query(
      `UPDATE certificates SET withdrawn_at = now(), withdrawn_reason = $3, withdrawn_by = $2
        WHERE withdrawn_at IS NULL
          AND (user_id, course) = (SELECT user_id, course FROM certificates WHERE code = $1)`,
      [code, by, reason],
    );
    return res.rowCount ?? 0;
  }
}
