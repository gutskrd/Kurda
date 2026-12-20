import { createHash } from 'node:crypto';
import type pg from 'pg';
import { assignVariant, type Variant } from './bucketing.js';
import { readExperiment, WEEK_ONE_DAYS, type VariantCount, type VariantResult } from './readout.js';
import type { AnalyticsService } from '../analytics/service.js';
import { LEARNING_XP_SOURCES } from '../xp/rules.js';

export interface ExperimentDef {
  key: string;
  description: string | null;
  enabled: boolean;
  variants: Variant[];
}

export interface UpsertExperimentInput {
  key: string;
  description?: string | null;
  enabled?: boolean;
  variants: Variant[];
}

interface ExperimentRow {
  key: string;
  description: string | null;
  enabled: boolean;
  variants: Variant[];
}

/**
 * A/B experiment assignment and config. `variant` resolves a user's bucket deterministically and logs one exposure
 * event per user and experiment, for accounts that agreed to analytics. A disabled experiment always resolves to
 * `control`.
 */
export class ExperimentService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly analytics?: AnalyticsService,
  ) {}

  /** The user's variant for one experiment, logging exposure. */
  async variant(userId: string, key: string): Promise<string> {
    const exp = await this.byKey(key);
    const assigned = exp && exp.enabled ? assignVariant(userId, key, exp.variants) : 'control';
    if (exp && exp.enabled && (await this.mayLogExposure(userId))) await this.logExposure(userId, key, assigned);
    return assigned;
  }

  /** All enabled experiments' assignments for a user (SDK bulk fetch). */
  async assignmentsFor(userId: string): Promise<Record<string, string>> {
    const res = await this.pool.query<ExperimentRow>(`SELECT * FROM experiments WHERE enabled = true`);
    const log = res.rows.length > 0 && (await this.mayLogExposure(userId));
    const out: Record<string, string> = {};
    for (const row of res.rows) out[row.key] = assignVariant(userId, row.key, row.variants);
    // every exposure in one ingest (one statement), not one each
    if (log) await this.logExposures(userId, Object.entries(out));
    return out;
  }

  /**
   * An exposure is an analytics event, so it is stored only with `analytics_consent`. The assignment needs no consent:
   * it is a hash of the id, recomputed on every call and stored nowhere.
   */
  private async mayLogExposure(userId: string): Promise<boolean> {
    return this.analytics !== undefined && (await this.analytics.hasConsent(userId));
  }

  async byKey(key: string): Promise<ExperimentDef | null> {
    const res = await this.pool.query<ExperimentRow>(`SELECT * FROM experiments WHERE key = $1`, [key]);
    const row = res.rows[0];
    return row ? { key: row.key, description: row.description, enabled: row.enabled, variants: row.variants } : null;
  }

  async list(): Promise<ExperimentDef[]> {
    const res = await this.pool.query<ExperimentRow>(`SELECT * FROM experiments ORDER BY key`);
    return res.rows.map((r) => ({ key: r.key, description: r.description, enabled: r.enabled, variants: r.variants }));
  }

  async upsert(input: UpsertExperimentInput): Promise<ExperimentDef> {
    const res = await this.pool.query<ExperimentRow>(
      `INSERT INTO experiments (key, description, enabled, variants)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (key) DO UPDATE SET
         description = EXCLUDED.description, enabled = EXCLUDED.enabled,
         variants = EXCLUDED.variants, updated_at = now()
       RETURNING *`,
      [input.key, input.description ?? null, input.enabled ?? true, JSON.stringify(input.variants)],
    );
    const row = res.rows[0]!;
    return { key: row.key, description: row.description, enabled: row.enabled, variants: row.variants };
  }

  /**
   * How each variant does on week one: everyone who saw it (one exposure per person, the first), counted from the UTC
   * day they first saw it, with the same learning days as the dashboards. Only accounts that agreed to analytics have
   * exposures; children's profiles are never counted. Variants no longer in the config still show while people saw
   * them. Null for an unknown experiment.
   */
  async results(key: string, now: Date = new Date()): Promise<VariantResult[] | null> {
    const exp = await this.byKey(key);
    if (!exp) return null;
    const res = await this.pool.query<VariantCount>(
      `WITH exposed AS (
         SELECT DISTINCT ON (e.user_id) e.user_id, e.payload->>'variant' AS variant, (e.received_at AT TIME ZONE 'UTC')::date AS day0
           FROM analytics_events e JOIN users u ON u.id = e.user_id
          WHERE e.type = 'experiment_exposure' AND e.payload->>'experiment' = $1 AND u.kind <> 'child'
          ORDER BY e.user_id, e.received_at
       ), settled AS (
         SELECT x.*, x.day0 + 7 <= ($3::timestamptz AT TIME ZONE 'UTC')::date AS done FROM exposed x
       )
       SELECT s.variant, COUNT(*)::int AS exposed, COUNT(*) FILTER (WHERE s.done)::int AS settled,
              COUNT(*) FILTER (WHERE s.done AND (
                SELECT COUNT(DISTINCT (l.created_at AT TIME ZONE 'UTC')::date) FROM xp_ledger l
                 WHERE l.user_id = s.user_id AND l.amount > 0 AND l.source = ANY($2)
                   AND l.created_at >= (s.day0::timestamp AT TIME ZONE 'UTC') AND l.created_at < ((s.day0 + 7)::timestamp AT TIME ZONE 'UTC')
              ) >= $4)::int AS reached
         FROM settled s GROUP BY s.variant`,
      [key, [...LEARNING_XP_SOURCES], now.toISOString(), WEEK_ONE_DAYS],
    );
    const counts = new Map(res.rows.map((r) => [r.variant, r]));
    for (const v of exp.variants) if (!counts.has(v.key)) counts.set(v.key, { variant: v.key, exposed: 0, settled: 0, reached: 0 });
    return readExperiment([...counts.values()]);
  }

  /** Kill switch: enable/disable without touching the variant config. */
  async setEnabled(key: string, enabled: boolean): Promise<boolean> {
    const res = await this.pool.query(`UPDATE experiments SET enabled = $2, updated_at = now() WHERE key = $1`, [key, enabled]);
    return (res.rowCount ?? 0) > 0;
  }

  private async logExposure(userId: string, key: string, variant: string): Promise<void> {
    await this.logExposures(userId, [[key, variant]]);
  }

  private async logExposures(userId: string, assigned: ReadonlyArray<readonly [string, string]>): Promise<void> {
    if (!this.analytics || assigned.length === 0) return;
    // deterministic id → one exposure row per (user, experiment); re-fetches dedupe
    await this.analytics.ingest(
      userId,
      assigned.map(([key, variant]) => ({
        eventId: exposureId(userId, key),
        type: 'experiment_exposure',
        payload: { experiment: key, variant },
      })),
    );
  }
}

/** Deterministic uuid-shaped exposure id so repeated exposure logs dedupe. */
function exposureId(userId: string, key: string): string {
  const hex = createHash('sha256').update(`exposure:${key}:${userId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
