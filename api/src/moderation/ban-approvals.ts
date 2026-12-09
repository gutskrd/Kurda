/**
 * The second approval of permanent bans: the list of bans waiting, a second admin confirming one, rejecting or
 * withdrawing one, and the sweep that lets a ban nobody confirmed within 72 hours lapse. A ban that does not stand sends
 * its case back to the queue.
 */
import type pg from 'pg';
import { SECOND_APPROVAL_HOURS, type CaseSanctionView, type PendingApproval } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { finalizeCase } from './case-decision.js';
import { assertNotCaseParty, findCase, type BanContent } from './case-rows.js';
import { logAdminAction, toSanctionView, type SanctionRow, type SanctionsService } from './sanctions-service.js';
import { inTransaction, type Executor } from './tx.js';

/** Permanent bans waiting for a second admin, and zero-tolerance ones awaiting confirmation. */
export async function pendingApprovals(pool: pg.Pool): Promise<PendingApproval[]> {
  const r = await pool.query<SanctionRow & { username: string | null }>(
    `SELECT s.*, u.username FROM sanctions s LEFT JOIN users u ON u.id = s.user_id
      WHERE s.kind = 'permanent_ban' AND s.revoked_at IS NULL AND s.approved_at IS NULL AND NOT s.single_approved
      ORDER BY s.created_at`,
  );
  return r.rows.map((row) => ({
    sanction: toSanctionView(row),
    user: row.user_id && row.username ? { id: row.user_id, username: row.username } : null,
    caseId: row.case_id,
    expiresAt: new Date(row.created_at.getTime() + SECOND_APPROVAL_HOURS * 3_600_000).toISOString(),
    inForce: !row.pending_approval,
  }));
}

/**
 * A second admin confirms a permanent ban. Not the admin who asked for it, nor anyone the case is about or reported
 * by.
 */
export async function approveBan(pool: pg.Pool, sanctions: SanctionsService, sanctionId: string, adminId: string): Promise<CaseSanctionView> {
  return inTransaction(pool, async (client) => {
    const s = await lockUnconfirmedBan(client, sanctions, sanctionId);
    if (s.created_by === adminId) throw new AppError('SAME_ADMIN', 403, 'a second admin has to confirm this ban');
    await assertNotPartyToBan(client, s, adminId);
    if (s.pending_approval && s.created_at.getTime() + SECOND_APPROVAL_HOURS * 3_600_000 < Date.now()) {
      throw new AppError('APPROVAL_EXPIRED', 409, 'the 72 hours to confirm this ban have passed');
    }
    const wasPending = s.pending_approval;
    const updated = await client.query<SanctionRow>(
      `UPDATE sanctions SET approved_by = $2, approved_at = now(), pending_approval = false,
              starts_at = CASE WHEN pending_approval THEN now() ELSE starts_at END
        WHERE id = $1 RETURNING *`,
      [sanctionId, adminId],
    );
    const row = updated.rows[0]!;
    if (wasPending && row.user_id) {
      // the signals are read again before the sessions end (which takes the push tokens)
      await sanctions.registerSignals(client, row.user_id, row.id, null);
      await sanctions.endSessions(client, row.user_id);
      // the emergency suspension has done its job; the ban replaces it, and takes over its content choice
      const emergency = (row.meta as { emergencySanctionId?: string }).emergencySanctionId;
      let content: BanContent | null = null;
      if (emergency) {
        const moved = await client.query<{ choice: 'hide' | 'remove'; include_messages: boolean }>(
          `UPDATE ban_takedowns SET sanction_id = $2 WHERE sanction_id = $1 AND state = 'hidden' RETURNING choice, include_messages`,
          [emergency, row.id],
        );
        if (moved.rows[0]) content = { choice: moved.rows[0].choice, includeMessages: moved.rows[0].include_messages };
        const e = await client.query<{ revoked_at: Date | null }>(`SELECT revoked_at FROM sanctions WHERE id = $1`, [emergency]);
        if (e.rows[0] && e.rows[0].revoked_at === null) {
          await sanctions.revoke(client, emergency, adminId, 'replaced by the confirmed permanent ban', {
            notify: false,
            auditAction: 'approve_ban',
          });
        }
      }
      await sanctions.syncEnforcedColumns(client, row.user_id);
      await sanctions.announce(client, row, sanctions.noticeFor(row, content));
    }
    await logAdminAction(client, {
      targetUserId: row.user_id,
      adminId,
      action: 'approve_ban',
      reason: wasPending ? 'second approval of a permanent ban' : 'confirmation of a zero-tolerance ban',
      caseId: row.case_id,
      sanctionId: row.id,
      policy: row.policy,
    });
    if (row.case_id) {
      const c = await findCase(client, row.case_id, true);
      if (c && c.status === 'needs_second_approval') {
        // the decision removed what it removed when it was made; the approval only confirms the ban
        await finalizeCase(client, c, 'actioned', row.created_by, c.notify_reporters, c.removed_content !== null);
        await client.query(
          `UPDATE moderation_cases SET status = 'actioned', resolution = 'actioned', resolved_by = $2, resolved_at = now(), updated_at = now()
            WHERE id = $1`,
          [c.id, row.created_by],
        );
      }
    }
    return toSanctionView(row);
  });
}

/**
 * Reject a permanent ban (or withdraw your own). A waiting one is dropped with its emergency suspension; a
 * zero-tolerance one in force is lifted. Either way the case returns to the queue.
 */
export async function rejectBan(pool: pg.Pool, sanctions: SanctionsService, sanctionId: string, adminId: string, reason: string): Promise<CaseSanctionView> {
  return inTransaction(pool, async (client) => {
    const s = await lockUnconfirmedBan(client, sanctions, sanctionId);
    await assertNotPartyToBan(client, s, adminId);
    const view = await withdrawBan(client, sanctions, s, adminId, reason);
    await logAdminAction(client, {
      targetUserId: s.user_id,
      adminId,
      action: 'reject_ban',
      reason,
      caseId: s.case_id,
      sanctionId: s.id,
      policy: s.policy,
    });
    return view;
  });
}

/** The sweep: permanent bans nobody confirmed within 72 hours lapse, and their cases reopen. */
export async function expireUnconfirmedBans(pool: pg.Pool, sanctions: SanctionsService): Promise<number> {
  const due = await pool.query<{ id: string }>(
    `SELECT id FROM sanctions
      WHERE kind = 'permanent_ban' AND pending_approval AND revoked_at IS NULL
        AND created_at < now() - make_interval(hours => $1::int)`,
    [SECOND_APPROVAL_HOURS],
  );
  for (const { id } of due.rows) {
    await inTransaction(pool, async (client) => {
      // confirmed, rejected or lifted since it was read: nothing to expire
      const s = await lockUnconfirmedBan(client, sanctions, id).catch((err: unknown) => {
        if (err instanceof AppError && err.code === 'NOT_FOUND') return null;
        throw err;
      });
      if (!s || !s.pending_approval) return;
      await withdrawBan(client, sanctions, s, null, 'not confirmed by a second admin within 72 hours');
      await logAdminAction(client, {
        targetUserId: s.user_id,
        adminId: null,
        action: 'reject_ban',
        reason: 'not confirmed by a second admin within 72 hours',
        caseId: s.case_id,
        sanctionId: s.id,
        policy: s.policy,
      });
    });
  }
  return due.rowCount ?? 0;
}

/** Lift a ban and its emergency suspension, and send its case back to the queue unless told not to. */
export async function withdrawBan(
  db: Executor,
  sanctions: SanctionsService,
  s: SanctionRow,
  adminId: string | null,
  reason: string,
  opts: { notify?: boolean; reopen?: boolean } = {},
): Promise<CaseSanctionView> {
  const revokeOpts = { auditAction: 'reject_ban', notify: opts.notify };
  const view = await sanctions.revoke(db, s.id, adminId, reason, revokeOpts);
  const emergency = (s.meta as { emergencySanctionId?: string }).emergencySanctionId;
  if (emergency) {
    const e = await db.query<{ revoked_at: Date | null }>(`SELECT revoked_at FROM sanctions WHERE id = $1`, [emergency]);
    if (e.rows[0] && e.rows[0].revoked_at === null) await sanctions.revoke(db, emergency, adminId, reason, revokeOpts);
  }
  if (s.case_id && opts.reopen !== false) {
    await db.query(
      `UPDATE moderation_cases SET status = 'open', resolution = NULL, resolved_by = NULL, resolved_at = NULL,
              resolution_note = $2, updated_at = now()
        WHERE id = $1 AND status IN ('needs_second_approval','actioned','escalated')
          AND NOT EXISTS (SELECT 1 FROM moderation_cases o WHERE o.source = moderation_cases.source
                            AND o.source_ref = moderation_cases.source_ref AND o.id <> moderation_cases.id
                            AND o.status IN ('open','in_review','needs_second_approval','escalated'))`,
      [s.case_id, `Permanent ban not confirmed: ${reason}`],
    );
  }
  return view;
}

/** The banned person, and the people in the ban's case, do not confirm or turn it down. */
async function assertNotPartyToBan(db: Executor, s: SanctionRow, adminId: string): Promise<void> {
  if (s.user_id === adminId) throw new AppError('CONFLICT_OF_INTEREST', 403, 'this ban is about you; another moderator must handle it');
  const c = s.case_id ? await findCase(db, s.case_id) : null;
  if (c) await assertNotCaseParty(db, c, adminId);
}

async function lockUnconfirmedBan(db: Executor, sanctions: SanctionsService, sanctionId: string): Promise<SanctionRow> {
  // the person first, then the ban (the sanctions service's lock order)
  await sanctions.lockOwnerOf(db, sanctionId);
  const r = await db.query<SanctionRow>(`SELECT * FROM sanctions WHERE id = $1 FOR UPDATE`, [sanctionId]);
  const s = r.rows[0];
  if (!s || s.kind !== 'permanent_ban' || s.revoked_at || s.approved_at || s.single_approved) {
    throw new AppError('NOT_FOUND', 404, 'no permanent ban waiting for approval with that id');
  }
  return s;
}
