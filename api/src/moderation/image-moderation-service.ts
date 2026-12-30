import type pg from 'pg';
import type { PictureRejectReason, PictureSurface } from '@kurda/shared';
import { atLeastPossible, decidePicture, legacyAction, legacyReasons, legacyScores, worstLevels, type PictureLevels, type PictureOutcome } from './image-scan.js';
import type { ImageScanner } from './image-scanner.js';
import type { Executor } from './tx.js';
import { premiumUntilSql } from '../cosmetics/access.js';

/**
 * The automatic check every picture goes through before anyone else sees it, and its record. `check` asks the scanner
 * (vision-scanner.ts) and applies the policy (image-scan.ts); with no scanner, in `people` mode, or past the service's
 * daily limit, every picture is held for a person instead, and any failure of the scanner holds it too: nothing unclear
 * is ever cleared. One account past its own daily limit, or with `MAX_WAITING_PER_UPLOADER` pictures already waiting for
 * a person, is told to wait instead (429), in every mode, so it can neither run up the cost nor fill the review queue.
 * A Hevalo+ member's own daily limit is higher. Both daily limits are counted atomically in Redis, in Postgres while
 * Redis is down, and an unknown count is taken as reached. Pictures posted together set their checks aside first
 * (`reserve`), all or none, so a slideshow is never left half uploaded by the limit. `record` writes each check to
 * `image_scans`, with the findings, the model, what it cost and how it came to be held.
 */

export type CheckedBy = 'auto' | 'people_only' | 'checker_unavailable';

export interface PictureCheck {
  outcome: PictureOutcome;
  /** null when no automatic check ran */
  levels: PictureLevels | null;
  model: string;
  checkedBy: CheckedBy;
  /** what the call cost, when one was made */
  usage?: { inputTokens: number; outputTokens: number };
}

/** A picture not checked now: its account has had its checks for the day (UTC), or has too many pictures waiting for a person. */
export interface PersonOverLimit {
  limited: true;
  retryAfterSec: number;
  /** it is the pictures already waiting */
  waiting?: true;
}

/**
 * The parts of a Redis client the counters use. Setting checks aside needs the last three; without them a reservation is
 * only a look at what is left.
 */
export type CounterStore = {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  get?(key: string): Promise<string | null>;
  incrby?(key: string, n: number): Promise<number>;
  decrby?(key: string, n: number): Promise<number>;
};

/** How many new pictures one account may still have checked today (UTC), out of its limit for the day. */
export interface CheckAllowance {
  left: number;
  limit: number;
}

/** Checks set aside for pictures about to be uploaded together, or why not: fewer are left than asked for. */
export type CheckReservation = ({ ok: true } & CheckAllowance) | ({ ok: false; retryAfterSec: number } & CheckAllowance);

export type PictureReviewMode = 'auto' | 'people';

interface Logger {
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
}

export interface ImageModerationOptions {
  /** null or absent: no automatic checker, so every picture waits for a person */
  scanner?: ImageScanner | null;
  mode?: PictureReviewMode;
  /** automatic checks a day at most for the whole service (UTC) */
  dailyLimit?: number;
  /** automatic checks a day at most for one account (UTC) */
  perUserDaily?: number;
  /** the same for a Hevalo+ member, however they have it (cosmetics/access.ts `premiumUntilSql`) */
  perMemberDaily?: number;
  /** where the counts live; without it they are read from Postgres */
  counters?: CounterStore | null;
  /** the counts' Redis key prefix; a test run gets its own, so suites sharing a Redis never reach each other's limits */
  counterPrefix?: string;
  /** told of every call made, for the spend counters (observability/metrics.ts) */
  onCheck?: (check: { outcome: PictureOutcome['state'] | 'unavailable'; usage?: PictureCheck['usage'] }) => void;
  log?: Logger;
}

export interface PendingImageScan {
  id: string;
  mediaKey: string;
  surface: string;
  action: string;
  reasons: string[];
  nsfwScore: number;
  violenceScore: number;
  csamMatch: boolean;
  preserveEvidence: boolean;
  modelVersion: string;
  createdAt: Date;
  /** the moderation case it waits in (the Picture checks page decides it); null for an older flag the queue has not taken in */
  caseId: string | null;
}

/** What the scan row of an outcome is: decided automatically, waiting for a person, or nothing to do. */
function rowStatus(outcome: PictureOutcome): 'clear' | 'pending' | 'actioned' {
  if (outcome.state === 'clear') return 'clear';
  return outcome.state === 'refused' ? 'actioned' : 'pending';
}

const held = (checkedBy: CheckedBy, model: string): PictureCheck => ({ outcome: { state: 'held' }, levels: null, model, checkedBy });

const COUNTER_PREFIX = 'picture-checks';

/** Pictures one account may have waiting for a person at once; the next waits until one of them is decided. */
export const MAX_WAITING_PER_UPLOADER = 5;

/** How long an account with a full queue of waiting pictures is told to wait: a person may decide within the hour. */
export const WAITING_RETRY_SEC = 3_600;

/** The model column of a verdict reused for the same bytes, so the daily counts never count it as a call. */
export const REUSED_SUFFIX = ' (reused)';

/** Seconds until the next UTC midnight, when the daily counts start again. */
export function secondsToUtcMidnight(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

const utcDay = (now = new Date()): string => now.toISOString().slice(0, 10);

export class ImageModerationService {
  private readonly scanner: ImageScanner | null;
  private readonly mode: PictureReviewMode;
  private readonly dailyLimit: number;
  private readonly perUserDaily: number;
  private readonly perMemberDaily: number;
  /** the UTC day moderators were last told the limit was reached, so this process asks at most once a day */
  private limitToldOn: string | null = null;

  constructor(
    private readonly pool: pg.Pool,
    private readonly opts: ImageModerationOptions = {},
  ) {
    this.scanner = opts.scanner ?? null;
    this.mode = opts.mode ?? 'auto';
    this.dailyLimit = opts.dailyLimit ?? 1000;
    this.perUserDaily = opts.perUserDaily ?? 30;
    this.perMemberDaily = Math.max(this.perUserDaily, opts.perMemberDaily ?? this.perUserDaily);
  }

  /** Whether pictures are checked automatically at all (a scanner, and not people-only). */
  get automatic(): boolean {
    return this.scanner !== null && this.mode === 'auto';
  }

  /**
   * Check a picture's bytes for where it will be shown, on behalf of the account uploading it (null for a second look the
   * service takes itself). Never throws for the scanner's sake.
   */
  async check(bytes: Buffer, surface: PictureSurface, uploaderId: string | null = null): Promise<PictureCheck | PersonOverLimit> {
    // the waiting count first, since it only reads; then the day's, which counts this picture
    if (uploaderId && (await this.waitingFull(uploaderId))) {
      await this.giveBack(uploaderId);
      return { limited: true, retryAfterSec: WAITING_RETRY_SEC, waiting: true };
    }
    if (uploaderId && (await this.overPersonLimit(uploaderId))) return { limited: true, retryAfterSec: secondsToUtcMidnight() };
    if (!this.scanner || this.mode === 'people') return held('people_only', 'people');
    if (await this.limitReached()) {
      await this.tellLimitReached().catch((err) => this.opts.log?.warn({ err }, 'could not tell moderators the picture check limit was reached'));
      return held('people_only', 'daily-limit');
    }
    try {
      const report = await this.scanner.scan({ bytes });
      const outcome = decidePicture(report.levels, surface);
      this.opts.onCheck?.({ outcome: outcome.state, usage: report.usage });
      return { outcome, levels: report.levels, model: report.model, checkedBy: 'auto', usage: report.usage };
    } catch (err) {
      this.opts.onCheck?.({ outcome: 'unavailable' });
      this.opts.log?.warn({ err: err instanceof Error ? err.message : String(err), surface }, 'picture check unavailable; held for a person');
      return held('checker_unavailable', 'unavailable');
    }
  }

  /**
   * Checks a video by pictures taken out of it: the surest finding of any of them is the video's. Each counts toward the
   * service's day, none toward its owner's, whose videos have a count of their own. One picture that could not be checked
   * holds the whole video for a person, as every picture is held then.
   */
  async checkFrames(frames: readonly Buffer[]): Promise<PictureCheck> {
    if (!this.scanner || this.mode === 'people' || frames.length === 0) return held('people_only', 'people');
    const found: PictureLevels[] = [];
    const usage = { inputTokens: 0, outputTokens: 0 };
    let model = '';
    for (const bytes of frames) {
      if (await this.limitReached()) {
        await this.tellLimitReached().catch((err) => this.opts.log?.warn({ err }, 'could not tell moderators the picture check limit was reached'));
        return held('people_only', 'daily-limit');
      }
      try {
        const report = await this.scanner.scan({ bytes });
        found.push(report.levels);
        model = report.model;
        usage.inputTokens += report.usage?.inputTokens ?? 0;
        usage.outputTokens += report.usage?.outputTokens ?? 0;
        this.opts.onCheck?.({ outcome: decidePicture(report.levels, 'video').state, usage: report.usage });
        if (atLeastPossible(report.levels.minor_safety)) break;
      } catch (err) {
        this.opts.onCheck?.({ outcome: 'unavailable' });
        this.opts.log?.warn({ err: err instanceof Error ? err.message : String(err), surface: 'video' }, 'video check unavailable; held for a person');
        return { ...held('checker_unavailable', 'unavailable'), levels: found.length > 0 ? worstLevels(found) : null };
      }
    }
    const levels = worstLevels(found);
    return { outcome: decidePicture(levels, 'video'), levels, model, checkedBy: 'auto', usage };
  }

  /**
   * Takes one from a daily count and says whether it is past `limit`: in Redis, atomically, else from today's rows in
   * Postgres. A count nobody can read is past the limit, so an outage never lets checks run unbounded.
   */
  private async takeOne(redisKey: string, limit: number, countSql: string, params: unknown[]): Promise<boolean> {
    if (limit <= 0) return true;
    const counters = this.opts.counters;
    if (counters) {
      try {
        const n = await counters.incr(redisKey);
        // two days, so a count read just before midnight is never cut short
        if (n === 1) await counters.expire(redisKey, 2 * 86_400);
        return n > limit;
      } catch (err) {
        this.opts.log?.warn({ err: err instanceof Error ? err.message : String(err) }, 'picture check counter unavailable; counting in Postgres');
      }
    }
    try {
      const r = await this.pool.query<{ n: number }>(countSql, params);
      return (r.rows[0]?.n ?? 0) >= limit;
    } catch {
      return true;
    }
  }

  /** The service's checks today (UTC) against its daily limit. */
  private async limitReached(): Promise<boolean> {
    return this.takeOne(
      `${this.opts.counterPrefix ?? COUNTER_PREFIX}:${utcDay()}`,
      this.dailyLimit,
      `SELECT count(*)::int AS n FROM image_scans
        WHERE checked_by = 'auto' AND created_at >= date_trunc('day', now(), 'UTC') AND model_version NOT LIKE '%${REUSED_SUFFIX}'`,
      [],
    );
  }

  private personKey(uploaderId: string): string {
    return `${this.opts.counterPrefix ?? COUNTER_PREFIX}:${utcDay()}:${uploaderId}`;
  }

  /** Checks set aside for pictures this account is uploading together and not used yet, already in the day's count. */
  private setAsideKey(uploaderId: string): string {
    return `${this.personKey(uploaderId)}:set-aside`;
  }

  /** One account's checks today (UTC) as Postgres has them: one row a check, reused verdicts not counted. */
  private readonly personCountSql = `SELECT count(*)::int AS n FROM image_scans
        WHERE uploader_id = $1 AND created_at >= date_trunc('day', now(), 'UTC') AND model_version NOT LIKE '%${REUSED_SUFFIX}'`;

  /** This account's limit for the day: a member's when they have Hevalo+ now, else everyone's; unknown reads as everyone's. */
  async limitFor(uploaderId: string): Promise<number> {
    if (this.perMemberDaily === this.perUserDaily) return this.perUserDaily;
    try {
      const r = await this.pool.query<{ member: boolean | null }>(
        `SELECT ${premiumUntilSql('u')} > now() AS member FROM users u WHERE u.id = $1`,
        [uploaderId],
      );
      return r.rows[0]?.member === true ? this.perMemberDaily : this.perUserDaily;
    } catch {
      return this.perUserDaily;
    }
  }

  /**
   * One account's pictures today (UTC), checked or held, against its own daily limit. A check set aside for it by
   * `reserve` is used first, since it was counted when it was set aside.
   */
  private async overPersonLimit(uploaderId: string): Promise<boolean> {
    const counters = this.opts.counters;
    if (counters?.decrby && counters.incrby) {
      try {
        const left = await counters.decrby(this.setAsideKey(uploaderId), 1);
        if (left >= 0) return false;
        await counters.incrby(this.setAsideKey(uploaderId), 1);
      } catch {
        // counted below, as any picture is
      }
    }
    return this.takeOne(this.personKey(uploaderId), await this.limitFor(uploaderId), this.personCountSql, [uploaderId]);
  }

  /** Takes a check set aside for a picture that was turned away unchecked off the day's count again. */
  private async giveBack(uploaderId: string): Promise<void> {
    const counters = this.opts.counters;
    if (!counters?.get || !counters.decrby || !counters.incrby) return;
    try {
      const setAside = this.setAsideKey(uploaderId);
      if (Number((await counters.get(setAside)) ?? 0) <= 0) return;
      if ((await counters.decrby(setAside, 1)) >= 0) await counters.decrby(this.personKey(uploaderId), 1);
      else await counters.incrby(setAside, 1);
    } catch {
      // the account has one check fewer today
    }
  }

  /** How many new pictures this account may still have checked today, past any it has set aside for uploads on their way. */
  async allowance(uploaderId: string): Promise<CheckAllowance> {
    const limit = await this.limitFor(uploaderId);
    const counters = this.opts.counters;
    if (counters?.get) {
      try {
        return { limit, left: Math.max(0, limit - Number((await counters.get(this.personKey(uploaderId))) ?? 0)) };
      } catch {
        // read from Postgres below
      }
    }
    try {
      const r = await this.pool.query<{ n: number }>(this.personCountSql, [uploaderId]);
      return { limit, left: Math.max(0, limit - (r.rows[0]?.n ?? 0)) };
    } catch {
      return { limit, left: 0 };
    }
  }

  /**
   * Sets aside `count` of today's checks for pictures about to be uploaded together, all of them or none: asked for more
   * than are left, nothing is taken and the answer says how many are left. Set aside, they are counted now, and the
   * uploads that follow use them instead of counting again. While Redis is down nothing can be set aside, so this only
   * compares, and each upload is still counted on its own.
   */
  async reserve(uploaderId: string, count: number): Promise<CheckReservation> {
    const want = Math.max(1, Math.floor(count));
    const limit = await this.limitFor(uploaderId);
    const counters = this.opts.counters;
    if (counters?.get && counters.incrby && counters.decrby) {
      try {
        const key = this.personKey(uploaderId);
        const taken = await counters.incrby(key, want);
        if (taken === want) await counters.expire(key, 2 * 86_400);
        if (taken > limit) {
          await counters.decrby(key, want);
          return { ok: false, limit, left: Math.max(0, limit - (taken - want)), retryAfterSec: secondsToUtcMidnight() };
        }
        await counters.incrby(this.setAsideKey(uploaderId), want);
        await counters.expire(this.setAsideKey(uploaderId), 2 * 86_400);
        return { ok: true, limit, left: limit - taken };
      } catch (err) {
        this.opts.log?.warn({ err: err instanceof Error ? err.message : String(err) }, 'picture check counter unavailable; comparing with Postgres');
      }
    }
    const now = await this.allowance(uploaderId);
    return now.left >= want ? { ok: true, ...now, left: now.left - want } : { ok: false, ...now, retryAfterSec: secondsToUtcMidnight() };
  }

  /** Whether the account already has `MAX_WAITING_PER_UPLOADER` pictures waiting for a person; unknown reads as full. */
  private async waitingFull(uploaderId: string): Promise<boolean> {
    try {
      const r = await this.pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM (SELECT 1 FROM image_scans WHERE uploader_id = $1 AND status = 'pending' LIMIT $2) w`,
        [uploaderId, MAX_WAITING_PER_UPLOADER],
      );
      return (r.rows[0]?.n ?? 0) >= MAX_WAITING_PER_UPLOADER;
    } catch {
      return true;
    }
  }

  /** Write one check, in the caller's transaction; returns its id (the `reviewId` of a refusal). */
  async record(
    db: Executor,
    input: { key: string; surface: PictureSurface; check: PictureCheck; uploaderId: string | null; status?: 'pending' | 'actioned' | 'clear' },
  ): Promise<string> {
    const { check } = input;
    const scores = check.levels ? legacyScores(check.levels) : { nsfwScore: 0, violenceScore: 0, csamMatch: false };
    const reason: PictureRejectReason | null =
      check.outcome.state === 'refused' ? check.outcome.reason : check.outcome.state === 'child_safety' ? 'other' : null;
    const res = await db.query<{ id: string }>(
      `INSERT INTO image_scans
         (media_key, surface, nsfw_score, violence_score, csam_match, action, reasons, preserve_evidence, model_version, status,
          levels, checked_by, outcome, reason, uploader_id, input_tokens, output_tokens)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17) RETURNING id`,
      [
        input.key,
        input.surface,
        scores.nsfwScore,
        scores.violenceScore,
        scores.csamMatch,
        legacyAction(check.outcome),
        legacyReasons(check.levels, check.outcome),
        check.outcome.state === 'child_safety',
        check.model,
        input.status ?? rowStatus(check.outcome),
        check.levels ? JSON.stringify(check.levels) : null,
        check.checkedBy,
        check.outcome.state,
        reason,
        input.uploaderId,
        check.usage?.inputTokens ?? null,
        check.usage?.outputTokens ?? null,
      ],
    );
    return res.rows[0]!.id;
  }

  /** Every moderator is told once a (UTC) day that pictures now wait for people; staff words, in English like the console. */
  private async tellLimitReached(): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    if (this.limitToldOn === today) return;
    this.limitToldOn = today;
    this.opts.log?.error({ limit: this.dailyLimit }, 'picture check daily limit reached: pictures wait for a person until tomorrow (UTC)');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // one process tells, however many reach the limit together
      const lock = await client.query<{ ok: boolean }>(`SELECT pg_try_advisory_xact_lock(hashtext('picture-check-limit')) AS ok`);
      if (lock.rows[0]?.ok) {
        await client.query(
          `INSERT INTO notifications (user_id, category, title, body, data)
           SELECT u.id, 'safety', $1, $2, '{"kind":"picture_check_limit"}'::jsonb FROM users u
            WHERE u.deleted_at IS NULL AND u.roles && ARRAY['moderator','superadmin','admin']::text[]
              AND NOT EXISTS (SELECT 1 FROM notifications n
                               WHERE n.user_id = u.id AND n.data->>'kind' = 'picture_check_limit'
                                 AND n.created_at >= date_trunc('day', now(), 'UTC'))`,
          [
            'Pictures are waiting for people today',
            `The automatic picture check reached its daily limit (${this.dailyLimit}). Until midnight UTC every new picture waits on the Pictures page.`,
          ],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Pending image flags oldest-first: the "Automated flags" feed, each with the case it waits in when there is one. */
  async pending(limit = 50): Promise<PendingImageScan[]> {
    const res = await this.pool.query<{
      id: string; media_key: string; surface: string; action: string; reasons: string[];
      nsfw_score: string; violence_score: string; csam_match: boolean; preserve_evidence: boolean;
      model_version: string; created_at: Date; case_id: string | null;
    }>(
      `SELECT s.id, s.media_key, s.surface, s.action, s.reasons, s.nsfw_score, s.violence_score, s.csam_match,
              s.preserve_evidence, s.model_version, s.created_at,
              (SELECT c.id FROM moderation_cases c WHERE c.source = 'image_flag' AND c.source_ref = s.id::text
                ORDER BY c.created_at DESC LIMIT 1) AS case_id
       FROM image_scans s WHERE s.status = 'pending' ORDER BY s.created_at ASC LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id, mediaKey: r.media_key, surface: r.surface, action: r.action, reasons: r.reasons,
      nsfwScore: Number(r.nsfw_score), violenceScore: Number(r.violence_score), csamMatch: r.csam_match,
      preserveEvidence: r.preserve_evidence, modelVersion: r.model_version, createdAt: r.created_at, caseId: r.case_id,
    }));
  }

  /** Is this media cleared for public serving? */
  async isServable(mediaKey: string): Promise<boolean> {
    const res = await this.pool.query<{ scan_status: string; quarantined: boolean }>(
      `SELECT scan_status, quarantine_state IS NOT NULL AS quarantined FROM media_uploads WHERE key = $1`,
      [mediaKey],
    );
    return res.rows[0]?.scan_status === 'cleared' && !res.rows[0].quarantined;
  }
}
