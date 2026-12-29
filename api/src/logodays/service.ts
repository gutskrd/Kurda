import type pg from 'pg';
import { LOGO_MOODS, LOGO_SHOWN_DAYS, addDays, isLogoMood, logoTimes, type LogoDay, type LogoMood, type LogoTime } from '@kurda/shared';

/** How long the days are reused before the database is asked again: every reading of an account asks. */
const CACHE_MS = 60_000;
/** How long a face stays on the phone of the member of staff who tries it. */
const TRY_HOURS = 24;

interface Row {
  mood: string;
  starts: string | null;
  ends: string | null;
  active: boolean;
  shown_from: string | null;
  shown_until: string | null;
  tried_by: string | null;
  tried_until: Date | null;
}

/** The days as the console shows them, and the face its reader tries on their own phone. */
export interface LogoDaysState {
  days: LogoDay[];
  tried: LogoMood | null;
}

export type LogoDaysChange = { ok: true; state: LogoDaysState } | { ok: false; message: string };

const utcDay = (at = new Date()): string => at.toISOString().slice(0, 10);

/**
 * When Hevalo's logo wears its other faces (migration 1751001680000; @kurda/shared logo-days.ts). An account is told of
 * the times to come with the rest of itself (`GET /me`), and the phone wears each by its own calendar.
 */
export class LogoDaysService {
  private cached: { at: number; rows: Row[] } | null = null;

  constructor(private readonly pool: pg.Pool) {}

  private async read(): Promise<Row[]> {
    const { rows } = await this.pool.query<Row>(
      `SELECT mood, starts, ends, active, shown_from::text, shown_until::text, tried_by, tried_until FROM logo_days`,
    );
    this.cached = { at: Date.now(), rows };
    return rows;
  }

  private days(rows: readonly Row[]): LogoDay[] {
    const by = new Map(rows.map((r) => [r.mood, r]));
    return LOGO_MOODS.map((mood) => {
      const r = by.get(mood);
      return { mood, starts: r?.starts ?? null, ends: r?.ends ?? null, active: r?.active ?? false, shownFrom: r?.shown_from ?? null, shownUntil: r?.shown_until ?? null };
    });
  }

  private triedBy(rows: readonly Row[], userId: string): LogoMood | null {
    const row = rows.find((r) => r.tried_by === userId && r.tried_until !== null && r.tried_until.getTime() > Date.now());
    return row && isLogoMood(row.mood) ? row.mood : null;
  }

  /** The times to come for one account. Without an answer from the database the logo keeps its usual face. */
  async times(userId: string): Promise<LogoTime[]> {
    const fresh = this.cached && Date.now() - this.cached.at < CACHE_MS ? this.cached.rows : null;
    const rows = fresh ?? (await this.read().catch(() => []));
    // A day more behind and ahead, for the places where it is still yesterday or already tomorrow.
    const yesterday = addDays(utcDay(), -1);
    const tried = this.triedBy(rows, userId);
    return [...(tried ? [{ mood: tried, from: yesterday, until: addDays(yesterday, 2) }] : []), ...logoTimes(this.days(rows), yesterday)];
  }

  async state(adminId: string): Promise<LogoDaysState> {
    const rows = await this.read();
    const today = utcDay();
    const days = this.days(rows).map((d) => (d.shownUntil && d.shownUntil < today ? { ...d, shownFrom: null, shownUntil: null } : d));
    return { days, tried: this.triedBy(rows, adminId) };
  }

  /** Sets a face's own days and whether it is worn on them. */
  async setDays(adminId: string, mood: LogoMood, days: { starts: string | null; ends: string | null; active: boolean }): Promise<LogoDaysChange> {
    if ((days.starts === null) !== (days.ends === null)) return { ok: false, message: 'Give both its first and its last day' };
    if (days.active && days.starts === null) return { ok: false, message: 'Give its days first' };
    await this.pool.query(`UPDATE logo_days SET starts = $2, ends = $3, active = $4, updated_by = $5, updated_at = now() WHERE mood = $1`, [
      mood, days.starts, days.ends, days.active, adminId,
    ]);
    return { ok: true, state: await this.state(adminId) };
  }

  /** Shows one face to everyone from today to `until`, in place of any other; null goes back to the calendar. */
  async show(adminId: string, mood: LogoMood | null, until: string | null): Promise<LogoDaysChange> {
    const today = utcDay();
    if (mood && (!until || until < today || until > addDays(today, LOGO_SHOWN_DAYS))) {
      return { ok: false, message: `Choose a last day from today to ${LOGO_SHOWN_DAYS} days ahead` };
    }
    await this.pool.query(
      `UPDATE logo_days SET shown_from = CASE WHEN mood = $1 THEN $2::date END, shown_until = CASE WHEN mood = $1 THEN $3::date END, updated_by = $4, updated_at = now()
        WHERE mood = $1 OR shown_until IS NOT NULL`,
      [mood, today, until, adminId],
    );
    return { ok: true, state: await this.state(adminId) };
  }

  /** Puts a face on this member of staff's own phone for a day, where nobody else sees it; null takes it off. */
  async tryOut(adminId: string, mood: LogoMood | null): Promise<LogoDaysChange> {
    await this.pool.query(
      `UPDATE logo_days SET tried_by = CASE WHEN mood = $1 THEN $2::uuid END, tried_until = CASE WHEN mood = $1 THEN now() + make_interval(hours => $3) END
        WHERE mood = $1 OR tried_by = $2`,
      [mood, adminId, TRY_HOURS],
    );
    return { ok: true, state: await this.state(adminId) };
  }
}

const services = new WeakMap<pg.Pool, LogoDaysService>();

/** The one service of a database, so a change in the console is told to the next account that is read. */
export function logoDaysOf(pool: pg.Pool): LogoDaysService {
  const known = services.get(pool);
  if (known) return known;
  const made = new LogoDaysService(pool);
  services.set(pool, made);
  return made;
}
