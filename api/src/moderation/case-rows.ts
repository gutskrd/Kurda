/**
 * A moderation case as stored and as the queue shows it, the statements a decision falls back to, and the lookups and
 * checks every case action starts with: find the case, lock it open for a decision, refuse anyone who is part of it,
 * and list the files it holds as evidence.
 */
import type pg from 'pg';
import {
  CASE_SOURCE_GROUP,
  OPEN_CASE_STATUSES,
  type AgeBadge,
  type BanContentChoice,
  type CaseQueueItem,
  type CaseSource,
  type CaseStatus,
  type ReportCategory,
  type ReportPriority,
  type SanctionOrigin,
} from '@kurda/shared';
import type { MediaStorage } from '../media/storage.js';
import { AppError } from '../plugins/errors.js';
import { minorSql } from '../users/age.js';
import type { RemovalRecord } from './content-removal.js';
import { slaDueAt } from './rules.js';
import type { SanctionsService } from './sanctions-service.js';
import { reporterIdsOf, type CaseSourceRow } from './sources.js';
import type { Executor } from './tx.js';

export interface CaseRow extends CaseSourceRow {
  severity: number;
  summary: string;
  status: CaseStatus;
  claimed_by: string | null;
  claimed_at: Date | null;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: Date | null;
  source_created_at: Date;
  created_at: Date;
  priority: ReportPriority;
  category: ReportCategory | null;
  report_count: number;
  reporter_count: number;
  first_reported_at: Date;
  last_reported_at: Date;
  lease_until: Date | null;
  resolution_note: string | null;
  policy: ReportCategory | null;
  minor_involved: boolean;
  notify_reporters: boolean;
  removed_content: RemovalRecord | null;
  legal_hold: boolean;
}

/** Joined person columns the queue and the detail both read. */
export interface CasePersonColumns {
  subject_username: string | null;
  subject_created_at: Date | null;
  subject_known: boolean | null;
  subject_minor: boolean | null;
  claimer_username: string | null;
}

export const CASE_PERSON_SELECT = `
  su.username AS subject_username, su.created_at AS subject_created_at,
  su.birth_year IS NOT NULL AS subject_known, ${minorSql('su')} AS subject_minor,
  cu.username AS claimer_username`;
export const CASE_PERSON_JOIN = `
  LEFT JOIN users su ON su.id = c.subject_user_id
  LEFT JOIN users cu ON cu.id = c.claimed_by`;

export function ageBadge(known: boolean | null, minor: boolean | null): AgeBadge {
  if (!known) return 'unknown';
  return minor ? 'minor' : 'adult';
}

/** One case as the queue shows it. */
export function toQueueItem(r: CaseRow & CasePersonColumns, now: Date = new Date()): CaseQueueItem {
  const due = slaDueAt(r.priority, r.first_reported_at);
  const open = (OPEN_CASE_STATUSES as readonly string[]).includes(r.status);
  const leased = r.lease_until !== null && r.lease_until.getTime() > now.getTime();
  return {
    id: r.id,
    source: r.source,
    sourceGroup: CASE_SOURCE_GROUP[r.source],
    targetType: r.target_type,
    priority: r.priority,
    category: r.category,
    status: r.status,
    summary: r.summary,
    subject:
      r.subject_user_id && r.subject_username
        ? {
            id: r.subject_user_id,
            username: r.subject_username,
            age: ageBadge(r.subject_known, r.subject_minor),
            accountCreatedAt: r.subject_created_at!.toISOString(),
          }
        : null,
    reportCount: r.report_count,
    reporterCount: r.reporter_count,
    minorInvolved: r.minor_involved,
    firstReportedAt: r.first_reported_at.toISOString(),
    lastReportedAt: r.last_reported_at.toISOString(),
    slaDueAt: due.toISOString(),
    slaBreached: open && due.getTime() < now.getTime(),
    claimedBy: leased && r.claimed_by ? { id: r.claimed_by, username: r.claimer_username } : null,
    leaseUntil: leased ? r.lease_until!.toISOString() : null,
    severity: r.severity,
  };
}

/** The statement a decision falls back to when the old one-click resolve has none. */
export const DEFAULT_STATEMENTS = {
  warning: "A moderator found that something you shared breaks Hevalo's rules. Please keep Hevalo kind and safe.",
  content_removal: "A moderator found that something you shared breaks Hevalo's rules, so it was removed.",
  chat_mute: "A moderator found that your messages broke Hevalo's rules.",
  permanent_ban: "A moderator found that your account broke Hevalo's rules seriously or repeatedly.",
  csam: 'Your account was closed because content shared from it puts children at risk. This is never allowed on Hevalo.',
} as const;

// a copyright notice is a report from outside: the uploader is told it came from a complaint
const REPORT_SOURCES: ReadonlySet<CaseSource> = new Set(['report', 'chat_report', 'library_report', 'image_report', 'user_report', 'copyright']);

export function originFor(source: CaseSource, evidence?: Record<string, unknown> | null): SanctionOrigin {
  // a case staff opened by taking a post down came from them, not from a report or an automatic check
  if (evidence?.staffRemoval === true) return 'moderator';
  // a picture hidden after reports was taken down because people reported it
  if (source === 'image_flag' && evidence?.origin === 'reported') return 'report';
  return REPORT_SOURCES.has(source) ? 'report' : 'automatic';
}

/** What happens to a banned person's content, as a decision or the user page sends it. */
export interface BanContent {
  choice: BanContentChoice;
  includeMessages: boolean;
}

/** What the case modules share: the pool, the sanctions service, the bucket as it is when asked, and the log. */
export interface CaseDeps {
  pool: pg.Pool;
  sanctions: SanctionsService;
  /** looked up at each use, since an app's tests give it its bucket after the services are built */
  storage: () => MediaStorage | null | undefined;
  log?: { warn: (obj: unknown, msg: string) => void };
}

export async function findCase(db: Executor, caseId: string, forUpdate = false): Promise<CaseRow | null> {
  const r = await db.query<CaseRow>(`SELECT * FROM moderation_cases WHERE id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [caseId]);
  return r.rows[0] ?? null;
}

/** Nobody handles a case they are part of: the reported person, or one of its reporters. */
export async function assertNotCaseParty(db: Executor, c: CaseRow, adminId: string): Promise<void> {
  if (c.subject_user_id === adminId || (await reporterIdsOf(db, c)).includes(adminId)) {
    throw new AppError('CONFLICT_OF_INTEREST', 403, 'you are part of this case; another moderator must handle it');
  }
}

/** Lock an open case for a decision, enforcing the lease and the conflict-of-interest rule. */
export async function lockOpenCase(db: Executor, caseId: string, adminId: string): Promise<CaseRow> {
  const c = await findCase(db, caseId, true);
  if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
  if (c.status === 'needs_second_approval') {
    throw new AppError('PENDING_APPROVAL', 409, 'this case is waiting for a second admin to confirm a permanent ban');
  }
  if (!['open', 'in_review', 'escalated'].includes(c.status)) throw new AppError('CASE_CLOSED', 409, 'this case is already decided');
  if (c.claimed_by && c.claimed_by !== adminId && c.lease_until && c.lease_until.getTime() > Date.now()) {
    throw new AppError('CLAIMED_BY_OTHER', 409, 'another moderator holds this case', {
      claimedBy: c.claimed_by,
      leaseUntil: c.lease_until.toISOString(),
    });
  }
  await assertNotCaseParty(db, c, adminId);
  return c;
}

/** The media keys a case holds as evidence: its reports' snapshots and its own evidence. */
export async function evidenceMediaKeys(db: Executor, c: CaseRow): Promise<string[]> {
  const keys = new Set<string>();
  if (c.source === 'report') {
    const r = await db.query<{ k: string }>(
      `SELECT DISTINCT jsonb_array_elements_text(evidence->'mediaKeys') AS k FROM reports WHERE case_id = $1`,
      [c.id],
    );
    for (const row of r.rows) keys.add(row.k);
  }
  const ev = c.evidence as { mediaKey?: unknown; audio?: unknown; mediaKeys?: unknown };
  for (const k of [ev?.mediaKey, ev?.audio]) if (typeof k === 'string' && k) keys.add(k);
  if (Array.isArray(ev?.mediaKeys)) for (const k of ev.mediaKeys) if (typeof k === 'string' && k) keys.add(k);
  return [...keys];
}
