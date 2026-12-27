/**
 * What the team has on file about somebody, in numbers: how often they were reported and by how many people, how often it
 * led to anything, and the warnings, removals, mutes and bans before. Every place where something of theirs is decided
 * shows it, so nobody has to leave the page to weigh a decision. One statement for a whole page of people.
 */
import type { RecordSpan, SafetyRecord } from '@kurda/shared';
import type { Executor } from './tx.js';

/** Whose record, and the case being looked at, which is not "before": two of them for a picture its reports hid. */
export interface RecordAsk {
  userId: string;
  except?: readonly [string, string?];
}

interface RecordRow {
  nth: number;
  reports: number;
  reporters: number;
  upheld: number;
  cleared: number;
  last_report: Date | null;
  warnings: number;
  removals: number;
  mutes: number;
  mute_seconds: number;
  mutes_lifted: number;
  muted_now: boolean;
  bans: number;
  ban_seconds: number;
  bans_lifted: number;
  banned_now: boolean;
  forever: boolean;
}

/** SQL: how long a sanction has been in force so far, in seconds: until it was lifted, ran out, or now. */
const SERVED = `GREATEST(0, EXTRACT(EPOCH FROM LEAST(COALESCE(s.revoked_at, 'infinity'), COALESCE(s.ends_at, 'infinity'), now()) - s.starts_at))`;
const MUTES = `s.kind IN ('chat_mute','post_mute','feature_limit')`;
const BANS = `s.kind IN ('suspension','permanent_ban')`;
const LIVE = `s.revoked_at IS NULL AND s.starts_at <= now() AND (s.ends_at IS NULL OR s.ends_at > now())`;

const span = (times: number, seconds: number, lifted: number, now: boolean, forever = false): RecordSpan => ({
  times,
  seconds: Math.round(seconds),
  lifted,
  now,
  forever,
});

/** The records asked for, in the order asked. */
export async function safetyRecords(db: Executor, asks: readonly RecordAsk[]): Promise<SafetyRecord[]> {
  if (asks.length === 0) return [];
  const r = await db.query<RecordRow>(
    `SELECT p.nth::int, r.*, s.*
       FROM unnest($1::uuid[], $2::uuid[], $3::uuid[]) WITH ORDINALITY AS p(user_id, this_case, its_reports, nth)
       CROSS JOIN LATERAL (
         SELECT count(*)::int AS reports, count(DISTINCT x.reporter_hash)::int AS reporters,
                count(*) FILTER (WHERE x.status = 'actioned')::int AS upheld,
                count(*) FILTER (WHERE x.status = 'no_violation')::int AS cleared, max(x.created_at) AS last_report
           FROM reports x WHERE x.subject_user_id = p.user_id AND (p.this_case IS NULL OR x.case_id IS DISTINCT FROM p.this_case)
            AND (p.its_reports IS NULL OR x.case_id IS DISTINCT FROM p.its_reports)) r
       CROSS JOIN LATERAL (
         SELECT count(*) FILTER (WHERE s.kind = 'warning')::int AS warnings,
                count(*) FILTER (WHERE s.kind = 'content_removal')::int AS removals,
                count(*) FILTER (WHERE ${MUTES})::int AS mutes,
                COALESCE(sum(${SERVED}) FILTER (WHERE ${MUTES}), 0)::float8 AS mute_seconds,
                count(*) FILTER (WHERE ${MUTES} AND s.revoked_at IS NOT NULL)::int AS mutes_lifted,
                COALESCE(bool_or(${LIVE}) FILTER (WHERE ${MUTES}), false) AS muted_now,
                count(*) FILTER (WHERE ${BANS})::int AS bans,
                COALESCE(sum(${SERVED}) FILTER (WHERE ${BANS}), 0)::float8 AS ban_seconds,
                count(*) FILTER (WHERE ${BANS} AND s.revoked_at IS NOT NULL)::int AS bans_lifted,
                COALESCE(bool_or(${LIVE}) FILTER (WHERE ${BANS}), false) AS banned_now,
                COALESCE(bool_or(${LIVE}) FILTER (WHERE s.kind = 'permanent_ban'), false) AS forever
           FROM sanctions s WHERE s.user_id = p.user_id AND (p.this_case IS NULL OR s.case_id IS DISTINCT FROM p.this_case)
            AND (p.its_reports IS NULL OR s.case_id IS DISTINCT FROM p.its_reports) AND NOT s.pending_approval) s
      ORDER BY p.nth`,
    [asks.map((a) => a.userId), asks.map((a) => a.except?.[0] ?? null), asks.map((a) => a.except?.[1] ?? null)],
  );
  return r.rows.map((x) => ({
    reports: x.reports,
    reporters: x.reporters,
    upheld: x.upheld,
    cleared: x.cleared,
    lastReportAt: x.last_report?.toISOString() ?? null,
    warnings: x.warnings,
    removals: x.removals,
    mutes: span(x.mutes, x.mute_seconds, x.mutes_lifted, x.muted_now),
    bans: span(x.bans, x.ban_seconds, x.bans_lifted, x.banned_now, x.forever),
  }));
}

/** The records of the people on a page of cases, by case; a case about nobody has none. */
export async function recordsByCase(db: Executor, cases: ReadonlyArray<{ caseId: string; userId: string | null; reportCaseId?: string | null }>): Promise<Map<string, SafetyRecord>> {
  const asked = cases.flatMap((c) => (c.userId ? [{ userId: c.userId, except: [c.caseId, c.reportCaseId ?? undefined] as const }] : []));
  const records = await safetyRecords(db, asked);
  return new Map(asked.map((c, i) => [c.except[0], records[i]!]));
}
