/**
 * Passing a case up: an ordinary escalation with its reason as a task, and the CSAM action, which hides and preserves
 * the content, closes the account and opens a filing task with hotline links; then the filing itself, and escalations
 * as the case view shows them, with where each preserved file is now.
 */
import { CSAM_REPORTING_LINKS, OPEN_CASE_STATUSES, type CaseEscalation, type CaseSanctionView, type CsamActionResult } from '@kurda/shared';
import type { MediaStorage } from '../media/storage.js';
import { AppError } from '../plugins/errors.js';
import { withdrawBan } from './ban-approvals.js';
import { finalizeCase } from './case-decision.js';
import { DEFAULT_STATEMENTS, assertNotCaseParty, evidenceMediaKeys, findCase, lockOpenCase, originFor, type CaseDeps } from './case-rows.js';
import { mediaOfRemoval, mediaRemovals, removeContent as removeContentOf, removedKeys, removeMedia, type RemovalRecord } from './content-removal.js';
import { mediaWhereabouts, requestQuarantine, runQuarantine } from './quarantine.js';
import { logAdminAction, type SanctionRow } from './sanctions-service.js';
import { inTransaction, type Executor } from './tx.js';

export interface EscalationRow {
  id: string;
  case_id: string;
  kind: 'csam' | 'escalation';
  reason: string | null;
  links: Array<{ label: string; url: string }>;
  media_keys: string[];
  status: 'open' | 'filed';
  reference: string | null;
  created_at: Date;
  filed_at: Date | null;
}

function toEscalation(e: EscalationRow, media: CaseEscalation['media']): CaseEscalation {
  return {
    id: e.id,
    kind: e.kind,
    reason: e.reason,
    links: e.links,
    status: e.status,
    reference: e.reference,
    createdAt: e.created_at.toISOString(),
    filedAt: e.filed_at?.toISOString() ?? null,
    media,
  };
}

/** Escalations as the API shows them, with where each CSAM file is now. */
export async function escalationViews(db: Executor, storage: MediaStorage | null | undefined, rows: EscalationRow[]): Promise<CaseEscalation[]> {
  const where = await mediaWhereabouts(db, [...new Set(rows.flatMap((e) => e.media_keys))]);
  return rows.map((e) =>
    toEscalation(
      e,
      e.media_keys.map((key) => {
        const m = where.get(key);
        const cdnPurged = m?.cdnPurged ?? null;
        return {
          key,
          quarantine: m?.quarantine ?? null,
          cdnPurged,
          publicUrl: cdnPurged === true || !storage ? null : storage.publicUrl(key),
        };
      }),
    ),
  );
}

/** Pass a case up: it stays in the queue, marked, with the reason as a task. */
export async function escalateCase(deps: CaseDeps, caseId: string, adminId: string, reason: string): Promise<CaseEscalation> {
  return inTransaction(deps.pool, async (client) => {
    const c = await lockOpenCase(client, caseId, adminId);
    const e = await client.query<EscalationRow>(
      `INSERT INTO moderation_escalations (case_id, kind, reason, created_by) VALUES ($1, 'escalation', $2, $3) RETURNING *`,
      [c.id, reason.trim(), adminId],
    );
    await client.query(
      `UPDATE moderation_cases SET status = 'escalated', claimed_by = NULL, lease_until = NULL, updated_at = now() WHERE id = $1`,
      [c.id],
    );
    await logAdminAction(client, {
      targetUserId: c.subject_user_id,
      adminId,
      action: 'case_escalate',
      reason,
      caseId: c.id,
      before: { status: c.status },
      after: { status: 'escalated' },
    });
    return (await escalationViews(client, deps.storage(), [e.rows[0]!]))[0]!;
  });
}

/**
 * Child sexual abuse material. Hides the content and every copy of its media everywhere (`removeMedia` per file:
 * every picture post and profile using it), moves the originals from the public bucket to private storage
 * (quarantine.ts; the bucket is public-read, so a database flag alone would leave the file on the CDN), keeps them
 * and the snapshot as evidence, closes the account for good (zero tolerance: at once, confirmed afterwards by a
 * second admin when there is one), and opens the filing task with hotline links and the files. Nothing is sent
 * outside Hevalo automatically.
 *
 * It does not wait for another moderator's claim or a pending second approval (the override is logged); only a party
 * to the case is refused.
 */
export async function csamAction(deps: CaseDeps, caseId: string, adminId: string, note?: string): Promise<CsamActionResult> {
  const { pool, sanctions } = deps;
  const done = await inTransaction(pool, async (client) => {
    const c = await findCase(client, caseId, true);
    if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
    if (c.resolution === 'csam') throw new AppError('ALREADY_DECIDED', 409, 'the CSAM action was already taken on this case');
    if (!(OPEN_CASE_STATUSES as readonly string[]).includes(c.status)) {
      throw new AppError('CASE_CLOSED', 409, 'this case is already decided; reopen it first');
    }
    await assertNotCaseParty(client, c, adminId);
    const overrodeClaimOf =
      c.claimed_by && c.claimed_by !== adminId && c.lease_until && c.lease_until.getTime() > Date.now() ? c.claimed_by : null;

    const parts: RemovalRecord[] = [];
    try {
      parts.push(await removeContentOf(client, c, adminId));
    } catch (err) {
      // a case about a person rather than a post still gets the rest
      if (!(err instanceof AppError && err.code === 'NOTHING_TO_REMOVE')) throw err;
    }
    const keys = new Set(await evidenceMediaKeys(client, c));
    for (const part of parts) for (const k of await mediaOfRemoval(client, part)) keys.add(k);
    for (const key of [...keys]) {
      if (parts.flatMap(mediaRemovals).some((p) => removedKeys(p).includes(key))) continue;
      const removal = await removeMedia(client, key);
      parts.push(removal);
      // the same picture under other keys is the same evidence, and leaves the public bucket too
      for (const k of removedKeys(removal)) keys.add(k);
    }
    await requestQuarantine(client, [...keys]);
    const removed: RemovalRecord | null = parts.length > 0 ? { type: 'csam', parts } : null;

    const applied: CaseSanctionView[] = [];
    if (c.subject_user_id) {
      // a ban still waiting for a second admin is replaced by this one, which
      // does not wait (another case it was decided on goes back to the queue)
      const waiting = await client.query<SanctionRow>(
        `SELECT * FROM sanctions WHERE user_id = $1 AND kind = 'permanent_ban' AND pending_approval AND revoked_at IS NULL`,
        [c.subject_user_id],
      );
      for (const w of waiting.rows) {
        await withdrawBan(client, sanctions, w, adminId, 'replaced by the CSAM action', { notify: false, reopen: w.case_id !== c.id });
      }
      const banned = await client.query(
        `SELECT 1 FROM sanctions s WHERE s.user_id = $1 AND s.kind = 'permanent_ban' AND s.revoked_at IS NULL AND NOT s.pending_approval`,
        [c.subject_user_id],
      );
      if (!banned.rowCount) {
        const out = await sanctions.apply(client, {
          userId: c.subject_user_id,
          kind: 'permanent_ban',
          policy: 'child_safety',
          statement: DEFAULT_STATEMENTS.csam,
          internalNote: note?.trim() || 'CSAM action',
          caseId: c.id,
          createdBy: adminId,
          origin: originFor(c.source, c.evidence),
          zeroTolerance: true,
          singleApproved: (await sanctions.moderatorCount()) < 2,
        });
        applied.push(out.sanction);
      }
    }

    const e = await client.query<EscalationRow>(
      `INSERT INTO moderation_escalations (case_id, kind, reason, links, media_keys, created_by)
       VALUES ($1, 'csam', $2, $3::jsonb, $4::text[], $5) RETURNING *`,
      [
        c.id,
        note?.trim() || 'File a report with the hotline for where the content or account is',
        JSON.stringify(CSAM_REPORTING_LINKS),
        [...keys],
        adminId,
      ],
    );
    await finalizeCase(client, c, 'actioned', adminId, true, removed !== null);
    await client.query(
      `UPDATE moderation_cases SET status = 'escalated', resolution = 'csam', policy = 'child_safety', resolved_by = $2,
              removed_content = COALESCE($3::jsonb, removed_content),
              claimed_by = NULL, lease_until = NULL, updated_at = now()
        WHERE id = $1`,
      [c.id, adminId, removed ? JSON.stringify(removed) : null],
    );
    await logAdminAction(client, {
      targetUserId: c.subject_user_id,
      adminId,
      action: 'csam',
      reason: note?.trim() || 'CSAM: hidden, preserved, banned, filing task opened',
      caseId: c.id,
      policy: 'child_safety',
      before: { status: c.status },
      after: { status: 'escalated', preservedMedia: [...keys] },
      meta: overrodeClaimOf ? { overrodeClaimOf } : {},
    });
    return { escalation: e.rows[0]!, sanctions: applied, keys: [...keys] };
  });

  // after the commit: off the public bucket now (what fails, the sweep retries)
  await runQuarantine(pool, deps.storage(), { keys: done.keys, log: deps.log });
  return {
    status: 'escalated',
    escalation: (await escalationViews(pool, deps.storage(), [done.escalation]))[0]!,
    sanctions: done.sanctions,
  };
}

/** The hotline report was filed: record its reference; a CSAM case is then done. */
export async function fileEscalation(deps: CaseDeps, escalationId: string, adminId: string, reference: string): Promise<CaseEscalation> {
  return inTransaction(deps.pool, async (client) => {
    const e = await client.query<EscalationRow>(
      `UPDATE moderation_escalations SET status = 'filed', reference = $3, filed_by = $2, filed_at = now()
        WHERE id = $1 AND status = 'open' RETURNING *`,
      [escalationId, adminId, reference.trim().slice(0, 500)],
    );
    const row = e.rows[0];
    if (!row) throw new AppError('NOT_FOUND', 404, 'no open escalation with that id');
    const open = await client.query(`SELECT 1 FROM moderation_escalations WHERE case_id = $1 AND status = 'open'`, [row.case_id]);
    if (!open.rowCount) {
      await client.query(
        `UPDATE moderation_cases SET status = 'actioned', resolved_at = now(), updated_at = now()
          WHERE id = $1 AND status = 'escalated' AND resolution = 'csam'`,
        [row.case_id],
      );
    }
    await logAdminAction(client, {
      targetUserId: null,
      adminId,
      action: 'case_escalate',
      reason: `filed: ${reference.trim().slice(0, 200)}`,
      caseId: row.case_id,
      after: { escalation: row.id, status: 'filed' },
    });
    return (await escalationViews(client, deps.storage(), [row]))[0]!;
  });
}
