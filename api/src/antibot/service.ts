import type pg from 'pg';
import { confirmBot } from '../moderation/sources.js';
import { scoreAccount, type BotScore } from './scoring.js';
import { deriveSignals, FAST_GAP_MS, IMPOSSIBLE_GAP_MS, MIN_SAMPLE, WINDOW_DAYS, type SignalInput } from './signals.js';

export interface BotFlag {
  userId: string;
  score: number;
  tier: string;
  signals: unknown;
  computedAt: Date;
}

/** One account’s raw signal inputs as `gatherSql` reads them. */
interface GatheredRow {
  user_id: string;
  questions_answered: number | null;
  impossible_count: number | null;
  fast_count: number | null;
  rtt_anomaly_count: number | null;
  hours: number;
  devices: string | number;
}

/**
 * SQL for the raw signal inputs over the last week. Each lesson and review answer is timed against the one before it
 * in the same session, by when it was given, which an app that sends them together tells with each, and counted per
 * account; then come the distinct hours the account earned XP in and the most accounts any of its devices was seen
 * with. Lessons done offline are left out, since they do not tell the moment of each answer. `one` reads the account in `$1`, even with no answers; `active` reads every
 * account with at least `$1` answers.
 */
function gatherSql(scope: 'one' | 'active'): string {
  const since = `now() - interval '${WINDOW_DAYS} days'`;
  const user = scope === 'one' ? 'a.user_id' : 'c.user_id';
  return `WITH answers AS (
      SELECT s.user_id, s.id AS session_id, a.answered_at
        FROM lesson_sessions s JOIN session_answers a ON a.session_id = s.id
       WHERE s.started_at > ${since} ${scope === 'one' ? 'AND s.user_id = $1' : ''}
         AND NOT EXISTS (SELECT 1 FROM offline_attempts o WHERE o.session_id = s.id)
      UNION ALL
      SELECT p.user_id, p.id, a.answered_at
        FROM practice_sessions p JOIN practice_answers a ON a.session_id = p.id
       WHERE p.created_at > ${since} ${scope === 'one' ? 'AND p.user_id = $1' : ''}
    ), gaps AS (
      SELECT user_id, EXTRACT(EPOCH FROM answered_at - lag(answered_at) OVER (PARTITION BY session_id ORDER BY answered_at)) * 1000 AS gap_ms
        FROM answers
    ), paced AS (
      SELECT user_id, COUNT(*)::int AS answered,
             COUNT(*) FILTER (WHERE gap_ms < ${IMPOSSIBLE_GAP_MS})::int AS impossible,
             COUNT(*) FILTER (WHERE gap_ms < ${FAST_GAP_MS})::int AS fast
        FROM gaps GROUP BY user_id
    )
    SELECT ${user} AS user_id, c.answered AS questions_answered, c.impossible AS impossible_count, c.fast AS fast_count,
      0 AS rtt_anomaly_count,
      (SELECT COUNT(DISTINCT EXTRACT(HOUR FROM x.created_at))::int FROM xp_ledger x
        WHERE x.user_id = ${user} AND x.created_at > ${since}) AS hours,
      (SELECT COALESCE(MAX(cnt), 0) FROM (
         SELECT COUNT(DISTINCT rd2.user_id) AS cnt
           FROM risk_decisions rd
           JOIN risk_decisions rd2 ON rd2.device_hash = rd.device_hash
          WHERE rd.user_id = ${user} AND rd.device_hash IS NOT NULL
          GROUP BY rd.device_hash
       ) t) AS devices
    FROM ${scope === 'one' ? '(SELECT $1::uuid AS user_id) a LEFT JOIN paced c ON c.user_id = a.user_id' : 'paced c WHERE c.answered >= $1'}`;
}

function inputOf(row: GatheredRow): SignalInput {
  return {
    questionsAnswered: row.questions_answered ?? 0,
    impossibleCount: row.impossible_count ?? 0,
    fastCount: row.fast_count ?? 0,
    rttAnomalyCount: row.rtt_anomaly_count ?? 0,
    distinctActiveHours: Number(row.hours ?? 0),
    deviceAccountCount: Number(row.devices ?? 0),
  };
}

/**
 * Bot detection. The daily scoring job (jobs/antibot-jobs.ts) gathers each account's signals, scores them with the pure
 * core and stores the verdict. `challenge` accounts pass a human check before their next lesson; `flagged` ones wait for
 * a person who can confirm and reverse their XP through the ledger, or clear a false positive.
 */
export class BotDetectionService {
  constructor(private readonly pool: pg.Pool) {}

  /** Score one account and persist the verdict. */
  async scoreUser(userId: string): Promise<BotScore> {
    const rows = await this.pool.query<GatheredRow>(gatherSql('one'), [userId]);
    const [scored] = await this.persist(rows.rows);
    return scored!;
  }

  /** Scores every account with enough answers in the last week, in one read and one write, and returns how many. */
  async scoreActive(): Promise<number> {
    const rows = await this.pool.query<GatheredRow>(gatherSql('active'), [MIN_SAMPLE]);
    await this.persist(rows.rows);
    return rows.rows.length;
  }

  /** Score each gathered account and write the verdicts, all in one statement. */
  private async persist(rows: readonly GatheredRow[]): Promise<BotScore[]> {
    const scored = rows.map((row) => {
      const input = inputOf(row);
      const signals = deriveSignals(input);
      return { userId: row.user_id, result: scoreAccount(signals), signals: { ...signals, raw: input } };
    });
    if (scored.length === 0) return [];
    await this.pool.query(
      `INSERT INTO bot_scores (user_id, score, tier, signals, challenge, flagged)
       SELECT v.user_id, v.score, v.tier, v.signals, v.challenge, v.flagged
         FROM jsonb_to_recordset($1::jsonb) AS v(user_id uuid, score numeric, tier text, signals jsonb, challenge boolean, flagged boolean)
       ON CONFLICT (user_id) DO UPDATE SET
         score = EXCLUDED.score, tier = EXCLUDED.tier, signals = EXCLUDED.signals,
         challenge = EXCLUDED.challenge, flagged = EXCLUDED.flagged, computed_at = now(),
         -- a confirmed bot stays confirmed; anything else re-activates on re-score
         status = CASE WHEN bot_scores.status = 'confirmed' THEN 'confirmed' ELSE 'active' END,
         resolved_at = CASE WHEN bot_scores.status = 'confirmed' THEN bot_scores.resolved_at ELSE NULL END`,
      [
        JSON.stringify(
          scored.map((x) => ({
            user_id: x.userId,
            score: x.result.score,
            tier: x.result.tier,
            signals: x.signals,
            challenge: x.result.challenge,
            flagged: x.result.flagged,
          })),
        ),
      ],
    );
    return scored.map((x) => x.result);
  }

  /** Whether this account owes the human check before its next lesson, review or download (antibot/human-check.ts). */
  async requiresChallenge(userId: string): Promise<boolean> {
    const res = await this.pool.query<{ challenge: boolean }>(
      `SELECT challenge FROM bot_scores WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
    return res.rows[0]?.challenge ?? false;
  }

  /**
   * A person passed the check the verdict asked for: the account goes on until the next daily scoring, which asks again
   * only if its answers still look automated. Says whether a check was owed.
   */
  async passChallenge(userId: string): Promise<boolean> {
    const res = await this.pool.query(`UPDATE bot_scores SET challenge = false WHERE user_id = $1 AND status = 'active' AND challenge`, [userId]);
    return (res.rowCount ?? 0) > 0;
  }

  /** Flagged accounts awaiting review, most suspicious first. */
  async flaggedForReview(limit = 50): Promise<BotFlag[]> {
    const res = await this.pool.query<{ user_id: string; score: string; tier: string; signals: unknown; computed_at: Date }>(
      `SELECT user_id, score, tier, signals, computed_at FROM bot_scores
       WHERE flagged = true AND status = 'active' ORDER BY score DESC LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      userId: r.user_id, score: Number(r.score), tier: r.tier, signals: r.signals, computedAt: r.computed_at,
    }));
  }

  /**
   * Confirms a flagged account as a bot: reverses its XP with a compensating ledger entry and marks the verdict
   * confirmed. Returns the XP reversed.
   */
  async confirmAndReverse(userId: string, adminId: string): Promise<number> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // The same steps the moderation queue takes for a confirmed bot; the ledger entry keeps users.xp equal to its sum.
      const xp = await confirmBot(client, userId, adminId);
      await client.query('COMMIT');
      return xp;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Clears a false positive, so the account is no longer challenged or flagged. */
  async clear(userId: string, adminId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE bot_scores SET status = 'cleared', challenge = false, flagged = false,
              resolved_at = now(), resolved_by = $2
       WHERE user_id = $1 AND status = 'active'`,
      [userId, adminId],
    );
    return (res.rowCount ?? 0) > 0;
  }

}
