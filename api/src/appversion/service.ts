import type pg from 'pg';
import {
  APP_UPDATE_PLATFORMS,
  appUpdateFor,
  appVersionRuleProblem,
  compareAppVersions,
  type AppUpdate,
  type AppUpdatePlatform,
  type AppVersionRule,
  type AppVersionSettings,
} from '@kurda/shared';
import { NO_SECURITY_LOG, type SecurityRecorder } from '../security/log.js';

/** How long the versions are reused before asking the database again; every request from the phone app asks. */
const CACHE_MS = 5_000;

const NOTHING: AppVersionRule = { minimum: null, latest: null };

/** The versions as the admin sees them, with who last changed them. */
export interface AppVersionState {
  settings: AppVersionSettings;
  updatedAt: string | null;
  updatedBy: string | null;
}

export type AppVersionChange = { ok: true; state: AppVersionState } | { ok: false; status: number; code: string; message: string };

interface Row {
  platform: AppUpdatePlatform;
  minimum: string | null;
  latest: string | null;
  updated_at: Date;
  updated_by_name: string | null;
}

/**
 * The phone app versions a superadmin sets (migration 1751000930000; @kurda/shared app-update.ts): one row per store.
 * A database that cannot answer asks nothing of anyone, so an outage never locks people out of the app.
 */
export class AppVersionService {
  private cached: { at: number; settings: AppVersionSettings } | null = null;

  constructor(
    private readonly pool: pg.Pool,
    private readonly security: SecurityRecorder = NO_SECURITY_LOG,
  ) {}

  private async read(): Promise<{ settings: AppVersionSettings; rows: Row[] }> {
    const res = await this.pool.query<Row>(
      `SELECT v.platform, v.minimum, v.latest, v.updated_at, u.username AS updated_by_name
         FROM app_versions v LEFT JOIN users u ON u.id = v.updated_by`,
    );
    const settings: AppVersionSettings = { ios: NOTHING, android: NOTHING };
    for (const row of res.rows) settings[row.platform] = { minimum: row.minimum, latest: row.latest };
    this.cached = { at: Date.now(), settings };
    return { settings, rows: res.rows };
  }

  private async settings(): Promise<AppVersionSettings> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.settings;
    return (await this.read()).settings;
  }

  /** What the phone app at `version` on `platform` is told; null when it is up to date or the versions cannot be read. */
  async updateFor(platform: AppUpdatePlatform, version: string): Promise<AppUpdate | null> {
    const settings = await this.settings().catch(() => null);
    return settings ? appUpdateFor(version, settings[platform]) : null;
  }

  /** The versions, read fresh, for the admin. */
  async state(): Promise<AppVersionState> {
    const { settings, rows } = await this.read();
    const last = rows.reduce<Row | null>((a, r) => (!a || r.updated_at > a.updated_at ? r : a), null);
    return { settings, updatedAt: last?.updated_at.toISOString() ?? null, updatedBy: last?.updated_by_name ?? null };
  }

  /** Sets both stores' versions; empty text clears one. Raising the oldest allowed version goes in the security log. */
  async set(adminId: string, input: AppVersionSettings): Promise<AppVersionChange> {
    const next = {} as AppVersionSettings;
    for (const platform of APP_UPDATE_PLATFORMS) {
      const rule = { minimum: input[platform].minimum?.trim() || null, latest: input[platform].latest?.trim() || null };
      const problem = appVersionRuleProblem(rule);
      if (problem) return { ok: false, status: 400, code: 'INVALID_VERSION', message: `${platform === 'ios' ? 'iPhone' : 'Android'}: ${problem}` };
      next[platform] = rule;
    }
    const before = await this.read();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const platform of APP_UPDATE_PLATFORMS) {
        await client.query(
          `INSERT INTO app_versions (platform, minimum, latest, updated_by, updated_at) VALUES ($1, $2, $3, $4, now())
           ON CONFLICT (platform) DO UPDATE SET minimum = EXCLUDED.minimum, latest = EXCLUDED.latest, updated_by = EXCLUDED.updated_by,
             updated_at = now()
           WHERE app_versions.minimum IS DISTINCT FROM EXCLUDED.minimum OR app_versions.latest IS DISTINCT FROM EXCLUDED.latest`,
          [platform, next[platform].minimum, next[platform].latest, adminId],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    // Raising the floor shuts older apps out until they update, so nobody learns of it from users.
    const raised = APP_UPDATE_PLATFORMS.filter((p) => {
      const was = before.settings[p].minimum;
      const now = next[p].minimum;
      return now !== null && (was === null || compareAppVersions(now, was) > 0);
    });
    if (raised.length) {
      void this.security.record('console.app_update_required', {
        userId: adminId,
        details: Object.fromEntries(raised.map((p) => [p, { from: before.settings[p].minimum, to: next[p].minimum }])),
      });
    }
    return { ok: true, state: await this.state() };
  }
}
