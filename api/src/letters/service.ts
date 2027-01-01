import type pg from 'pg';
import {
  BIRD_CALLS_PER_DAY,
  BIRD_OUT_DAYS,
  LANDINGS_MAX,
  LETTERS_CHANGED,
  LETTERS_PAGE,
  LETTERS_PER_DAY,
  LETTER_BIRD_GOLD,
  PEN_PALS_MAX,
  SKY_BIRDS_SHOWN,
  VISIT_HOURS,
  DEFAULT_PAPER,
  checkLetterDecor,
  decorErrorCode,
  isLetterBird,
  isMembersBird,
  isPlainDecor,
  letterAgeBand,
  letterBirdOf,
  letterBirdPrice,
  letterProblem,
  letterText,
  stripControlChars,
  LETTER_BIRD_GEWHER,
  type BirdOutResult,
  type LetterAgeBand,
  type LetterDecor,
  type LetterFlight,
  type LetterItem,
  type LetterLanding,
  type LetterPaper,
  type LetterPerson,
  type LetterReturnReason,
  type LetterThread,
  type LetterVisitor,
  type LettersHome,
  type PenPal,
  type VisitorAnswer,
} from '@kurda/shared';
import { askOften, oftenPool } from '../db/often.js';
import { AppError, ShapedError } from '../plugins/errors.js';
import { notBlockedSql } from '../friends/blocked.js';
import { REFUSAL_MESSAGES } from '../moderation/notices.js';
import { uploadRefusal, type PictureReviewService } from '../moderation/pictures-service.js';
import { letterDrawingPng } from './widget-image.js';
import { canonicalPair } from '../friends/pair.js';
import type { Notification } from '../push/service.js';
import { activeRestriction, IN_FORCE_SQL } from '../moderation/sanctions-service.js';
import { availableSql } from '../moderation/availability.js';
import { assertParentalAllowed, switchedOnSql } from '../parental/supervision.js';
import { bestEffort } from '../observability/best-effort.js';
import { inTransaction } from '../moderation/tx.js';
import type { FlaggedMessage } from '../moderation/service.js';
import type { Currency, WalletService } from '../wallet/service.js';
import { letterNoticeText, type LetterNoticeHow } from './notice.js';
import { unseenByOthersSql } from '../users/kind.js';
import { premiumUntilSql } from '../cosmetics/access.js';

/**
 * Letters by bird (shared/src/letters.ts). A bird sent out waits with its letter until somebody calls it to their
 * window (`call`). Answered (`answer`), it carries the answer home and the two are pen pals; sent on (`sendOn`) or
 * left a day, it flies back out and never returns to that window. Pen pals then write in turn, each letter carried by
 * its writer's bird, which waits at the other's window until read.
 *
 * Every letter lands at the window once (`home().landings`) and waits on the sill until read. Landing and reading are
 * stored apart (`landed_at`, `read_at`) because notifications, the widget and the pen pal list open a correspondence
 * directly. Every change pings both people's open windows with an empty `LETTERS_CHANGED`, and they reload.
 *
 * No concurrent actions lose a letter: a call claims its bird in one step; an answer takes both people's locks, so
 * crossing answers take turns and the second joins the correspondence the first opened; a recall waits for a call in
 * flight; and a resend after a lost reply returns the letter already sent (by `Idempotency-Key`, or the same words
 * within minutes). A bird whose writer can no longer be written back to (muted, suspended, closed, or now in another
 * age band) is not called and leaves any window; it comes home by itself after `BIRD_OUT_DAYS`, on a band change, or
 * when its writer's pen pal places fill, and says so once (`returned`). A bird at someone's window holds one of its
 * writer's places, so its answer always has room.
 *
 * Safety is built in: nobody chooses whom they write to (a call brings the longest-waiting bird in the same age band,
 * never from someone written to before or across a block, and only a few calls a day); bands are checked against
 * both birth months at the meeting and every letter after; letters go one at a time in turn, and a goodbye ends it for
 * both; letters and their notes hold no link, address, number or handle (`letterProblem`) and filtered words are
 * masked; a first letter to a stranger carries no drawing; and a chat mute stops letters too, which can be reported
 * like messages.
 *
 * Each member chooses their bird once for free, and after that for Zêr or gems (`chooseBird`); until then it comes
 * from their id.
 */

/** The ledger's name for paying for a new bird. */
export const LETTER_BIRD_REASON = 'letter_bird';

/** How long a resend with the same words counts as the letter already sent: enough for a lost reply, not a real second letter. */
const AGAIN_MINUTES = 10;

/** What the service needs from the app: the word filter and mute, a way to notify about a letter, and the open windows. */
export interface LetterDeps {
  moderation?: {
    filter(text: string): { masked: string; flagged: boolean; hits?: string[] };
    isChatMuted(userId: string): Promise<boolean>;
    recordOffense(userId: string, flagged?: FlaggedMessage): Promise<unknown>;
  };
  /** writes the line into the person's notifications */
  inbox?: { record(userId: string, notification: Notification): Promise<void> };
  /** pushes a line already written (jobs/push-jobs.ts `pushRecorded`) */
  push?: (userId: string, notification: Notification) => Promise<void>;
  /** tells a person's open windows and correspondences that something changed (`LETTERS_CHANGED`) */
  realtime?: { notifyUser(userId: string, event: { type: string }): Promise<void> };
  /** checks a letter's drawing before it is delivered (moderation/pictures-service.ts) */
  pictures?: Pick<PictureReviewService, 'checkDrawing' | 'attachLetter'>;
  log?: { warn(obj: unknown, msg: string): void };
  /** pays for a new bird; without it a bird can be chosen once and not changed */
  wallet?: Pick<WalletService, 'debitWithin' | 'balances'>;
}

/** SQL: the age in whole years of the user behind `alias`, the birth month counted as the younger age (users/age.ts). */
function ageSql(alias: string): string {
  return `(extract(year FROM now() AT TIME ZONE 'UTC')::int - ${alias}.birth_year
    - CASE WHEN extract(month FROM now() AT TIME ZONE 'UTC')::int <= ${alias}.birth_month THEN 1 ELSE 0 END)`;
}

/** SQL twin of `letterAgeBand`: the band of the user behind `alias` now, or NULL. `alias` is a literal from this file. */
export function letterBandSql(alias: string): string {
  return `(CASE WHEN ${alias}.birth_year IS NULL THEN NULL
       WHEN ${ageSql(alias)} < 13 THEN NULL
       WHEN ${ageSql(alias)} < 16 THEN '13-15'
       WHEN ${ageSql(alias)} < 18 THEN '16-17'
       ELSE '18+' END)`;
}

/**
 * SQL: the person behind `alias` is muted from writing to people now, by moderation's column, a chat mute in force or
 * the word filter's escalation (moderation/service.ts). Never NULL.
 */
export const CHAT_MUTED_SQL = (alias: string): string => `(COALESCE(${alias}.muted_until > now(), false)
    OR EXISTS (SELECT 1 FROM sanctions s WHERE s.user_id = ${alias}.id AND s.kind = 'chat_mute' AND ${IN_FORCE_SQL})
    OR EXISTS (SELECT 1 FROM chat_offenses co WHERE co.user_id = ${alias}.id AND (co.perm_muted OR co.muted_until > now())))`;

/**
 * SQL: the person behind `alias` can write and be written back to now: an open account not being closed (signing in
 * within the grace period reopens their letters), not banned, not a guest or a child's profile, not muted.
 */
const CAN_WRITE_SQL = (alias: string): string =>
  `(${alias}.deleted_at IS NULL AND ${alias}.deletion_requested_at IS NULL AND ${availableSql(alias)} AND NOT ${unseenByOthersSql(alias)} AND NOT ${CHAT_MUTED_SQL(alias)})`;

/**
 * SQL: the person behind `alias` may meet new pen pals. From 13 to 15 that takes a linked parent who left letters on,
 * so someone looks over who a young teen meets; pen pals they have already go on either way.
 */
const MEETS_NEW_SQL = (alias: string): string => `(${letterBandSql(alias)} IS DISTINCT FROM '13-15' OR ${switchedOnSql(`${alias}.id`, 'letters')})`;

/** 403 LETTERS_NEED_PARENT: someone from 13 to 15 without a linked parent who allows letters meets no new pen pals. */
const needsParent = (): AppError => new AppError('LETTERS_NEED_PARENT', 403, 'from 13 to 15, new pen pals need a linked parent who allows letters');

/**
 * SQL: a visit of letter `l` that can go on: its writer `w` and reader `r` can both write, both are still in the
 * band it was written in, and both may still meet new pen pals. `flyOn` closes every open visit where this fails.
 */
const VISIT_GOES_ON_SQL = (w: string, r: string, l: string): string =>
  `(${CAN_WRITE_SQL(w)} AND ${CAN_WRITE_SQL(r)}
    AND ${letterBandSql(w)} IS NOT DISTINCT FROM ${l}.age_band AND ${letterBandSql(r)} IS NOT DISTINCT FROM ${l}.age_band
    AND ${MEETS_NEW_SQL(w)} AND ${MEETS_NEW_SQL(r)})`;

/**
 * SQL: the flying letter `l` of `u` can be called by nobody any more: out past the days in `days`, its writer in another
 * band since, or their pen pal places full. At a window it is not.
 */
const COMES_HOME_SQL = (l: string, u: string, days: string): string =>
  `((${l}.created_at < now() - make_interval(days => ${days})
     OR ${l}.age_band IS DISTINCT FROM ${letterBandSql(u)}
     OR (SELECT count(*) FROM letter_threads t WHERE t.ended_at IS NULL AND (t.user_lo = ${l}.sender_id OR t.user_hi = ${l}.sender_id)) >= ${PEN_PALS_MAX})
    AND NOT EXISTS (SELECT 1 FROM letter_visits hv WHERE hv.letter_id = ${l}.id AND hv.ended_at IS NULL))`;

/** How often reading the letters page also ends the overdue visits at everyone else's windows. */
const SWEEP_MS = 60_000;

/** 404 NO_VISITOR, as an answer and its precheck both refuse it. */
const noVisitor = (): AppError => new AppError('NO_VISITOR', 404, 'no bird is waiting at your window');

interface MeRow {
  id: string;
  birth_year: number | null;
  birth_month: number | null;
  name: string;
}

interface LetterRow {
  id: string;
  sender_id: string;
  body: string;
  decor: LetterDecor | null;
  status: string;
  created_at: Date;
  read_at: Date | null;
}

/** The columns a `LetterRow` is read from, for a letter `l` (or the table itself when `alias` is empty). */
/** SQL: how many correspondences the person `$1` has open. */
const OPEN_THREADS_SQL = `SELECT count(*)::int FROM letter_threads WHERE ended_at IS NULL AND (user_lo = $1 OR user_hi = $1)`;

/** SQL: birds `$1` called today, against `BIRD_CALLS_PER_DAY`; one its writer recalled within a minute of arriving does not count. */
const CALLS_TODAY_SQL = `SELECT count(*)::int FROM letter_visits
  WHERE visitor_id = $1 AND called_at > now() - interval '1 day'
    AND NOT COALESCE(outcome = 'recalled' AND ended_at < called_at + interval '1 minute', false)`;

const LETTER_COLUMNS = (alias = ''): string => ['id', 'sender_id', 'body', 'decor', 'status', 'created_at', 'read_at'].map((c) => (alias ? `${alias}.${c}` : c)).join(', ');

const toItem = (row: LetterRow, me: string): LetterItem => ({
  id: row.id,
  mine: row.sender_id === me,
  // A letter moderation took down shows a notice in the app's words, its drawing and notes gone too.
  body: row.status === 'removed' ? '' : row.body,
  decor: row.status === 'removed' ? null : row.decor,
  removed: row.status === 'removed',
  sentAt: row.created_at.toISOString(),
  readAt: row.read_at ? row.read_at.toISOString() : null,
  // only its writer is ever shown a letter whose drawing a person is checking
  ...(row.status === 'held' ? { review: 'held' as const } : {}),
});

/** A letter as it will be sent: its words, and its paper, drawing and notes (null for the default paper with nothing on it). */
interface Written {
  text: string;
  decor: LetterDecor | null;
  /** the paper chosen, to open the composer on next time; null when the app sent none */
  paper: LetterPaper | null;
  /** the listed words the filter found in its words or notes; null when it found none */
  flagged: string[] | null;
}

/** The key a letter is stored under: the app's key prefixed by the letter's kind, so it never matches another kind. */
const keyed = (kind: 'out' | 'answer' | 'reply', key?: string | null): string | null => (key ? `${kind}:${key}` : null);

/** Somebody as the letters show them: the bird they chose, or the one their id gives them until they choose. */
export const personOf = (id: string, name: string, bird: number | null): LetterPerson => ({ id, name, bird: isLetterBird(bird) ? bird : letterBirdOf(id) });

/** SQL: whether the user behind `alias` is a Hevalo+ member now, and so shows the golden bird. */
const MEMBER_SQL = (alias: string): string => `coalesce(${premiumUntilSql(alias)} > now(), false)`;

/**
 * SQL: the bird the user behind `alias` chose, or NULL before they choose one. The golden bird shows only while they are
 * a member; after that the bird under it does, until the hourly take-off puts it back (cosmetics/royal-take-off.ts).
 * `alias` is a literal from this file.
 */
export const BIRD_SQL = (alias: string): string =>
  `(SELECT CASE WHEN lb.bird = ${LETTER_BIRD_GOLD} AND NOT ${MEMBER_SQL(alias)} THEN lb.bird_before ELSE lb.bird END
      FROM letter_birds lb WHERE lb.user_id = ${alias}.id)`;

/** A stored bird as everyone sees it: `shown` null before one is chosen, and the golden bird off once membership ends. */
function birdAsSeen(row: { bird: number; before: number | null } | undefined, member: boolean): { shown: number | null; before: number | null } {
  if (!row) return { shown: null, before: null };
  if (isMembersBird(row.bird) && !member) return { shown: row.before, before: null };
  return { shown: row.bird, before: isMembersBird(row.bird) ? row.before : null };
}

/**
 * SQL: the birds person `$1` in band `$2` could call: out under `BIRD_OUT_DAYS`, from a writer in the band now and
 * when sent, who can be written back to and may meet new pen pals, no block either way, no earlier correspondence
 * between them, room for a pen pal, at nobody's window and never at this one before. `l` is the letter and `u` its writer.
 */
const CALLABLE_SQL = `FROM letters l JOIN users u ON u.id = l.sender_id
   WHERE l.status = 'flying' AND l.age_band = $2 AND l.sender_id <> $1::uuid
     AND l.created_at > now() - make_interval(days => ${BIRD_OUT_DAYS})
     AND ${CAN_WRITE_SQL('u')}
     AND ${letterBandSql('u')} = $2 AND ${MEETS_NEW_SQL('u')}
     AND ${notBlockedSql('l.sender_id', '$1::uuid')}
     AND NOT EXISTS (SELECT 1 FROM letter_threads t WHERE t.user_lo = least(l.sender_id, $1::uuid) AND t.user_hi = greatest(l.sender_id, $1::uuid))
     AND (SELECT count(*) FROM letter_threads t WHERE t.ended_at IS NULL AND (t.user_lo = l.sender_id OR t.user_hi = l.sender_id)) < ${PEN_PALS_MAX}
     AND NOT EXISTS (SELECT 1 FROM letter_visits v WHERE v.letter_id = l.id AND (v.ended_at IS NULL OR v.visitor_id = $1::uuid))`;

/** A bird at somebody's window as the apps are told of it: whose, its letter, and when it came and flies on. */
const visitorItem = (row: LetterRow & { called_at: Date; name: string; bird: number | null }, me: string): LetterVisitor => ({
  person: personOf(row.sender_id, row.name, row.bird),
  letter: toItem(row, me),
  since: row.called_at.toISOString(),
  leavesAt: new Date(row.called_at.getTime() + VISIT_HOURS * 3_600_000).toISOString(),
});

/**
 * SQL: it is `me`'s turn in correspondence `thread`: the other has written and nothing of mine was delivered after
 * their last letter. The two letters crossing at a meeting are delivered together, so either may answer first; then
 * it alternates. `thread` and `me` are SQL literals, never input.
 */
export const YOUR_TURN_SQL = (thread: string, me: string): string => `(
  EXISTS (SELECT 1 FROM letters written WHERE written.thread_id = ${thread} AND written.sender_id <> ${me} AND written.status IN ('delivered','removed'))
  AND NOT EXISTS (
    SELECT 1 FROM letters mine WHERE mine.thread_id = ${thread} AND mine.sender_id = ${me} AND mine.status IN ('delivered','removed','held')
       AND mine.delivered_at > (SELECT max(theirs.delivered_at) FROM letters theirs WHERE theirs.thread_id = ${thread} AND theirs.sender_id <> ${me} AND theirs.status IN ('delivered','removed'))))`;

/** The name a pen pal is shown by: their display name, or their username. */
export const NAME_SQL = (alias: string): string => `COALESCE(NULLIF(btrim(${alias}.display_name), ''), ${alias}.username)`;

/** A refusal decided inside a transaction whose changes must still stand (such as a closed visit), thrown after COMMIT. */
type Refusal = AppError | null;

export class LetterService {
  /** When the overdue visits were last ended by somebody reading their letters page here (`settle`). */
  private sweptAt = 0;

  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: LetterDeps = {},
  ) {}

  /** The writer's birth month and name. Deleted, banned or guest accounts write nothing; an expired suspension writes again. */
  private async me(db: Pick<pg.Pool, 'query'>, userId: string): Promise<MeRow> {
    const r = await db.query<MeRow>(
      `SELECT u.id, u.birth_year, u.birth_month, ${NAME_SQL('u')} AS name
         FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL AND ${availableSql('u')} AND NOT u.guest`,
      [userId],
    );
    const row = r.rows[0];
    if (!row) throw new AppError('NOT_FOUND', 404, 'account not found');
    return row;
  }

  private bandOf(me: MeRow): LetterAgeBand {
    const band = me.birth_year !== null && me.birth_month !== null ? letterAgeBand({ year: me.birth_year, month: me.birth_month }) : null;
    if (!band) throw new AppError('BIRTH_MONTH_REQUIRED', 403, 'letters need your birth month');
    return band;
  }

  /** Whether this person in `band` may meet new pen pals now (`MEETS_NEW_SQL`); asked only from 13 to 15. */
  private async meetsNew(db: Pick<pg.Pool, 'query'>, userId: string, band: LetterAgeBand): Promise<boolean> {
    if (band !== '13-15') return true;
    const r = await db.query<{ yes: boolean }>(`SELECT ${switchedOnSql('$1::uuid', 'letters')} AS yes`, [userId]);
    return r.rows[0]?.yes === true;
  }

  /** Takes these people's letters locks in a fixed order so two-person transactions never deadlock; solo actions lock only their own. */
  private async lockLetters(db: Pick<pg.Pool, 'query'>, people: string[]): Promise<void> {
    for (const id of [...new Set(people)].sort()) {
      await db.query(`SELECT pg_advisory_xact_lock(hashtext('letters:' || $1::text))`, [id]);
    }
  }

  /**
   * Pings these people's open windows after a commit. The ping carries nothing, so no block check is needed; a lost
   * ping only means the window catches up next time.
   */
  private ping(...people: Array<string | null | undefined>): void {
    const realtime = this.deps.realtime;
    if (!realtime) return;
    for (const id of new Set(people.filter((p): p is string => !!p))) {
      void realtime.notifyUser(id, { type: LETTERS_CHANGED }).catch((err: unknown) => this.deps.log?.warn({ err }, 'letters ping not sent'));
    }
  }

  /**
   * A letter as it will be sent: control characters removed, Kurdish letters normalized, refused for a link or contact
   * detail, filtered words masked. Decor is checked as the apps check it (`checkLetterDecor`, `strokes: false` for a
   * first letter), and notes follow the words' rules; words and notes are read together so a number split between them
   * is still found. A muted writer is refused here too. A flagged letter is counted against its writer once it is sent
   * (`flag`), not here, since it may yet be refused.
   */
  private async cleaned(me: string, raw: string, rawDecor: unknown, opts: { strokes: boolean }): Promise<Written> {
    const text = letterText(stripControlChars(raw));
    const problem = letterProblem(text);
    if (problem) throw new AppError(`LETTER_${problem.toUpperCase()}`, 422, `the letter cannot be sent: ${problem}`);
    let decor: LetterDecor | null = null;
    if (rawDecor !== undefined && rawDecor !== null) {
      const checked = checkLetterDecor(rawDecor, opts);
      if (!checked.ok) throw new AppError(decorErrorCode(checked.problem), 422, `the letter's paper cannot be sent: ${checked.problem}`);
      decor = checked.value;
      const together = letterProblem(`${text} ${decor.notes.map((n) => n.text).join(' ')}`);
      if (together === 'contact' || together === 'link') throw new AppError(`LETTER_${together.toUpperCase()}`, 422, `the letter cannot be sent: ${together}`);
    }
    const paper = decor ? decor.paper : null;
    const moderation = this.deps.moderation;
    if (moderation) {
      if (await moderation.isChatMuted(me)) throw new AppError('CHAT_MUTED', 403, 'you are muted from writing to people');
      const filtered = moderation.filter(text);
      let flagged = filtered.flagged;
      const words = new Set(filtered.hits ?? []);
      const notes = (decor?.notes ?? []).map((n) => {
        const f = moderation.filter(n.text);
        flagged ||= f.flagged;
        for (const w of f.hits ?? []) words.add(w);
        return { ...n, text: f.masked };
      });
      if (decor) decor = { ...decor, notes };
      return { text: filtered.masked, decor: decor && !isPlainDecor(decor) ? decor : null, paper, flagged: flagged ? [...words] : null };
    }
    return { text, decor: decor && !isPlainDecor(decor) ? decor : null, paper, flagged: null };
  }

  /** A sent letter the filter flagged: counted against its writer, and put before a moderator with the words that matched. */
  private flag(userId: string, letterId: string, written: Written): void {
    if (!written.flagged || !this.deps.moderation) return;
    void this.deps.moderation
      .recordOffense(userId, { targetType: 'letter', id: letterId, words: written.flagged })
      .catch(bestEffort(this.deps.log, 'flagged letter not recorded', { userId, letterId }));
  }

  /**
   * Whether a letter has a drawing to check. The check is the costly part of sending one, so `answer` and `reply` first
   * ask, read-only, whether the letter would be refused anyway.
   */
  private drawingToCheck(decor: LetterDecor | null): decor is LetterDecor {
    return decor !== null && decor.strokes.length > 0 && !!this.deps.pictures;
  }

  /**
   * A letter's drawing checked before it is delivered: the key of the picture a person must check first, or null when
   * it is clear or there is none. A child-safety hit refuses the letter (422 IMAGE_REJECTED, nothing to ask about).
   */
  private async checkDrawing(userId: string, decor: LetterDecor | null, words: string): Promise<string | null> {
    const pictures = this.deps.pictures;
    if (!this.drawingToCheck(decor) || !pictures) return null;
    const checked = await pictures.checkDrawing(userId, await letterDrawingPng(decor), words);
    if (checked.state === 'refused') {
      throw new ShapedError('IMAGE_REJECTED', 422, REFUSAL_MESSAGES.other, { ...uploadRefusal('other', null) });
    }
    if (checked.state === 'limited') {
      throw new AppError('RATE_LIMITED', 429, 'you have sent as many drawings as can be checked today', { retryAfterSec: checked.retryAfterSec });
    }
    return checked.state === 'held' ? checked.key : null;
  }

  /**
   * Letters a person approved after their drawing waited: their readers are told now, by the same notification and push
   * any letter brings, once each (the claim on `released_at` is one statement, so two sweeps never tell twice).
   */
  async announceReleased(limit = 100): Promise<number> {
    const claimed = await this.pool.query<{ id: string; sender_id: string; recipient_id: string; thread_id: string; name: string; answer: boolean }>(
      `WITH due AS (
         SELECT id FROM letters WHERE released_at IS NOT NULL AND status = 'delivered' ORDER BY released_at LIMIT $1 FOR UPDATE SKIP LOCKED
       )
       UPDATE letters l SET released_at = NULL FROM due, users u
        WHERE l.id = due.id AND u.id = l.sender_id AND l.recipient_id IS NOT NULL AND l.thread_id IS NOT NULL
        RETURNING l.id, l.sender_id, l.recipient_id, l.thread_id, ${NAME_SQL('u')} AS name,
                  EXISTS (SELECT 1 FROM letter_visits v WHERE v.answer_id = l.id) AS answer`,
      [limit],
    );
    for (const letter of claimed.rows) {
      this.ping(letter.sender_id, letter.recipient_id);
      // an answer flies home to the one who wrote first; a letter in a correspondence comes to its reader's window
      await this.tell(letter.recipient_id, letter.thread_id, letter.sender_id, letter.name, letter.answer ? 'home' : 'window', letter.id);
    }
    return claimed.rows.length;
  }

  /** Remembers the paper somebody wrote on, so the composer opens on it next time. */
  private async rememberPaper(db: Pick<pg.Pool, 'query'>, me: string, paper: LetterPaper | null): Promise<void> {
    if (!paper) return;
    await db.query(
      `INSERT INTO letter_prefs (user_id, paper) VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET paper = EXCLUDED.paper, updated_at = now()`,
      [me, JSON.stringify({ style: paper.style, tone: paper.tone, ink: paper.ink })],
    );
  }

  /** The paper somebody last wrote on, or the default. */
  private async paperOf(me: string): Promise<LetterPaper> {
    const r = await this.pool.query<{ paper: LetterPaper }>(`SELECT paper FROM letter_prefs WHERE user_id = $1`, [me]);
    const p = r.rows[0]?.paper;
    const known = p && checkLetterDecor({ paper: p }, { strokes: false }).ok;
    return known ? { style: p.style, tone: p.tone, ink: p.ink } : DEFAULT_PAPER;
  }

  /**
   * Letters sent in the last day, refused past the daily number. A recalled letter was not sent and does not count. A
   * bird at this person's window holds a place for its answer, so other letters cannot use it up; the answer itself
   * (`answering`) takes that place.
   */
  private async withinDay(db: Pick<pg.Pool, 'query'>, me: string, opts: { answering?: boolean } = {}): Promise<void> {
    const r = await db.query<{ n: number }>(
      `SELECT (SELECT count(*) FROM letters WHERE sender_id = $1 AND created_at > now() - interval '1 day' AND status <> 'recalled')::int
            + (CASE WHEN $2::boolean THEN 0 ELSE (SELECT count(*) FROM letter_visits
                 WHERE visitor_id = $1 AND ended_at IS NULL AND called_at > now() - make_interval(hours => $3)) END)::int AS n`,
      [me, opts.answering === true, VISIT_HOURS],
    );
    if ((r.rows[0]?.n ?? 0) >= LETTERS_PER_DAY) throw new AppError('LETTERS_TODAY', 429, 'that is enough letters for today');
  }

  /**
   * Brings home a bird of this person's that nobody can call any more: out past `BIRD_OUT_DAYS`, its writer in another
   * band since, or their pen pal places full. One at a window stays until that visit ends. It records why
   * (`recalled_why`) and waits to be shown home. Its bird row is locked first, waiting for a call in flight to commit,
   * so that call's visit is seen and the bird stays.
   */
  private async comeHome(db: Pick<pg.Pool, 'query'>, me: string): Promise<void> {
    const flying = await db.query<{ id: string }>(`SELECT id FROM letters WHERE sender_id = $1 AND status = 'flying' FOR UPDATE`, [me]);
    const bird = flying.rows[0];
    if (!bird) return;
    await db.query(
      `UPDATE letters l SET status = 'recalled', recalled_at = now(),
              recalled_why = CASE WHEN l.created_at < now() - make_interval(days => $2) THEN 'unanswered'
                                  WHEN l.age_band IS DISTINCT FROM ${letterBandSql('u')} THEN 'band'
                                  ELSE 'full' END
         FROM users u
        WHERE l.id = $1 AND u.id = l.sender_id AND l.status = 'flying' AND ${COMES_HOME_SQL('l', 'u', '$2')}`,
      [bird.id, BIRD_OUT_DAYS],
    );
  }

  /** Ends the correspondences of this person that a block now stands across. */
  private async endBlocked(db: Pick<pg.Pool, 'query'>, me: string): Promise<void> {
    await db.query(
      `UPDATE letter_threads t SET ended_at = now()
        WHERE t.ended_at IS NULL AND (t.user_lo = $1 OR t.user_hi = $1)
          AND NOT ${notBlockedSql('t.user_lo', 't.user_hi')}`,
      [me],
    );
  }

  /** How many correspondences somebody has open. */
  private async countOpen(db: Pick<pg.Pool, 'query'>, me: string): Promise<number> {
    const r = await db.query<{ n: number }>(`SELECT (${OPEN_THREADS_SQL}) AS n`, [me]);
    return r.rows[0]?.n ?? 0;
  }

  /** Correspondences somebody has open, closing any a block now stands across. */
  private async openThreads(db: Pick<pg.Pool, 'query'>, me: string): Promise<number> {
    await this.endBlocked(db, me);
    return this.countOpen(db, me);
  }

  /**
   * Pen pal places this person has taken: open correspondences, plus one while their bird is at someone's window,
   * since its answer will open one. Not counted for the window of `withWhom`, whose correspondence it would be.
   */
  private async placesTaken(db: Pick<pg.Pool, 'query'>, me: string, withWhom?: string): Promise<number> {
    const visiting = await db.query(
      `SELECT 1 FROM letters l JOIN letter_visits v ON v.letter_id = l.id AND v.ended_at IS NULL
        WHERE l.sender_id = $1 AND l.status = 'flying' AND v.visitor_id IS DISTINCT FROM $2::uuid`,
      [me, withWhom ?? null],
    );
    return (await this.openThreads(db, me)) + (visiting.rowCount ? 1 : 0);
  }

  /**
   * Ends overdue visits at every window at once (few are running, found by index): a bird waits `VISIT_HOURS` for its
   * answer, then flies back out; and a visit neither side can continue (an account closed, suspended or muted, or a band
   * change) closes now, so the bird goes back out or home instead of sitting on a sill.
   */
  private async flyOn(db: Pick<pg.Pool, 'query'>): Promise<void> {
    await db.query(
      `UPDATE letter_visits SET ended_at = now(), outcome = 'flew_on'
        WHERE ended_at IS NULL AND called_at < now() - make_interval(hours => $1)`,
      [VISIT_HOURS],
    );
    await db.query(
      `UPDATE letter_visits v SET ended_at = now(), outcome = 'closed'
         FROM letters l, users w, users r
        WHERE v.ended_at IS NULL AND l.id = v.letter_id AND w.id = l.sender_id AND r.id = v.visitor_id
          AND NOT ${VISIT_GOES_ON_SQL('w', 'r', 'l')}`,
    );
  }

  /** Closes visits to or from this person that cannot go on (letter removed or recalled, or a block), and the bird leaves. */
  private async settleVisits(db: Pick<pg.Pool, 'query'>, me: string): Promise<void> {
    await db.query(
      `UPDATE letter_visits v SET ended_at = now(), outcome = 'closed'
         FROM letters l
        WHERE v.ended_at IS NULL AND l.id = v.letter_id AND (v.visitor_id = $1 OR l.sender_id = $1)
          AND (l.status <> 'flying' OR NOT ${notBlockedSql('l.sender_id', 'v.visitor_id')})`,
      [me],
    );
  }

  /**
   * Settles what time and others have changed since this person last looked. Most looks find nothing, so one read asks
   * first whether anything of theirs is due; the other windows are gone through at most once in `SWEEP_MS`, so that a
   * bird overdue there is out again for the next to call.
   */
  private async settle(me: string): Promise<void> {
    const due = await askOften<{ due: boolean }>(
      this.pool,
      `SELECT EXISTS (
                SELECT 1 FROM letter_visits v JOIN letters l ON l.id = v.letter_id JOIN users w ON w.id = l.sender_id JOIN users r ON r.id = v.visitor_id
                 WHERE v.ended_at IS NULL AND (v.visitor_id = $1 OR l.sender_id = $1)
                   AND (v.called_at < now() - make_interval(hours => $2) OR l.status <> 'flying'
                        OR NOT ${notBlockedSql('l.sender_id', 'v.visitor_id')} OR NOT ${VISIT_GOES_ON_SQL('w', 'r', 'l')}))
           OR EXISTS (
                SELECT 1 FROM letter_threads t
                 WHERE t.ended_at IS NULL AND (t.user_lo = $1 OR t.user_hi = $1) AND NOT ${notBlockedSql('t.user_lo', 't.user_hi')})
           OR EXISTS (
                SELECT 1 FROM letters l JOIN users u ON u.id = l.sender_id
                 WHERE l.sender_id = $1 AND l.status = 'flying' AND ${COMES_HOME_SQL('l', 'u', '$3')}) AS due`,
      [me, VISIT_HOURS, BIRD_OUT_DAYS],
    );
    const mine = due.rows[0]?.due === true;
    if (mine || Date.now() - this.sweptAt >= SWEEP_MS) {
      this.sweptAt = Date.now();
      await this.flyOn(this.pool);
    }
    if (!mine) return;
    await this.settleVisits(this.pool, me);
    await this.endBlocked(this.pool, me);
    await inTransaction(this.pool, (c) => this.comeHome(c, me));
  }

  private async callsToday(db: Pick<pg.Pool, 'query'>, me: string): Promise<number> {
    const r = await db.query<{ n: number }>(`SELECT (${CALLS_TODAY_SQL}) AS n`, [me]);
    return r.rows[0]?.n ?? 0;
  }

  /** The bird visiting this person's window, with its letter and whose it is, or null. */
  private async visitorOf(db: Pick<pg.Pool, 'query'>, me: string): Promise<LetterVisitor | null> {
    const r = await db.query<LetterRow & { called_at: Date; name: string; bird: number | null }>(
      `SELECT ${LETTER_COLUMNS('l')}, v.called_at, ${NAME_SQL('u')} AS name, ${BIRD_SQL('u')} AS bird
         FROM letter_visits v JOIN letters l ON l.id = v.letter_id JOIN users u ON u.id = l.sender_id
        WHERE v.visitor_id = $1 AND v.ended_at IS NULL AND l.status = 'flying'`,
      [me],
    );
    const row = r.rows[0];
    return row ? visitorItem(row, me) : null;
  }

  /** Runs `fn` on one read-only snapshot, so everything it reads agrees. */
  private async snapshot<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await oftenPool(this.pool).connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * The letters page: your bird and where it is, a bird at your window, the birds out, every letter still to land, and
   * your pen pals, most recently written first. Changes due to time and others are settled first, then everything is
   * read in one snapshot so it agrees. `legacyWindow` serves builds from before `landings`, which show only
   * `homecoming` or `arrival`: the one letter they show is counted as landed here, or every letter read in the
   * correspondence would land again on each visit. Remove it once no such build is supported.
   */
  async home(userId: string, opts: { legacyWindow?: boolean } = {}): Promise<LettersHome> {
    const [me, restriction, muted] = await Promise.all([
      this.me(this.pool, userId),
      activeRestriction(this.pool, userId, 'chat'),
      this.deps.moderation?.isChatMuted(userId),
    ]);
    const band = me.birth_year !== null && me.birth_month !== null ? letterAgeBand({ year: me.birth_year, month: me.birth_month }) : null;
    const restricted = restriction !== null || muted === true;
    // their own pen pals stay, but no bird out there is theirs to call
    const meetsNew = band !== null && (await this.meetsNew(this.pool, userId, band));
    await this.settle(userId);
    const read = this.snapshot(async (db) => {
      // The clock and every single figure of the page in one read: the bird chosen, the correspondences open, the calls
      // made today, your bird out, and your bird home by itself, nobody having answered it, not yet seen at the window.
      const figures = await askOften<{
        now: Date;
        chosen: number | null;
        before: number | null;
        member: boolean;
        open: number;
        calls: number;
        out_since: Date | null;
        out_called: Date | null;
        returned_id: string | null;
        returned_at: Date | null;
        returned_why: LetterReturnReason | null;
      }>(
        db,
        `SELECT now() AS now,
                (SELECT bird FROM letter_birds WHERE user_id = $1) AS chosen,
                (SELECT bird_before FROM letter_birds WHERE user_id = $1) AS before,
                (SELECT ${MEMBER_SQL('me')} FROM users me WHERE me.id = $1) AS member,
                (${OPEN_THREADS_SQL}) AS open,
                (${CALLS_TODAY_SQL}) AS calls,
                out.created_at AS out_since, out.called_at AS out_called,
                ret.id AS returned_id, ret.recalled_at AS returned_at, ret.recalled_why AS returned_why
           FROM (SELECT 1) AS one
           LEFT JOIN LATERAL (
             SELECT l.created_at, v.called_at
               FROM letters l LEFT JOIN letter_visits v ON v.letter_id = l.id AND v.ended_at IS NULL
              WHERE l.sender_id = $1 AND l.status = 'flying'
              LIMIT 1) out ON true
           LEFT JOIN LATERAL (
             SELECT id, recalled_at, recalled_why FROM letters
              WHERE sender_id = $1 AND status = 'recalled' AND landed_at IS NULL AND recalled_why IN ('unanswered','band','full')
              ORDER BY recalled_at DESC LIMIT 1) ret ON true`,
        [userId],
      );
      const f = figures.rows[0]!;
      const pals = await askOften<{ id: string; other: string; name: string; bird: number | null; last_letter_at: Date; your_turn: boolean; unread: number }>(
        db,
        `SELECT t.id, o.id AS other, ${NAME_SQL('o')} AS name, ${BIRD_SQL('o')} AS bird, t.last_letter_at,
                ${YOUR_TURN_SQL('t.id', '$1::uuid')} AS your_turn,
                (SELECT count(*)::int FROM letters l WHERE l.thread_id = t.id AND l.recipient_id = $1 AND l.status = 'delivered' AND l.read_at IS NULL) AS unread
           FROM letter_threads t
           JOIN users o ON o.id = CASE WHEN t.user_lo = $1 THEN t.user_hi ELSE t.user_lo END
          WHERE t.ended_at IS NULL AND (t.user_lo = $1 OR t.user_hi = $1) AND o.deleted_at IS NULL
          ORDER BY t.last_letter_at DESC`,
        [userId],
      );
      // the birds out there this person could call, the next to come first
      const sky = band && meetsNew
        ? await askOften<{ sender_id: string; bird: number | null; total: number }>(
            db,
            `SELECT l.sender_id, ${BIRD_SQL('u')} AS bird, count(*) OVER ()::int AS total
               ${CALLABLE_SQL}
              ORDER BY l.created_at, l.id
              LIMIT ${SKY_BIRDS_SHOWN}`,
            [userId, band],
          )
        : null;
      // Every letter at this window not yet landed or read, oldest first: your bird home with an answer (`home`), or a pen
      // pal's bird with their next letter. Read and answered, it is done.
      const landings = await askOften<{
        id: string;
        thread_id: string;
        delivered_at: Date;
        read: boolean;
        landed: boolean;
        other: string;
        name: string;
        bird: number | null;
        home: boolean;
      }>(
        db,
        `SELECT l.id, l.thread_id, l.delivered_at, l.read_at IS NOT NULL AS read, l.landed_at IS NOT NULL AS landed,
                o.id AS other, ${NAME_SQL('o')} AS name, ${BIRD_SQL('o')} AS bird,
                EXISTS (SELECT 1 FROM letter_visits v JOIN letters mine ON mine.id = v.letter_id AND mine.sender_id = $1
                         WHERE v.answer_id = l.id AND v.outcome = 'answered') AS home
           FROM letters l
           JOIN letter_threads t ON t.id = l.thread_id AND t.ended_at IS NULL
           JOIN users o ON o.id = l.sender_id AND o.deleted_at IS NULL
          WHERE l.recipient_id = $1 AND l.status = 'delivered' AND (l.read_at IS NULL OR l.landed_at IS NULL)
            AND NOT (l.read_at IS NOT NULL AND EXISTS (
                  SELECT 1 FROM letters r WHERE r.thread_id = l.thread_id AND r.sender_id = $1
                     AND r.status IN ('delivered','removed') AND r.delivered_at > l.delivered_at))
          ORDER BY l.delivered_at, l.id
          LIMIT ${LANDINGS_MAX}`,
        [userId],
      );
      const mine = birdAsSeen(f.chosen === null ? undefined : { bird: f.chosen, before: f.before }, f.member);
      return {
        now: f.now,
        chosen: mine.shown,
        birdChosen: mine.shown !== null,
        birdBefore: mine.before,
        member: f.member,
        open: f.open,
        out: f.out_since ? { created_at: f.out_since, called_at: f.out_called } : null,
        pals: pals.rows,
        sky: sky?.rows ?? [],
        landings: landings.rows,
        returned: f.returned_id ? { id: f.returned_id, recalled_at: f.returned_at!, recalled_why: f.returned_why! } : null,
        visitor: await this.visitorOf(db, userId),
        calls: f.calls,
      };
    });
    // the purse and the paper do not change with the letters, so they are read alongside
    const [seen, balances, paper] = await Promise.all([read, this.deps.wallet?.balances(userId), this.paperOf(userId)]);

    const penPals: PenPal[] = seen.pals.map((p) => ({
      threadId: p.id,
      person: personOf(p.other, p.name, p.bird),
      lastLetterAt: p.last_letter_at.toISOString(),
      yourTurn: p.your_turn,
      unread: p.unread,
    }));
    const landings: LetterLanding[] = seen.landings.map((l) => ({
      letterId: l.id,
      threadId: l.thread_id,
      person: personOf(l.other, l.name, l.bird),
      how: l.home ? 'home' : 'window',
      landed: l.landed,
      read: l.read,
      deliveredAt: l.delivered_at.toISOString(),
    }));
    const out = seen.out
      ? {
          since: seen.out.created_at.toISOString(),
          visiting: seen.out.called_at !== null,
          homeBy: new Date(seen.out.created_at.getTime() + BIRD_OUT_DAYS * 86_400_000).toISOString(),
          leavesBy: seen.out.called_at ? new Date(seen.out.called_at.getTime() + VISIT_HOURS * 3_600_000).toISOString() : null,
        }
      : null;
    const returned =
      !out && seen.returned ? { letterId: seen.returned.id, since: seen.returned.recalled_at.toISOString(), why: seen.returned.recalled_why } : null;
    const flight: LetterFlight = out
      ? out.visiting
        ? 'window'
        : 'sky'
      : returned || landings.some((l) => l.how === 'home' && !l.landed)
        ? 'homeward'
        : 'home';
    // for builds from before `landings`: the newest of each kind still to land or to read
    const newest = (how: LetterLanding['how']) => {
      const l = [...landings].reverse().find((x) => x.how === how);
      return l ? { threadId: l.threadId, person: l.person, letterId: l.letterId } : null;
    };
    const homecoming = newest('home');
    const arrival = newest('window');

    if (opts.legacyWindow) {
      // What an older build's first look shows: its own bird home with an answer while it is not out again, else a pen pal's
      // bird when the sill is free; and its bird at home, showing one that came back by itself.
      const back = homecoming && !out ? homecoming : null;
      const pal = !seen.visitor && !back ? arrival : null;
      const shown = [back?.letterId ?? pal?.letterId, returned?.letterId].filter((id): id is string => !!id);
      if (shown.length > 0) await this.pool.query(`UPDATE letters SET landed_at = now() WHERE id = ANY($1::uuid[]) AND landed_at IS NULL`, [shown]);
    }

    return {
      refusal: !band ? 'birth_month' : restricted ? 'restricted' : !meetsNew ? 'parent' : null,
      bird: personOf(userId, me.name, seen.chosen).bird,
      birdChosen: seen.birdChosen,
      birdBefore: seen.birdBefore,
      birdMember: seen.member,
      zer: balances?.zer ?? 0,
      gewher: balances?.gewher ?? 0,
      out,
      flight,
      returned,
      visitor: seen.visitor,
      birdsOut: seen.sky[0]?.total ?? 0,
      sky: seen.sky.map((r) => personOf(r.sender_id, '', r.bird).bird),
      callsLeft: Math.max(0, BIRD_CALLS_PER_DAY - seen.calls),
      landings,
      homecoming,
      arrival,
      penPals,
      roomForMore: seen.open < PEN_PALS_MAX,
      paper,
      now: seen.now.toISOString(),
    };
  }

  /**
   * The window reports it showed these letters land; each flies in once, then waits on the sill until read. Only
   * letters to this person still to land, or their own bird home by itself, count, so repeats change nothing.
   */
  async landed(userId: string, letterIds: string[]): Promise<void> {
    const r = await this.pool.query(
      `UPDATE letters SET landed_at = now()
        WHERE id = ANY($1::uuid[]) AND landed_at IS NULL
          AND ((recipient_id = $2 AND status = 'delivered') OR (sender_id = $2 AND status = 'recalled'))`,
      [letterIds, userId],
    );
    if (r.rowCount) this.ping(userId);
  }

  /** Your bird alone, for a page that shows it without the letters (Kevok). */
  async bird(userId: string): Promise<Pick<LettersHome, 'bird'>> {
    const res = await this.pool.query<{ bird: number | null }>(`SELECT ${BIRD_SQL('u')} AS bird FROM users u WHERE u.id = $1`, [userId]);
    return { bird: personOf(userId, '', res.rows[0]?.bird ?? null).bird };
  }

  /**
   * Chooses your bird at the price shared `letterBirdPrice` sets: the first is free, and so is the golden bird for a
   * Hevalo+ member, who keeps the bird under it to go back to; other changes cost `LETTER_BIRD_PRICE` Zêr, or
   * `LETTER_BIRD_GEWHER` gems with `currency` 'gewher', in the same transaction, each under its own key (its change
   * number), so a repeated request pays once; a free choice ignores the currency. 404 LETTER_BIRD_NOT_FOUND,
   * 403 LETTER_BIRD_MEMBERS for the golden bird without Hevalo+, 409 LETTER_BIRD_SAME, 402 INSUFFICIENT_FUNDS, 403
   * PARENTAL_BLOCKED for Zêr while a parent has switched purchases off, and 409 BIRD_OUT while your bird is out, since
   * the bird that flew must be the one that returns.
   */
  async chooseBird(userId: string, bird: number, currency: Currency = 'zer'): Promise<LettersHome> {
    if (!isLetterBird(bird)) throw new AppError('LETTER_BIRD_NOT_FOUND', 404, 'no such bird');
    await inTransaction(this.pool, async (client) => {
      // every change of this person's bird holds this lock, so the row read here stays as read
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('letters:' || $1::text))`, [userId]);
      await this.me(client, userId);
      const flying = await client.query(`SELECT 1 FROM letters WHERE sender_id = $1 AND status = 'flying'`, [userId]);
      if (flying.rowCount) throw new AppError('BIRD_OUT', 409, 'your bird is out: choose another once it is home');
      const had = await client.query<{ bird: number; before: number | null; changes: number; member: boolean }>(
        `SELECT lb.bird, lb.bird_before AS before, lb.changes, ${MEMBER_SQL('u')} AS member
           FROM users u LEFT JOIN letter_birds lb ON lb.user_id = u.id WHERE u.id = $1`,
        [userId],
      );
      const row = had.rows[0]!;
      const stored = row.bird === null ? undefined : row;
      const { shown, before } = birdAsSeen(stored, row.member);
      const current = shown ?? letterBirdOf(userId);
      if (shown !== null && current === bird) throw new AppError('LETTER_BIRD_SAME', 409, 'this bird is already yours');
      const price = letterBirdPrice({ chosen: shown !== null, current, before, member: row.member }, bird);
      if (price === null) throw new AppError('LETTER_BIRD_MEMBERS', 403, 'the golden bird comes with Hevalo+');
      // Putting the golden bird on keeps the chosen bird under it; anything else forgets it.
      const under = isMembersBird(bird) ? shown : null;
      if (price === 0) {
        // A take-off running now may have deleted the row, so the choice is written either way.
        await client.query(
          `INSERT INTO letter_birds (user_id, bird, bird_before) VALUES ($1, $2, $3)
           ON CONFLICT (user_id) DO UPDATE SET bird = $2, bird_before = $3, updated_at = now()`,
          [userId, bird, under],
        );
        return;
      }
      // the app always pays through the wallet; without one a chosen bird stays as it is
      if (!this.deps.wallet) throw new AppError('LETTER_BIRD_CHOSEN', 409, 'a bird once chosen cannot be changed here');
      // A parent who switched purchases off stops a teen spending Zêr here as everywhere; gems are only ever earned.
      if (currency === 'zer') await assertParentalAllowed(client, userId, 'purchases');
      const change = row.changes + 1;
      // One purse row is taken either way, so the order Zêr before gems holds.
      await this.deps.wallet.debitWithin(client, {
        userId,
        currency,
        amount: currency === 'gewher' ? LETTER_BIRD_GEWHER : price,
        reason: LETTER_BIRD_REASON,
        refId: String(bird),
        idempotencyKey: `letter-bird:${userId}:${change}`,
      });
      await client.query(`UPDATE letter_birds SET bird = $2, bird_before = NULL, changes = $3, updated_at = now() WHERE user_id = $1`, [userId, bird, change]);
    });
    this.ping(userId);
    return this.home(userId);
  }

  /**
   * Sends your bird out with a letter to somebody new; anyone in your band can call it until someone does or it returns
   * after `BIRD_OUT_DAYS`. Refused while your bird is out or another is at your window, and from 13 to 15 without a
   * parent's yes (`MEETS_NEW_SQL`). A resend under the same key, or with the same words while the bird is out, returns
   * the bird already out.
   */
  async sendOut(userId: string, raw: string, rawDecor?: unknown, opts: { key?: string | null } = {}): Promise<BirdOutResult> {
    // A first letter to a stranger may choose paper and carry notes but no drawing; drawings are for pen pals.
    const written = await this.cleaned(userId, raw, rawDecor, { strokes: false });
    const { text, decor, paper } = written;
    const key = keyed('out', opts.key);
    const { result, sent } = await inTransaction(this.pool, async (client): Promise<{ result: BirdOutResult; sent: string | null }> => {
      // one writer, one send or call at a time: two quick presses cannot do it twice
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('letters:' || $1::text))`, [userId]);
      if (key) {
        const before = await client.query<{ created_at: Date }>(`SELECT created_at FROM letters WHERE sender_id = $1 AND idempotency_key = $2`, [userId, key]);
        if (before.rows[0]) return { result: { kind: 'waiting', since: before.rows[0].created_at.toISOString() }, sent: null };
      }
      const me = await this.me(client, userId);
      const band = this.bandOf(me);
      if (!(await this.meetsNew(client, userId, band))) throw needsParent();
      await this.flyOn(client);
      await this.settleVisits(client, userId);
      await this.comeHome(client, userId);
      const flying = await client.query<{ body: string; created_at: Date }>(`SELECT body, created_at FROM letters WHERE sender_id = $1 AND status = 'flying'`, [
        userId,
      ]);
      const already = flying.rows[0];
      if (already) {
        // the same letter again, its reply lost on the way: that is the bird already out
        if (already.body === text && Date.now() - already.created_at.getTime() < AGAIN_MINUTES * 60_000) {
          return { result: { kind: 'waiting', since: already.created_at.toISOString() }, sent: null };
        }
        throw new AppError('BIRD_OUT', 409, 'your bird is already out');
      }
      // A bird at the window is reported first, since it holds a place among the day's letters.
      if (await this.visitorOf(client, userId)) throw new AppError('VISITOR_HERE', 409, 'a bird is at your window: answer it or send it on first');
      await this.withinDay(client, userId);
      if ((await this.openThreads(client, userId)) >= PEN_PALS_MAX) throw new AppError('PEN_PALS_FULL', 409, 'you have as many pen pals as there is room for');
      const out = await client.query<{ id: string; created_at: Date }>(
        `INSERT INTO letters (sender_id, body, decor, age_band, idempotency_key) VALUES ($1, $2, $3::jsonb, $4, $5) RETURNING id, created_at`,
        [userId, text, decor ? JSON.stringify(decor) : null, band, key],
      );
      // A bird that came home by itself and was never shown is going out again, so its return is no longer news.
      await client.query(`UPDATE letters SET landed_at = now() WHERE sender_id = $1 AND status = 'recalled' AND landed_at IS NULL`, [userId]);
      await this.rememberPaper(client, userId, paper);
      return { result: { kind: 'waiting', since: out.rows[0]!.created_at.toISOString() }, sent: out.rows[0]!.id };
    });
    if (sent) {
      this.flag(userId, sent, written);
      this.ping(userId);
    }
    return result;
  }

  /**
   * Calls the longest-waiting bird to your window: from someone in your band you have never written to and have no block
   * with, with room for a pen pal, never at your window before. It brings its letter and waits for an answer. Refused
   * from 13 to 15 without a parent's yes, while another bird visits, once the day's calls or letters are used, or with
   * no room for a pen pal; 404
   * NO_BIRDS_OUT when none is out for you. The bird is claimed in one step, so if another window took it at the same
   * moment the call moves on to the next bird.
   */
  async call(userId: string): Promise<LetterVisitor> {
    const { visitor, writer } = await inTransaction(this.pool, async (client): Promise<{ visitor: LetterVisitor; writer: string }> => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('letters:' || $1::text))`, [userId]);
      const me = await this.me(client, userId);
      const band = this.bandOf(me);
      if (!(await this.meetsNew(client, userId, band))) throw needsParent();
      await this.flyOn(client);
      await this.settleVisits(client, userId);
      if (await this.visitorOf(client, userId)) throw new AppError('VISITOR_HERE', 409, 'a bird is at your window already');
      if ((await this.callsToday(client, userId)) >= BIRD_CALLS_PER_DAY) throw new AppError('CALLS_TODAY', 429, 'that is enough birds for today');
      await this.withinDay(client, userId);
      if ((await this.placesTaken(client, userId)) >= PEN_PALS_MAX) throw new AppError('PEN_PALS_FULL', 409, 'you have as many pen pals as there is room for');
      for (let attempt = 0; attempt < 3; attempt++) {
        const found = await client.query<LetterRow & { name: string; bird: number | null }>(
          `SELECT ${LETTER_COLUMNS('l')}, ${NAME_SQL('u')} AS name, ${BIRD_SQL('u')} AS bird
             ${CALLABLE_SQL}
            ORDER BY l.created_at, l.id
            LIMIT 1
            FOR UPDATE OF l SKIP LOCKED`,
          [userId, band],
        );
        const bird = found.rows[0];
        if (!bird) break;
        const visit = await client.query<{ called_at: Date }>(
          `INSERT INTO letter_visits (letter_id, visitor_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING called_at`,
          [bird.id, userId],
        );
        if (visit.rows[0]) return { visitor: visitorItem({ ...bird, called_at: visit.rows[0].called_at }, userId), writer: bird.sender_id };
      }
      throw new AppError('NO_BIRDS_OUT', 404, 'no bird is out for you to call');
    });
    this.ping(userId, writer);
    return visitor;
  }

  /** The answer letter `letterId` as answering a visitor came to, read by its writer `me`. */
  private async answerOf(db: Pick<pg.Pool, 'query'>, me: string, letterId: string): Promise<VisitorAnswer> {
    const r = await db.query<LetterRow & { thread_id: string; other: string; name: string; bird: number | null }>(
      `SELECT ${LETTER_COLUMNS('a')}, a.thread_id, o.id AS other, ${NAME_SQL('o')} AS name, ${BIRD_SQL('o')} AS bird
         FROM letters a JOIN users o ON o.id = a.recipient_id WHERE a.id = $1`,
      [letterId],
    );
    const row = r.rows[0]!;
    return { threadId: row.thread_id, person: personOf(row.other, row.name, row.bird), letter: toItem(row, me) };
  }

  /** Whose bird is at this person's window, if one is. */
  private async windowWriter(db: Pick<pg.Pool, 'query'>, me: string): Promise<string | null> {
    const at = await db.query<{ sender_id: string }>(
      `SELECT l.sender_id FROM letter_visits v JOIN letters l ON l.id = v.letter_id WHERE v.visitor_id = $1 AND v.ended_at IS NULL`,
      [me],
    );
    return at.rows[0]?.sender_id ?? null;
  }

  /** The answer already sent under this key, if one was. */
  private async answeredWithKey(db: Pick<pg.Pool, 'query'>, me: string, key: string | null): Promise<string | null> {
    if (!key) return null;
    const before = await db.query<{ id: string }>(`SELECT id FROM letters WHERE sender_id = $1 AND idempotency_key = $2`, [me, key]);
    return before.rows[0]?.id ?? null;
  }

  /** An answer with these same words sent just now, so this one is a resend whose reply was lost. */
  private async answeredAgain(db: Pick<pg.Pool, 'query'>, me: string, text: string): Promise<string | null> {
    const last = await db.query<{ id: string; body: string }>(
      `SELECT a.id, a.body FROM letter_visits v JOIN letters a ON a.id = v.answer_id
        WHERE v.visitor_id = $1 AND v.outcome = 'answered' AND v.ended_at > now() - make_interval(mins => $2)
        ORDER BY v.ended_at DESC LIMIT 1`,
      [me, AGAIN_MINUTES],
    );
    return last.rows[0]?.body === text ? last.rows[0].id : null;
  }

  /**
   * The bird from `writer` at this person's window that can take an answer. `answer` settles the visits first (`flyOn`,
   * `settleVisits`) under the letters locks, and locks what it finds. Unsettled, nothing is locked, and what settling
   * would close is left out instead, so both find the same bird.
   */
  private async waitingVisit(db: Pick<pg.Pool, 'query'>, me: string, writer: string | null, settled: boolean) {
    const v = await db.query<{ id: string; letter_id: string; called_at: Date; sender_id: string; name: string; bird: number | null; their_band: string | null }>(
      `SELECT v.id, v.letter_id, v.called_at, l.sender_id, ${NAME_SQL('u')} AS name, ${BIRD_SQL('u')} AS bird, ${letterBandSql('u')} AS their_band
         FROM letter_visits v JOIN letters l ON l.id = v.letter_id JOIN users u ON u.id = l.sender_id
              ${settled ? '' : 'JOIN users r ON r.id = v.visitor_id'}
        WHERE v.visitor_id = $1 AND v.ended_at IS NULL AND l.status = 'flying' AND l.sender_id = $3
          AND v.called_at > now() - make_interval(hours => $2)
          AND u.deleted_at IS NULL AND ${availableSql('u')}
          ${settled ? 'FOR UPDATE OF v, l' : `AND ${VISIT_GOES_ON_SQL('u', 'r', 'l')} AND ${notBlockedSql('l.sender_id', 'v.visitor_id')}`}`,
      [me, VISIT_HOURS, writer],
    );
    return v.rows[0] ?? null;
  }

  /**
   * The refusals an answer meets before its drawing would be checked, in the order `answer` meets them: your account,
   * meeting new pen pals, a bird at your window, the day's letters. Read-only and unlocked, so it only refuses; a resend, or a bird only
   * `answer` can turn away (a band since parted, no room for the correspondence), is left to `answer`, which decides
   * under the locks.
   */
  private async answerPrecheck(userId: string, text: string, key: string | null): Promise<void> {
    const writer = await this.windowWriter(this.pool, userId);
    const band = this.bandOf(await this.me(this.pool, userId));
    if (await this.answeredWithKey(this.pool, userId, key)) return;
    if (!(await this.meetsNew(this.pool, userId, band))) throw needsParent();
    const visit = await this.waitingVisit(this.pool, userId, writer, false);
    if (!visit) {
      if (await this.answeredAgain(this.pool, userId, text)) return;
      throw noVisitor();
    }
    if (visit.their_band !== band) return;
    await this.withinDay(this.pool, userId, { answering: true });
  }

  /**
   * Answers the bird at your window: your letter goes home with it, theirs is delivered to you, and you become pen pals.
   * 404 NO_VISITOR when no bird waits; 409 BIRD_GONE when it can no longer take an answer, and it flies on. If the birds
   * crossed and they answered yours first, the correspondence is open and this answer is your turn in it. Both locks
   * are held, so simultaneous crossing answers take turns. A resend (same key, or same words just after) returns the
   * answer already sent.
   */
  async answer(userId: string, raw: string, rawDecor?: unknown, opts: { key?: string | null } = {}): Promise<VisitorAnswer> {
    const written = await this.cleaned(userId, raw, rawDecor, { strokes: true });
    const { text, decor, paper } = written;
    const key = keyed('answer', opts.key);
    if (this.drawingToCheck(decor)) await this.answerPrecheck(userId, text, key);
    const drawing = await this.checkDrawing(userId, decor, text);
    const client = await this.pool.connect();
    let refusal: Refusal = null;
    let writer: string | null = null;
    let told: { threadId: string; letterId: string; name: string } | null = null;
    let answered: VisitorAnswer | null = null;
    let sent: string | null = null;
    try {
      await client.query('BEGIN');
      writer = await this.windowWriter(client, userId);
      await this.lockLetters(client, writer ? [userId, writer] : [userId]);
      const me = await this.me(client, userId);
      const band = this.bandOf(me);
      const before = await this.answeredWithKey(client, userId, key);
      if (before) {
        answered = await this.answerOf(client, userId, before);
      } else {
        if (!(await this.meetsNew(client, userId, band))) throw needsParent();
        await this.flyOn(client);
        await this.settleVisits(client, userId);
        const visit = await this.waitingVisit(client, userId, writer, true);
        if (!visit) {
          // The answer may have gone already, from another device or with its reply lost: then it is that one.
          const again = await this.answeredAgain(client, userId, text);
          if (!again) throw noVisitor();
          answered = await this.answerOf(client, userId, again);
        } else if (visit.their_band !== band) {
          // this can never be answered: the bird flies on rather than wait out its day
          await client.query(`UPDATE letter_visits SET ended_at = now(), outcome = 'closed' WHERE id = $1`, [visit.id]);
          refusal = new AppError('LETTERS_BANDS', 403, 'letters only pass between people of the same age band');
        } else {
          await this.withinDay(client, userId, { answering: true });
          const { lo, hi } = canonicalPair(userId, visit.sender_id);
          const pair = await client.query<{ id: string; ended: boolean }>(
            `SELECT id, ended_at IS NOT NULL AS ended FROM letter_threads WHERE user_lo = $1 AND user_hi = $2 FOR UPDATE`,
            [lo, hi],
          );
          const crossed = pair.rows[0];
          let threadId: string | null = null;
          if (crossed) {
            // The birds crossed and they answered yours first, so this answer is your turn in the correspondence it opened.
            if (!crossed.ended && (await this.yourTurn(client, crossed.id, userId))) threadId = crossed.id;
          } else {
            if ((await this.placesTaken(client, userId, visit.sender_id)) >= PEN_PALS_MAX) {
              throw new AppError('PEN_PALS_FULL', 409, 'you have as many pen pals as there is room for');
            }
            if ((await this.openThreads(client, visit.sender_id)) < PEN_PALS_MAX) {
              const made = await client.query<{ id: string }>(`INSERT INTO letter_threads (user_lo, user_hi) VALUES ($1, $2) RETURNING id`, [lo, hi]);
              threadId = made.rows[0]!.id;
            }
          }
          if (!threadId) {
            // it can take no answer: it flies on, and the writer is told why
            await client.query(`UPDATE letter_visits SET ended_at = now(), outcome = 'closed' WHERE id = $1`, [visit.id]);
            refusal = new AppError('BIRD_GONE', 409, 'this bird can no longer take an answer, and has flown on');
          } else {
            // Theirs came to this window when called and was read and landed there; the answer is delivered after it, so it is
            // their turn next and their bird carries the answer home.
            await client.query(
              `UPDATE letters SET recipient_id = $2, thread_id = $3, status = 'delivered', delivered_at = $4, read_at = now(), landed_at = now() WHERE id = $1`,
              [visit.letter_id, userId, threadId, visit.called_at],
            );
            const ins = await client.query<LetterRow>(
              `INSERT INTO letters (sender_id, recipient_id, thread_id, body, decor, age_band, status, delivered_at, idempotency_key, drawing_key)
               VALUES ($1, $2, $3, $4, $5::jsonb, $6, $8, now(), $7, $9)
               RETURNING ${LETTER_COLUMNS()}`,
              [userId, visit.sender_id, threadId, text, decor ? JSON.stringify(decor) : null, band, key, drawing ? 'held' : 'delivered', drawing],
            );
            const letter = ins.rows[0]!;
            sent = letter.id;
            if (drawing) await this.deps.pictures?.attachLetter(client, drawing, letter.id);
            await this.rememberPaper(client, userId, paper);
            await client.query(`UPDATE letter_visits SET ended_at = now(), outcome = 'answered', thread_id = $2, answer_id = $3 WHERE id = $1`, [
              visit.id,
              threadId,
              letter.id,
            ]);
            await client.query(`UPDATE letter_threads SET last_letter_at = now() WHERE id = $1`, [threadId]);
            answered = { threadId, person: personOf(visit.sender_id, visit.name, visit.bird), letter: toItem(letter, userId) };
            // a drawing a person is checking keeps the bird home: its writer is told once it is approved
            if (!drawing) told = { threadId, letterId: letter.id, name: me.name };
          }
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    if (refusal) {
      this.ping(userId, writer);
      throw refusal;
    }
    if (sent) this.flag(userId, sent, written);
    if (told && writer) {
      this.ping(userId, writer);
      await this.tell(writer, told.threadId, userId, told.name, 'home', told.letterId);
    }
    return answered!;
  }

  /** Sends the bird at your window on its way, never to return here. False when no bird was there. */
  async sendOn(userId: string): Promise<boolean> {
    const r = await this.pool.query<{ sender_id: string }>(
      `UPDATE letter_visits v SET ended_at = now(), outcome = 'sent_on'
         FROM letters l WHERE l.id = v.letter_id AND v.visitor_id = $1 AND v.ended_at IS NULL
       RETURNING l.sender_id`,
      [userId],
    );
    const writer = r.rows[0]?.sender_id;
    if (writer) this.ping(userId, writer);
    return writer !== undefined;
  }

  /**
   * Calls your bird back: its letter is not sent and it leaves any window. When no bird is out, says what became of it:
   * answered meanwhile (`answeredIn`, the correspondence still to land) or simply home. One transaction under the
   * writer's lock, locking the bird first, so a call in flight is seen and closed and an answer in flight wins.
   */
  async recall(userId: string): Promise<{ recalled: true } | { recalled: false; answeredIn: string | null }> {
    type Recall = { recalled: true } | { recalled: false; answeredIn: string | null };
    const { result, visitor } = await inTransaction(this.pool, async (client): Promise<{ result: Recall; visitor: string | null }> => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('letters:' || $1::text))`, [userId]);
      const flying = await client.query<{ id: string }>(`SELECT id FROM letters WHERE sender_id = $1 AND status = 'flying' FOR UPDATE`, [userId]);
      const bird = flying.rows[0];
      if (!bird) {
        const answered = await client.query<{ thread_id: string }>(
          `SELECT a.thread_id FROM letter_visits v
             JOIN letters mine ON mine.id = v.letter_id AND mine.sender_id = $1
             JOIN letters a ON a.id = v.answer_id AND a.status = 'delivered' AND a.landed_at IS NULL
            WHERE v.outcome = 'answered'
            ORDER BY v.ended_at DESC LIMIT 1`,
          [userId],
        );
        return { result: { recalled: false, answeredIn: answered.rows[0]?.thread_id ?? null }, visitor: null };
      }
      const left = await client.query<{ visitor_id: string }>(
        `UPDATE letter_visits SET ended_at = now(), outcome = 'recalled' WHERE letter_id = $1 AND ended_at IS NULL RETURNING visitor_id`,
        [bird.id],
      );
      // they watched it come home, so it has landed already
      await client.query(`UPDATE letters SET status = 'recalled', recalled_at = now(), recalled_why = 'called_back', landed_at = now() WHERE id = $1`, [bird.id]);
      return { result: { recalled: true }, visitor: left.rows[0]?.visitor_id ?? null };
    });
    if (result.recalled) this.ping(userId, visitor);
    return result;
  }

  /**
   * A correspondence, oldest letter first: every letter, or asked for a page, the newest `limit` of them (before the
   * letter `before`, if given) and whether earlier ones remain. Only the letters of theirs shown here are marked read,
   * so one arriving meanwhile stays unread; a letter read here still lands at the window once. Not found outside it or
   * across a block.
   */
  async thread(userId: string, threadId: string, page?: { before?: string; limit?: number }): Promise<LetterThread> {
    const t = await this.threadRow(this.pool, userId, threadId);
    const paged = page !== undefined && (page.before !== undefined || page.limit !== undefined);
    const limit = page?.limit ?? LETTERS_PAGE;
    // Whose turn it is is read with the letters, so it describes the page; a reply arriving between two reads would offer
    // paper under a letter not shown. A page reads one letter more than it shows, to know whether earlier ones remain.
    const rows = await this.pool.query<LetterRow & { recipient_id: string | null; your_turn: boolean }>(
      paged
        ? `SELECT * FROM (
             SELECT ${LETTER_COLUMNS()}, recipient_id, ${YOUR_TURN_SQL('$1::uuid', '$2::uuid')} AS your_turn FROM letters
              WHERE thread_id = $1 AND (status IN ('delivered','removed') OR (status = 'held' AND sender_id = $2::uuid))
                AND ($3::uuid IS NULL OR (created_at, id) < (SELECT b.created_at, b.id FROM letters b WHERE b.id = $3 AND b.thread_id = $1))
              ORDER BY created_at DESC, id DESC LIMIT $4
           ) page ORDER BY created_at, id`
        : `SELECT ${LETTER_COLUMNS()}, recipient_id, ${YOUR_TURN_SQL('$1::uuid', '$2::uuid')} AS your_turn FROM letters
            WHERE thread_id = $1 AND (status IN ('delivered','removed') OR (status = 'held' AND sender_id = $2::uuid))
            ORDER BY created_at, id`,
      paged ? [threadId, userId, page.before ?? null, limit + 1] : [threadId, userId],
    );
    const earlier = paged && rows.rows.length > limit;
    if (earlier) rows.rows.shift();
    const unread = rows.rows.filter((r) => r.status === 'delivered' && r.recipient_id === userId && r.read_at === null).map((r) => r.id);
    if (unread.length > 0) {
      const read = await this.pool.query<{ id: string; read_at: Date }>(
        `UPDATE letters SET read_at = now() WHERE id = ANY($1::uuid[]) AND read_at IS NULL RETURNING id, read_at`,
        [unread],
      );
      const at = new Map(read.rows.map((r) => [r.id, r.read_at]));
      for (const row of rows.rows) row.read_at = at.get(row.id) ?? row.read_at;
    }
    const letters = rows.rows.map((row) => toItem(row, userId));
    const closed = t.ended || !t.sameBand;
    return {
      threadId,
      person: personOf(t.other, t.name, t.bird),
      letters,
      yourTurn: !closed && rows.rows[0]?.your_turn === true,
      closed,
      ...(paged ? { earlier } : {}),
    };
  }

  private async threadRow(
    db: Pick<pg.Pool, 'query'>,
    userId: string,
    threadId: string,
    lock = false,
  ): Promise<{ other: string; name: string; bird: number | null; ended: boolean; sameBand: boolean }> {
    const r = await db.query<{ other: string; name: string; bird: number | null; ended: boolean; same_band: boolean; blocked: boolean }>(
      `SELECT o.id AS other, ${NAME_SQL('o')} AS name, ${BIRD_SQL('o')} AS bird, t.ended_at IS NOT NULL AS ended,
              (${letterBandSql('o')} IS NOT NULL AND ${letterBandSql('o')} = ${letterBandSql('me')}) AS same_band,
              NOT ${notBlockedSql('t.user_lo', 't.user_hi')} AS blocked
         FROM letter_threads t
         JOIN users o ON o.id = CASE WHEN t.user_lo = $2 THEN t.user_hi ELSE t.user_lo END
         JOIN users me ON me.id = $2
        WHERE t.id = $1 AND (t.user_lo = $2 OR t.user_hi = $2)${lock ? ' FOR UPDATE OF t' : ''}`,
      [threadId, userId],
    );
    const row = r.rows[0];
    // across a block a correspondence is not there at all, as everywhere else
    if (!row || row.blocked) throw new AppError('NOT_FOUND', 404, 'no such letters');
    return { other: row.other, name: row.name, bird: row.bird, ended: row.ended, sameBand: row.same_band };
  }

  private async yourTurn(db: Pick<pg.Pool, 'query'>, threadId: string, userId: string): Promise<boolean> {
    const r = await db.query<{ yours: boolean }>(`SELECT ${YOUR_TURN_SQL('$1::uuid', '$2::uuid')} AS yours`, [threadId, userId]);
    return r.rows[0]?.yours === true;
  }

  /**
   * Whether a reply may go, decided in this order: the correspondence (yours, open, the same band), your account, your
   * turn, the day's letters. A resend is never refused: `again` is the letter already sent, and a key already used for
   * another letter is dropped. `reply` asks twice: read-only before a drawing is checked, so a reply refused anyway
   * costs no picture check, and under the thread's lock (`lock`), where it decides.
   */
  private async replyChecks(
    db: Pick<pg.Pool, 'query'>,
    userId: string,
    threadId: string,
    text: string,
    key: string | null,
    lock: boolean,
  ): Promise<{ again: LetterItem } | { again: null; other: string; name: string; band: LetterAgeBand; key: string | null }> {
    const t = await this.threadRow(db, userId, threadId, lock);
    if (key) {
      const before = await db.query<LetterRow & { thread_id: string }>(
        `SELECT ${LETTER_COLUMNS()}, thread_id FROM letters WHERE sender_id = $1 AND idempotency_key = $2`,
        [userId, key],
      );
      const row = before.rows[0];
      if (row && row.thread_id === threadId) return { again: toItem(row, userId) };
      // a key already used for another letter cannot be kept twice; this one goes without it
      if (row) key = null;
    }
    if (t.ended) throw new AppError('LETTERS_ENDED', 409, 'this correspondence has ended');
    if (!t.sameBand) throw new AppError('LETTERS_BANDS', 403, 'letters only pass between people of the same age band');
    const me = await this.me(db, userId);
    const band = this.bandOf(me);
    if (!(await this.yourTurn(db, threadId, userId))) {
      // the same letter again, its reply lost on the way: that is the letter already sent
      const last = await db.query<LetterRow>(
        `SELECT ${LETTER_COLUMNS()} FROM letters
          WHERE thread_id = $1 AND sender_id = $2 AND status IN ('delivered','held') AND created_at > now() - make_interval(mins => $3)
          ORDER BY delivered_at DESC, id DESC LIMIT 1`,
        [threadId, userId, AGAIN_MINUTES],
      );
      if (last.rows[0]?.body === text) return { again: toItem(last.rows[0], userId) };
      throw new AppError('NOT_YOUR_TURN', 409, 'wait for their letter before you write again');
    }
    await this.withinDay(db, userId);
    return { again: null, other: t.other, name: me.name, band, key };
  }

  /**
   * Writes back to a pen pal; refused when it is not your turn, after a goodbye, or once your bands have parted. A
   * resend (same key, or same words just after) returns the letter already sent.
   */
  async reply(userId: string, threadId: string, raw: string, rawDecor?: unknown, opts: { key?: string | null } = {}): Promise<LetterItem> {
    const written = await this.cleaned(userId, raw, rawDecor, { strokes: true });
    const { text, decor, paper } = written;
    const key = keyed('reply', opts.key);
    if (this.drawingToCheck(decor)) await this.replyChecks(this.pool, userId, threadId, text, key, false);
    const drawing = await this.checkDrawing(userId, decor, text);
    // `told` is who to notify for a newly sent letter and `fresh` whether it is one; neither when the letter already sent was found again.
    type Replied = { sent: LetterItem; told: { other: string; name: string } | null; fresh: boolean };
    const { sent, told, fresh } = await inTransaction(this.pool, async (client): Promise<Replied> => {
      const may = await this.replyChecks(client, userId, threadId, text, key, true);
      if (may.again) return { sent: may.again, told: null, fresh: false };
      const ins = await client.query<LetterRow>(
        `INSERT INTO letters (sender_id, recipient_id, thread_id, body, decor, age_band, status, delivered_at, idempotency_key, drawing_key)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $8, now(), $7, $9)
         RETURNING ${LETTER_COLUMNS()}`,
        [userId, may.other, threadId, text, decor ? JSON.stringify(decor) : null, may.band, may.key, drawing ? 'held' : 'delivered', drawing],
      );
      await this.rememberPaper(client, userId, paper);
      if (drawing) {
        // it waits for a person: their pen pal hears of it once it is approved, and the bird flies then
        await this.deps.pictures?.attachLetter(client, drawing, ins.rows[0]!.id);
        return { sent: toItem(ins.rows[0]!, userId), told: null, fresh: true };
      }
      await client.query(`UPDATE letter_threads SET last_letter_at = now() WHERE id = $1`, [threadId]);
      return { sent: toItem(ins.rows[0]!, userId), told: { other: may.other, name: may.name }, fresh: true };
    });
    if (fresh) this.flag(userId, sent.id, written);
    if (told) {
      this.ping(userId, told.other);
      await this.tell(told.other, threadId, userId, told.name, 'window', sent.id);
    }
    return sent;
  }

  /** Says goodbye: the correspondence ends for both and neither can write in it again. Not found outside it. */
  async end(userId: string, threadId: string): Promise<void> {
    const t = await this.threadRow(this.pool, userId, threadId);
    const r = await this.pool.query(`UPDATE letter_threads SET ended_at = now(), ended_by = $2 WHERE id = $1 AND ended_at IS NULL`, [threadId, userId]);
    if (r.rowCount) this.ping(userId, t.other);
  }

  /**
   * Notifies someone a letter has come: a pen pal's bird at their window, or (`home`) their own bird back with an
   * answer. A notification and a push under the letters setting, in their app language (notice.ts); `data.letterId`
   * lets a push held for quiet hours check the letter still waits. A block keeps the notification from being written
   * (notifications/inbox-service.ts).
   */
  private async tell(to: string, threadId: string, from: string, fromName: string, how: LetterNoticeHow, letterId: string): Promise<void> {
    try {
      const reader = await this.pool.query<{ locale: string | null }>(`SELECT locale FROM users WHERE id = $1`, [to]);
      const words = letterNoticeText(how, fromName, reader.rows[0]?.locale);
      const notification: Notification = {
        category: 'letters',
        title: words.title,
        body: words.body,
        data: { kind: 'letter', threadId, fromUserId: from, how, letterId },
      };
      await this.deps.inbox?.record(to, notification);
      await this.deps.push?.(to, notification);
    } catch (err) {
      this.deps.log?.warn({ err }, 'letter notification not sent');
    }
  }
}
