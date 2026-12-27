/**
 * Everything the case view shows: the case, its reports with each reporter's track record, the reported person with
 * their sanctions, earlier cases and linked accounts, the notes, the history, sanctions and escalations, and short-lived
 * links to the evidence files.
 */
import type pg from 'pg';
import {
  reportCategoryFrom,
  type AdminUserReport,
  type CaseAuditEntry,
  type CaseDetail,
  type CaseNote,
  type CaseReportView,
  type CaseStatus,
  type CaseSubjectView,
  type EvidenceSnapshot,
  type ReportCategory,
  type ReportPriority,
  type ReportTargetType,
} from '@kurda/shared';
import { copyrightCaseInfo } from '../copyright/service.js';
import type { MediaStorage } from '../media/storage.js';
import { linkedEvidence } from '../net/evidence.js';
import { minorSql } from '../users/age.js';
import { unavailableSql } from './availability.js';
import { escalationViews, type EscalationRow } from './case-escalations.js';
import {
  CASE_PERSON_JOIN,
  CASE_PERSON_SELECT,
  ageBadge,
  assertNotCaseParty,
  toQueueItem,
  type CaseDeps,
  type CasePersonColumns,
  type CaseRow,
} from './case-rows.js';
import { mediaWhereabouts } from './quarantine.js';
import { safetyRecords } from './record.js';
import { toSanctionView, type SanctionRow } from './sanctions-service.js';
import { legacyReports } from './sources.js';
import type { Executor } from './tx.js';

/**
 * Everything the case view shows. With a viewer, refused to anyone the case is about or reported by, since it names
 * the reporters.
 */
export async function caseDetail(deps: CaseDeps, caseId: string, viewerId?: string): Promise<CaseDetail | null> {
  const { pool } = deps;
  const r = await pool.query<CaseRow & CasePersonColumns>(
    `SELECT c.*, ${CASE_PERSON_SELECT} FROM moderation_cases c ${CASE_PERSON_JOIN} WHERE c.id = $1`,
    [caseId],
  );
  const row = r.rows[0];
  if (!row) return null;
  if (viewerId) await assertNotCaseParty(pool, row, viewerId);
  const now = new Date();

  const [reports, subject, notes, audit, sanctions, escalations, copyright] = await Promise.all([
    reportsFor(pool, row),
    row.subject_user_id ? subjectView(deps, row.subject_user_id, row.id) : Promise.resolve(null),
    notesFor(pool, row.id),
    auditFor(pool, row.id),
    // One decision's sanctions share a timestamp; the id only makes their order the same on every read.
    pool.query<SanctionRow>(`SELECT * FROM sanctions WHERE case_id = $1 ORDER BY created_at, id`, [row.id]),
    pool.query<EscalationRow>(`SELECT * FROM moderation_escalations WHERE case_id = $1 ORDER BY created_at`, [row.id]),
    copyrightCaseInfo(pool, row),
  ]);

  const keys = new Set<string>();
  for (const rep of reports) for (const k of (rep.evidence as Partial<EvidenceSnapshot>).mediaKeys ?? []) keys.add(k);
  const caseMedia = (row.evidence as { mediaKey?: unknown; audio?: unknown; mediaKeys?: unknown }) ?? {};
  for (const k of [caseMedia.mediaKey, caseMedia.audio]) if (typeof k === 'string' && k) keys.add(k);
  // a copyright case keeps the snapshot of its target on the case itself
  if (Array.isArray(caseMedia.mediaKeys)) for (const k of caseMedia.mediaKeys) if (typeof k === 'string' && k) keys.add(k);

  return {
    case: {
      ...toQueueItem(row, now),
      sourceRef: row.source_ref,
      policy: row.policy,
      resolution: row.resolution,
      resolutionNote: row.resolution_note,
      resolvedAt: row.resolved_at?.toISOString() ?? null,
      resolvedBy: row.resolved_by,
      evidence: row.evidence ?? {},
      contentRemoved: row.removed_content !== null,
      legalHold: row.legal_hold,
    },
    reports,
    subject,
    media: await signedMedia(pool, deps.storage(), [...keys]),
    notes,
    audit,
    sanctions: sanctions.rows.map((s) => toSanctionView(s, now)),
    escalations: await escalationViews(pool, deps.storage(), escalations.rows),
    copyright,
  };
}

async function reportsFor(pool: pg.Pool, c: CaseRow): Promise<CaseReportView[]> {
  if (c.source !== 'report') {
    const legacy = await legacyReports(pool, c);
    const people = await reporters(pool, legacy.map((l) => l.reporterId).filter((x): x is string => x !== null));
    return legacy.map((l) => ({
      id: l.id,
      category: reportCategoryFrom(l.category) ?? 'other',
      priority: c.priority,
      note: l.reason,
      status: l.status === 'open' ? 'open' : c.status === 'no_violation' ? 'no_violation' : 'actioned',
      createdAt: l.createdAt.toISOString(),
      weight: 1,
      reporter: l.reporterId ? people.get(l.reporterId) ?? null : null,
      evidence: { legacy: true, source: c.source, reason: l.reason },
    }));
  }
  const rows = await pool.query<{
    id: string; reporter_id: string | null; category: ReportCategory; priority: ReportPriority; note: string | null;
    status: CaseReportView['status']; created_at: Date; weight: string; evidence: EvidenceSnapshot;
  }>(
    `SELECT id, reporter_id, category, priority, note, status, created_at, weight, evidence
       FROM reports WHERE case_id = $1 ORDER BY created_at`,
    [c.id],
  );
  const people = await reporters(pool, rows.rows.map((r) => r.reporter_id).filter((x): x is string => x !== null));
  return rows.rows.map((r) => ({
    id: r.id,
    category: r.category,
    priority: r.priority,
    note: r.note,
    status: r.status,
    createdAt: r.created_at.toISOString(),
    weight: Number(r.weight),
    reporter: r.reporter_id ? people.get(r.reporter_id) ?? null : null,
    evidence: r.evidence,
  }));
}

/** Reporters with their badges and track record: accuracy, recent volume, age. */
async function reporters(pool: pg.Pool, ids: string[]): Promise<Map<string, NonNullable<CaseReportView['reporter']>>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const r = await pool.query<{
    id: string; username: string; created_at: Date; known: boolean; minor: boolean;
    decided: number; actioned: number; last30: number;
  }>(
    `SELECT u.id, u.username, u.created_at, u.birth_year IS NOT NULL AS known, ${minorSql('u')} AS minor,
            COALESCE(st.decided, 0)::int AS decided, COALESCE(st.actioned, 0)::int AS actioned, COALESCE(st.last30, 0)::int AS last30
       FROM users u
       LEFT JOIN LATERAL (
         SELECT count(*) FILTER (WHERE x.status <> 'open') AS decided,
                count(*) FILTER (WHERE x.status = 'actioned') AS actioned,
                count(*) FILTER (WHERE x.created_at > now() - interval '30 days') AS last30
           FROM reports x WHERE x.reporter_id = u.id
       ) st ON true
      WHERE u.id = ANY($1::uuid[])`,
    [unique],
  );
  return new Map(
    r.rows.map((p) => [
      p.id,
      {
        id: p.id,
        username: p.username,
        age: ageBadge(p.known, p.minor),
        accountCreatedAt: p.created_at.toISOString(),
        accuracyPercent: p.decided > 0 ? Math.round((p.actioned / p.decided) * 100) : null,
        reportsLast30Days: p.last30,
      },
    ]),
  );
}

async function subjectView(deps: CaseDeps, userId: string, caseId: string): Promise<CaseDetail['subject']> {
  const { pool } = deps;
  const u = await pool.query<{ id: string; username: string; display_name: string | null; bio: string | null; photo: boolean; created_at: Date; known: boolean; minor: boolean }>(
    `SELECT u.id, u.username, u.display_name, u.bio, u.profile_photo_key IS NOT NULL AS photo, u.created_at, u.birth_year IS NOT NULL AS known, ${minorSql('u')} AS minor FROM users u WHERE u.id = $1`,
    [userId],
  );
  const person = u.rows[0];
  if (!person) return null;
  const [sanctions, prior, linked, records, reports] = await Promise.all([
    deps.sanctions.forUser(userId),
    pool.query<{ id: string; status: CaseStatus; category: ReportCategory | null; created_at: Date; resolved_at: Date | null }>(
      `SELECT id, status, category, created_at, resolved_at FROM moderation_cases
        WHERE subject_user_id = $1 AND id <> $2 ORDER BY created_at DESC LIMIT 20`,
      [userId, caseId],
    ),
    linkedAccounts(pool, userId),
    safetyRecords(pool, [{ userId, except: [caseId] }]),
    pool.query<{ id: string; target_type: ReportTargetType; category: ReportCategory; status: AdminUserReport['status']; case_id: string | null; created_at: Date }>(
      `SELECT id, target_type, category, status, case_id, created_at FROM reports
        WHERE subject_user_id = $1 AND case_id IS DISTINCT FROM $2 ORDER BY created_at DESC LIMIT 30`,
      [userId, caseId],
    ),
  ]);
  return {
    id: person.id,
    username: person.username,
    age: ageBadge(person.known, person.minor),
    accountCreatedAt: person.created_at.toISOString(),
    displayName: person.display_name,
    bio: person.bio,
    hasPhoto: person.photo,
    record: records[0]!,
    priorReports: reports.rows.map((x) => ({
      id: x.id,
      targetType: x.target_type,
      category: x.category,
      status: x.status,
      caseId: x.case_id,
      createdAt: x.created_at.toISOString(),
    })),
    activeSanctions: sanctions.filter((s) => s.active || s.pendingApproval),
    pastSanctions: sanctions.filter((s) => !s.active && !s.pendingApproval),
    priorCases: prior.rows.map((p) => ({
      id: p.id,
      status: p.status,
      category: p.category,
      createdAt: p.created_at.toISOString(),
      resolvedAt: p.resolved_at?.toISOString() ?? null,
    })),
    linkedAccounts: linked,
  };
}

async function notesFor(pool: pg.Pool, caseId: string): Promise<CaseNote[]> {
  const r = await pool.query<{ id: string; author_id: string | null; username: string | null; body: string; created_at: Date }>(
    `SELECT n.id, n.author_id, u.username, n.body, n.created_at
       FROM moderation_case_notes n LEFT JOIN users u ON u.id = n.author_id
      WHERE n.case_id = $1 ORDER BY n.created_at`,
    [caseId],
  );
  return r.rows.map((n) => ({
    id: n.id,
    authorId: n.author_id,
    authorUsername: n.username,
    text: n.body,
    createdAt: n.created_at.toISOString(),
  }));
}

/** The case's history: the decision log and the request audit, merged in time order. */
async function auditFor(pool: pg.Pool, caseId: string): Promise<CaseAuditEntry[]> {
  const r = await pool.query<{ at: Date; admin_id: string | null; action: string; detail: Record<string, unknown> | null }>(
    `SELECT created_at AS at, admin_id, action,
            jsonb_strip_nulls(jsonb_build_object('reason', reason, 'policy', policy, 'statement', statement,
                                                 'before', before, 'after', after, 'meta', meta)) AS detail
       FROM admin_actions WHERE case_id = $1
     UNION ALL
     SELECT created_at, admin_id, action, jsonb_strip_nulls(jsonb_build_object('reason', reason)) AS detail
       FROM admin_audit_log WHERE target_id = $2
     ORDER BY at`,
    [caseId, caseId],
  );
  return r.rows.map((a) => ({ at: a.at.toISOString(), adminId: a.admin_id, action: a.action, detail: a.detail }));
}

/**
 * Evidence media as five-minute signed links, to the private copy once a file is quarantined or while it was never
 * public (held or refused). The console shows them through `GET /admin/moderation/cases/:id/media`, which its image
 * policy allows; the links stay for tools that read the detail.
 */
async function signedMedia(pool: pg.Pool, storage: MediaStorage | null | undefined, keys: string[]): Promise<CaseDetail['media']> {
  if (keys.length === 0) return [];
  const where = await mediaWhereabouts(pool, keys);
  const kept = await pool.query<{ key: string; private_key: string }>(
    `SELECT key, private_key FROM media_uploads WHERE key = ANY($1::text[]) AND private_key IS NOT NULL`,
    [keys],
  );
  const privately = new Map(kept.rows.map((r) => [r.key, r.private_key]));
  const out: CaseDetail['media'] = [];
  for (const key of keys) {
    const m = where.get(key);
    let url: string | null = null;
    const own = privately.get(key);
    if (storage && own) {
      url = await storage.createEvidenceDownloadUrl(own, 300).catch(() => null);
    } else if (storage && m?.quarantine === 'done') {
      url = m.quarantineKey ? await storage.createEvidenceDownloadUrl(m.quarantineKey, 300).catch(() => null) : null;
    } else if (storage) {
      url = await storage.createDownloadUrl(key, 300).catch(() => null);
    }
    const sound = m?.soundMs ? { sound: { seconds: Math.round(m.soundMs / 1000), bars: m.soundBars ?? '' } } : {};
    out.push({ key, url, contentType: m?.contentType ?? null, quarantine: m?.quarantine ?? null, ...sound });
  }
  return out;
}

/**
 * Accounts that shared a device or network with this one, strongest first. What counts as a shared network (seen there
 * within two days of each other, on a network few accounts use) is defined in net/evidence.ts.
 */
export async function linkedAccounts(db: Executor, userId: string): Promise<CaseSubjectView['linkedAccounts']> {
  const evidence = await linkedEvidence(db, userId);
  if (evidence.length === 0) return [];
  const r = await db.query<{ id: string; username: string; banned: boolean }>(
    `SELECT u.id, u.username,
            ${unavailableSql('u')} AS banned
       FROM users u WHERE u.id = ANY($1::uuid[])`,
    [evidence.map((e) => e.userId)],
  );
  const users = new Map(r.rows.map((u) => [u.id, u]));
  return evidence
    .flatMap((e) => {
      const u = users.get(e.userId);
      return u ? [{ id: u.id, username: u.username, via: e.via, days: e.days, lastSeenTogether: e.lastSeenTogether, banned: u.banned }] : [];
    })
    .slice(0, 20);
}
