/**
 * A moderation case from claim to decision.
 * - **Claim**: a 15-minute lease, renewed by claiming again. Deciding needs the lease or an unclaimed case.
 * - **Decide**: an outcome, a rule, any actions on the reported person or reporters (false reports are sanctionable),
 *   removing the content, notifying reporters. `preview` returns the exact messages and changes nothing.
 * - **Permanent bans** wait for a second admin when there are two or more (with an emergency suspension meanwhile),
 *   apply at once for child safety (confirmed afterwards), and need the username typed with a single admin
 *   (ban-approvals.ts).
 * - **CSAM**: hide everywhere, preserve, zero-tolerance ban, and a filing task with hotline links; admins file by hand
 *   (case-escalations.ts).
 * - **Reopen**, **escalate**, **notes**, and the full **detail** for the case view (case-detail.ts).
 *
 * Nobody handles a case they are part of, as the reported person or a reporter (`assertNotParty`): they cannot open it
 * (the detail names reporters), claim it (a held lease would block everyone), note, decide, escalate, reopen, or
 * confirm or reject a ban on it, and the queue hides cases about the moderator.
 */
import type pg from 'pg';
import {
  CLAIM_LEASE_MINUTES,
  OPEN_CASE_STATUSES,
  SECOND_APPROVAL_HOURS,
  isSanctionKind,
  sameUsername,
  type ApplySanctionResult,
  type CaseDetail,
  type CaseEscalation,
  type CaseNote,
  type CaseSanctionView,
  type CaseStatus,
  type CsamActionResult,
  type DecideRequest,
  type DecideResult,
  type PendingApproval,
  type ReportCategory,
  type SanctionKind,
} from '@kurda/shared';
import type { MediaStorage } from '../media/storage.js';
import { AppError } from '../plugins/errors.js';
import { approveBan, expireUnconfirmedBans, pendingApprovals, rejectBan } from './ban-approvals.js';
import { closeLinked, finalizeCase, previewMessages, resolveActions } from './case-decision.js';
import { caseDetail } from './case-detail.js';
import { csamAction, escalateCase, fileEscalation } from './case-escalations.js';
import {
  DEFAULT_STATEMENTS,
  assertNotCaseParty,
  evidenceMediaKeys,
  findCase,
  lockOpenCase,
  type BanContent,
  type CaseDeps,
  type CaseRow,
} from './case-rows.js';
import {
  mediaRemovals,
  removableTarget,
  removeContent as removeContentOf,
  removedKeys,
  restoreContent,
  withdrawnKeys,
  type RemovalRecord,
} from './content-removal.js';
import { readStoredPicture, runHoldMoves, runPicturePublishing } from './picture-release.js';
import { requestQuarantine, runQuarantine } from './quarantine.js';
import { resolveTarget } from './evidence.js';
import { caringMessage } from './notices.js';
import { OPEN_CASE_PREDICATE } from './reports-service.js';
import { isZeroTolerance, permanentBanMode } from './rules.js';
import { deliverNotice, isBanKind, logAdminAction, type SanctionsService } from './sanctions-service.js';
import type { TakedownCounts } from './takedown.js';
import { assertDismissible, reopenSource, reporterIdsOf, type Outcome } from './sources.js';
import { inTransaction, type Executor } from './tx.js';

export {
  CASE_PERSON_JOIN,
  CASE_PERSON_SELECT,
  DEFAULT_STATEMENTS,
  toQueueItem,
  type BanContent,
  type CasePersonColumns,
  type CaseRow,
} from './case-rows.js';
export { linkedAccounts } from './case-detail.js';

/** A case decision, with what a ban of the reported person does to their content (Keep when absent). */
export type DecideInput = DecideRequest & { banContent?: BanContent };

/** The user page's sanction answer, with what a ban took down. */
export type SanctionUserResult = ApplySanctionResult & { takedown: TakedownCounts | null };

export interface CasesOptions {
  /** the bucket, or how to find it when it is set after the services are built (an app's tests do) */
  storage?: MediaStorage | null | (() => MediaStorage | null | undefined);
  /** after pictures are released: readers of letters that waited for them are told (pictures-service.ts) */
  afterRelease?: () => Promise<void>;
  log?: { warn: (obj: unknown, msg: string) => void };
}

export class CasesService {
  private readonly deps: CaseDeps;

  constructor(
    private readonly pool: pg.Pool,
    private readonly sanctions: SanctionsService,
    private readonly opts: CasesOptions = {},
  ) {
    this.deps = { pool, sanctions, storage: () => this.storage, log: opts.log };
  }

  private get storage(): MediaStorage | null | undefined {
    const s = this.opts.storage;
    return typeof s === 'function' ? s() : s;
  }

  /**
   * After a decision commits: pictures it took down leave the public bucket, and pictures it (or an appeal, or a lifted
   * removal) put back are copied to it. Whatever fails here, the five-minute sweep finishes.
   */
  async afterPictureDecision(quarantined: string[] = [], withdrawn: string[] = []): Promise<void> {
    await runQuarantine(this.pool, this.storage, { keys: quarantined, log: this.opts.log });
    await runHoldMoves(this.pool, this.storage, { keys: withdrawn, log: this.opts.log });
    await runPicturePublishing(this.pool, this.storage, { log: this.opts.log });
    await this.opts.afterRelease?.().catch((err) => this.opts.log?.warn({ err }, 'telling readers of released letters failed; the sweep will retry'));
  }

  /**
   * Lift a sanction from the admin page. Lifting a content removal puts the content back, as an overturned appeal does,
   * and makes a removed picture public again.
   */
  async revokeSanction(sanctionId: string, adminId: string, reason: string): Promise<CaseSanctionView> {
    const view = await inTransaction(this.pool, async (client) => {
      const lifted = await this.sanctions.revoke(client, sanctionId, adminId, reason);
      if (lifted.kind === 'content_removal' && lifted.caseId) {
        const c = await client.query<{ removed_content: RemovalRecord | null }>(
          `SELECT removed_content FROM moderation_cases WHERE id = $1 FOR UPDATE`,
          [lifted.caseId],
        );
        const removed = c.rows[0]?.removed_content;
        if (removed && removed.type !== 'csam') {
          await restoreContent(client, removed);
          await client.query(`UPDATE moderation_cases SET removed_content = NULL, resolution_note = $2, updated_at = now() WHERE id = $1`, [
            lifted.caseId,
            `Removal lifted: ${reason.trim().slice(0, 1000)}`,
          ]);
        }
      }
      return lifted;
    });
    await this.afterPictureDecision();
    return view;
  }

  /**
   * One of a case's evidence files as bytes, for the case view: only a file the case holds (its reports' snapshots, its
   * own evidence, what its decision took down), and never to someone the case is about or who reported it.
   */
  async evidenceFile(caseId: string, key: string, adminId: string): Promise<{ bytes: Buffer; contentType: string }> {
    const c = await this.find(this.pool, caseId);
    if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
    await this.assertNotParty(this.pool, c, adminId);
    const keys = new Set(await evidenceMediaKeys(this.pool, c));
    for (const m of mediaRemovals(c.removed_content)) for (const k of removedKeys(m)) keys.add(k);
    if (!keys.has(key)) throw new AppError('NOT_FOUND', 404, 'this case holds no such file');
    const file = await readStoredPicture(this.pool, this.storage, key);
    if (!file) throw new AppError('NOT_FOUND', 404, 'this file is not kept any more');
    return file;
  }

  // ---------------------------------------------------------------------------
  // Claim, release, notes
  // ---------------------------------------------------------------------------

  /** Claim (or refresh) the lease. Another admin's live lease is a 409. */
  async claim(caseId: string, adminId: string): Promise<{ leaseUntil: string }> {
    const found = await this.find(this.pool, caseId);
    if (!found) throw new AppError('NOT_FOUND', 404, 'no such case');
    await this.assertNotParty(this.pool, found, adminId);
    const res = await this.pool.query<{ lease_until: Date }>(
      `UPDATE moderation_cases
          SET claimed_by = $2,
              claimed_at = CASE WHEN claimed_by IS DISTINCT FROM $2 OR lease_until <= now() THEN now() ELSE claimed_at END,
              lease_until = now() + make_interval(mins => $3::int),
              status = CASE WHEN status = 'open' THEN 'in_review' ELSE status END,
              updated_at = now()
        WHERE id = $1 AND status IN ('open','in_review','needs_second_approval','escalated')
          AND (claimed_by IS NULL OR claimed_by = $2 OR lease_until IS NULL OR lease_until <= now())
        RETURNING lease_until`,
      [caseId, adminId, CLAIM_LEASE_MINUTES],
    );
    if (res.rows[0]) return { leaseUntil: res.rows[0].lease_until.toISOString() };
    const c = await this.find(this.pool, caseId);
    if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
    if (!(OPEN_CASE_STATUSES as readonly string[]).includes(c.status)) throw new AppError('CASE_CLOSED', 409, 'this case is closed');
    throw new AppError('ALREADY_CLAIMED', 409, 'another moderator is working on this case', {
      claimedBy: c.claimed_by,
      leaseUntil: c.lease_until?.toISOString() ?? null,
    });
  }

  /** Let go of a claim (your own only). */
  async release(caseId: string, adminId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE moderation_cases
          SET claimed_by = NULL, lease_until = NULL,
              status = CASE WHEN status = 'in_review' THEN 'open' ELSE status END, updated_at = now()
        WHERE id = $1 AND claimed_by = $2`,
      [caseId, adminId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async addNote(caseId: string, adminId: string, text: string): Promise<CaseNote> {
    const body = text.trim();
    if (!body) throw new AppError('NOTE_REQUIRED', 400, 'a note needs some text');
    const c = await this.find(this.pool, caseId);
    if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
    await this.assertNotParty(this.pool, c, adminId);
    const r = await this.pool.query<{ id: string; created_at: Date }>(
      `INSERT INTO moderation_case_notes (case_id, author_id, body) VALUES ($1, $2, $3) RETURNING id, created_at`,
      [caseId, adminId, body.slice(0, 4000)],
    );
    const who = await this.pool.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [adminId]);
    return {
      id: r.rows[0]!.id,
      authorId: adminId,
      authorUsername: who.rows[0]?.username ?? null,
      text: body.slice(0, 4000),
      createdAt: r.rows[0]!.created_at.toISOString(),
    };
  }

  // ---------------------------------------------------------------------------
  // Deciding
  // ---------------------------------------------------------------------------

  /**
   * Decide a case. Everything is validated before anything changes, so a refused decision leaves nothing half-applied;
   * `preview` stops there and returns the messages.
   */
  async decide(caseId: string, adminId: string, req: DecideInput): Promise<DecideResult> {
    const quarantined: string[] = [];
    const withdrawn: string[] = [];
    const result = await inTransaction(this.pool, async (client) => {
      const c = await lockOpenCase(client, caseId, adminId);
      if (req.banContent && req.banContent.choice === 'keep' && req.banContent.includeMessages) {
        throw new AppError('CONTENT_CHOICE_CONFLICT', 422, 'private messages are hidden with the rest of their content, not on their own');
      }
      if (c.resolution === 'csam') throw new AppError('ALREADY_DECIDED', 409, 'the CSAM action already decided this case');
      const outcome: Outcome = req.outcome;
      if (outcome === 'actioned' && !req.policy) throw new AppError('POLICY_REQUIRED', 400, 'say which rule was broken');
      const policy: ReportCategory = req.policy ?? c.category ?? 'other';
      // a content removal for the reported person is a removal, whichever way it was asked for
      const removeContent = req.removeContent || req.actions.some((a) => a.target === 'subject' && a.kind === 'content_removal');
      if (outcome === 'actioned' && req.actions.length === 0 && !removeContent) {
        throw new AppError('NOTHING_TO_APPLY', 422, 'an actioned decision needs an action or a removal');
      }
      if (outcome === 'no_violation' && req.removeContent) {
        throw new AppError('CONTRADICTORY_DECISION', 422, 'content that breaks no rule is not removed');
      }
      // checked before anything, so a preview never promises a removal the decision cannot make
      const removable = await removableTarget(client, c);
      if (removeContent && !removable) {
        throw new AppError('NOTHING_TO_REMOVE', 422, 'this case is not about a piece of content');
      }
      // a copyright notice about a post is upheld by taking the post down (notice and
      // takedown); a warning alone would leave the work up while its owner is told otherwise
      if (c.source === 'copyright' && outcome === 'actioned' && removable && !removeContent) {
        throw new AppError('CONTENT_REMOVAL_REQUIRED', 422, 'a copyright notice about a post is upheld by removing the post');
      }
      await assertDismissible(client, c, outcome);

      const reporters = new Set(await reporterIdsOf(client, c));
      const { actions: resolved, permanentBans } = await resolveActions(client, this.sanctions, c, req, {
        outcome,
        policy,
        removeContent,
        reporters,
        preview: req.preview === true,
      });
      const messages = previewMessages(resolved, outcome, req, reporters, req.banContent ?? null);
      if (req.preview) return { preview: true, status: c.status, messages, sanctions: [], permanentBans };

      const applied: CaseSanctionView[] = [];
      let needsApproval = false;
      for (const r of resolved) {
        const a = r.action;
        if (a.kind === 'caring_message') {
          await deliverNotice(client, r.userId, caringMessage(a.statement));
          await logAdminAction(client, {
            targetUserId: r.userId,
            adminId,
            action: 'caring_message',
            reason: a.statement?.trim() || 'caring message',
            caseId: c.id,
            policy: r.policy,
          });
          continue;
        }
        if (!isSanctionKind(a.kind)) continue;
        const common = {
          userId: r.userId,
          policy: r.policy,
          statement: a.statement ?? '',
          internalNote: req.note ?? null,
          caseId: c.id,
          createdBy: adminId,
          origin: r.origin,
        };
        // the content choice is the reported person's; a reporter's ban keeps what they shared
        const content = a.target === 'subject' && isBanKind(a.kind) ? (req.banContent ?? null) : null;
        if (a.kind === 'permanent_ban' && r.mode === 'second_approval') {
          // in force now: a suspension until a second admin confirms or the wait ends, which takes the content down at once
          const emergency = await this.sanctions.apply(client, {
            ...common,
            kind: 'suspension',
            durationHours: SECOND_APPROVAL_HOURS,
            meta: { emergencyFor: 'permanent_ban' },
            content,
          });
          const pending = await this.sanctions.apply(client, {
            ...common,
            kind: 'permanent_ban',
            pendingApproval: true,
            meta: { emergencySanctionId: emergency.sanction.id },
          });
          applied.push(emergency.sanction, pending.sanction);
          needsApproval = true;
        } else if (a.kind === 'permanent_ban') {
          const out = await this.sanctions.apply(client, {
            ...common,
            kind: 'permanent_ban',
            zeroTolerance: r.mode === 'zero_tolerance',
            // a zero-tolerance ban with nobody else to confirm it is single-approved too
            singleApproved: r.mode === 'single' || (r.mode === 'zero_tolerance' && (await this.sanctions.moderatorCount()) < 2),
            content,
          });
          applied.push(out.sanction);
        } else {
          const out = await this.sanctions.apply(client, { ...common, kind: a.kind, durationHours: a.durationHours ?? null, content });
          applied.push(out.sanction);
        }
      }

      let removed: RemovalRecord | null = null;
      if (removeContent) removed = await removeContentOf(client, c, adminId);
      // every picture a removal takes down leaves the public bucket
      quarantined.push(...mediaRemovals(removed).flatMap(removedKeys));
      await requestQuarantine(client, quarantined);
      // a removed post's own picture copies leave the public bucket too, without blocking the picture anywhere else
      withdrawn.push(...withdrawnKeys(removed));

      const status: CaseStatus = needsApproval ? 'needs_second_approval' : outcome;
      if (!needsApproval) await finalizeCase(client, c, outcome, adminId, req.notifyReporters, removed !== null);
      await client.query(
        `UPDATE moderation_cases SET
            status = $2, resolution = CASE WHEN $3 THEN NULL ELSE $4 END,
            resolved_by = CASE WHEN $3 THEN NULL ELSE $5::uuid END,
            resolved_at = CASE WHEN $3 THEN NULL ELSE now() END,
            policy = $6, resolution_note = $7, notify_reporters = $8,
            removed_content = COALESCE($9::jsonb, removed_content),
            claimed_by = NULL, lease_until = NULL, updated_at = now()
          WHERE id = $1`,
        [c.id, status, needsApproval, outcome, adminId, outcome === 'actioned' ? policy : req.policy ?? null, req.note?.trim() || null,
          req.notifyReporters, removed ? JSON.stringify(removed) : null],
      );
      if (!needsApproval) await closeLinked(client, c, outcome, adminId, removed !== null, policy);
      if (req.note?.trim()) {
        await client.query(`INSERT INTO moderation_case_notes (case_id, author_id, body) VALUES ($1, $2, $3)`, [
          c.id,
          adminId,
          req.note.trim().slice(0, 4000),
        ]);
      }
      await logAdminAction(client, {
        targetUserId: c.subject_user_id,
        adminId,
        action: 'case_decision',
        reason: req.note?.trim() || `${outcome} under ${policy}`,
        caseId: c.id,
        policy,
        statement: resolved.map((r) => r.action.statement?.trim()).filter(Boolean).join('\n---\n') || null,
        before: { status: c.status },
        after: { status, removedContent: removed !== null, sanctions: applied.map((s) => s.id) },
        meta: { outcome, actions: resolved.map((r) => ({ target: r.action.target, kind: r.action.kind, durationHours: r.action.durationHours ?? null })) },
      });
      return { preview: false, status, messages, sanctions: applied, permanentBans };
    });
    if (!result.preview) await this.afterPictureDecision(quarantined, withdrawn);
    return result;
  }

  /**
   * `DELETE /library/posts/:id` by staff, for someone else's post: a decision, as a picture takedown is
   * (pictures-service.ts `staffRemovePost`), so its author gets a removal notice they can appeal and the case history
   * shows who took it down. It decides the post's open report case if there is one, telling its reporters; otherwise
   * it opens one holding what the post said. False when there is no such post to take down.
   */
  async staffRemoveLibraryPost(postId: string, adminId: string): Promise<boolean> {
    const ref = `library_post:${postId}`;
    const caseId = await inTransaction(this.pool, async (client) => {
      const post = await client.query(`SELECT 1 FROM library_posts WHERE id = $1 AND status <> 'removed'`, [postId]);
      if (!post.rowCount) return null;
      // A report filed at the same moment and this meet at the unique index on open cases: whichever comes second finds the other's.
      const find = () =>
        client.query<{ id: string }>(
          `SELECT id FROM moderation_cases WHERE source IN ('report', 'library_report') AND source_ref = $1 AND ${OPEN_CASE_PREDICATE}
            ORDER BY source = 'report' DESC, created_at LIMIT 1 FOR UPDATE`,
          [ref],
        );
      const open = (await find()).rows[0];
      if (open) return open.id;
      const snapshot = await resolveTarget(client, 'library_post', postId, { reporterId: null, now: new Date() });
      if ('refused' in snapshot) return null;
      const created = await client.query<{ id: string }>(
        `INSERT INTO moderation_cases (source, source_ref, subject_user_id, severity, summary, evidence, source_created_at,
                                       target_type, target_id, first_reported_at, last_reported_at)
         VALUES ('report', $1, $2, 0, 'Taken down by staff from the post', $3::jsonb, now(), 'library_post', $4, now(), now())
         ON CONFLICT (source, source_ref) WHERE ${OPEN_CASE_PREDICATE} DO NOTHING
         RETURNING id`,
        [ref, snapshot.subjectUserId, JSON.stringify({ ...snapshot.evidence, staffRemoval: true }), postId],
      );
      // its pictures and voice note stay with the case for the appeal, as a report's do
      if (snapshot.evidence.mediaKeys.length > 0) {
        await client.query(`UPDATE media_uploads SET preserve_evidence = true WHERE key = ANY($1::text[])`, [snapshot.evidence.mediaKeys]);
      }
      return created.rows[0]?.id ?? (await find()).rows[0]?.id ?? null;
    });
    if (!caseId) return false;
    await this.decide(caseId, adminId, {
      outcome: 'actioned',
      policy: 'other',
      actions: [{ target: 'subject', kind: 'content_removal', statement: DEFAULT_STATEMENTS.content_removal }],
      removeContent: true,
      notifyReporters: true,
      note: 'taken down by staff from the post',
    });
    return true;
  }

  /** Nobody handles a case they are part of: the reported person, or one of its reporters. */
  async assertNotParty(db: Executor, c: CaseRow, adminId: string): Promise<void> {
    await assertNotCaseParty(db, c, adminId);
  }

  async find(db: Executor, caseId: string, forUpdate = false): Promise<CaseRow | null> {
    return findCase(db, caseId, forUpdate);
  }

  /** Back to the queue: a second look at a decided case. */
  async reopen(caseId: string, adminId: string, reason: string): Promise<void> {
    await inTransaction(this.pool, async (client) => {
      const c = await this.find(client, caseId, true);
      if (!c) throw new AppError('NOT_FOUND', 404, 'no such case');
      await this.assertNotParty(client, c, adminId);
      if (c.status !== 'actioned' && c.status !== 'no_violation') throw new AppError('CASE_OPEN', 409, 'this case is not closed');
      const other = await client.query<{ id: string }>(
        `SELECT id FROM moderation_cases WHERE source = $1 AND source_ref = $2 AND id <> $3
            AND status IN ('open','in_review','needs_second_approval','escalated')`,
        [c.source, c.source_ref, c.id],
      );
      if (other.rows[0]) {
        throw new AppError('OPEN_CASE_EXISTS', 409, 'there is already an open case about this', { caseId: other.rows[0].id });
      }
      await reopenSource(client, c);
      await client.query(
        `UPDATE moderation_cases SET status = 'open', resolution = NULL, resolved_by = NULL, resolved_at = NULL,
                claimed_by = NULL, lease_until = NULL, updated_at = now()
          WHERE id = $1`,
        [c.id],
      );
      await logAdminAction(client, {
        targetUserId: c.subject_user_id,
        adminId,
        action: 'case_reopen',
        reason,
        caseId: c.id,
        before: { status: c.status, resolution: c.resolution },
        after: { status: 'open' },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Escalations and the CSAM action (case-escalations.ts)
  // ---------------------------------------------------------------------------

  /** Pass a case up: it stays in the queue, marked, with the reason as a task. */
  async escalate(caseId: string, adminId: string, reason: string): Promise<CaseEscalation> {
    return escalateCase(this.deps, caseId, adminId, reason);
  }

  /** Child sexual abuse material: hidden everywhere and preserved, the account closed, a filing task opened. */
  async csam(caseId: string, adminId: string, note?: string): Promise<CsamActionResult> {
    return csamAction(this.deps, caseId, adminId, note);
  }

  /** The hotline report was filed: record its reference; a CSAM case is then done. */
  async fileEscalation(escalationId: string, adminId: string, reference: string): Promise<CaseEscalation> {
    return fileEscalation(this.deps, escalationId, adminId, reference);
  }

  // ---------------------------------------------------------------------------
  // Sanctioning a person directly (the user page)
  // ---------------------------------------------------------------------------

  /**
   * A sanction from the user page rather than a case, under the same rules: a permanent ban waits for a second admin
   * when there is one (emergency suspension meanwhile), applies at once for child safety, and with a single admin needs
   * the username typed.
   */
  async sanctionUser(
    adminId: string,
    userId: string,
    input: {
      kind: SanctionKind;
      policy: ReportCategory;
      statement: string;
      internalNote?: string | null;
      durationHours?: number | null;
      confirmUsername?: string;
      /** a suspension or ban: what happens to their content */
      content?: BanContent | null;
      /** recorded on the sanction (a ban linked to another account's) */
      meta?: Record<string, unknown>;
    },
    opts: { auditAction?: string } = {},
  ): Promise<SanctionUserResult> {
    if (userId === adminId) throw new AppError('CONFLICT_OF_INTEREST', 403, 'you cannot sanction yourself');
    // a person at risk of self-harm is helped, never sanctioned (M5) — from a
    // case or from here
    if (input.policy === 'self_harm') {
      throw new AppError('SELF_HARM_NOT_SANCTIONED', 422, 'someone who may hurt themselves gets a caring message, not a sanction');
    }
    // nor someone whose report about you is still open: that is retaliation,
    // whatever it is called
    const reportedMe = await this.pool.query(
      `SELECT 1 FROM reports WHERE reporter_id = $1 AND subject_user_id = $2 AND status = 'open' LIMIT 1`,
      [userId, adminId],
    );
    if (reportedMe.rowCount) {
      throw new AppError('CONFLICT_OF_INTEREST', 403, 'this person has an open report about you; another moderator must handle them');
    }
    return inTransaction(this.pool, async (client): Promise<SanctionUserResult> => {
      const u = await client.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [userId]);
      if (!u.rows[0]) throw new AppError('NOT_FOUND', 404, 'no such user');
      const content = isBanKind(input.kind) ? (input.content ?? null) : null;
      const common = {
        userId,
        policy: input.policy,
        statement: input.statement,
        internalNote: input.internalNote ?? null,
        createdBy: adminId,
        origin: 'moderator' as const,
        auditAction: opts.auditAction,
        ...(input.meta ? { meta: input.meta } : {}),
      };
      if (input.kind !== 'permanent_ban') {
        const out = await this.sanctions.apply(client, { ...common, kind: input.kind, durationHours: input.durationHours ?? null, content });
        return { sanctions: [out.sanction], pendingApproval: false, takedown: out.takedown };
      }
      const moderators = await this.sanctions.moderatorCount();
      const mode = permanentBanMode(moderators, isZeroTolerance(input.policy));
      if (mode === 'single' && !sameUsername(input.confirmUsername, u.rows[0].username)) {
        throw new AppError('CONFIRM_USERNAME_REQUIRED', 409, 'you are the only moderator: type their username to confirm a permanent ban');
      }
      if (mode === 'second_approval') {
        // the emergency suspension carries the content choice, so what they shared goes from view at once
        const emergency = await this.sanctions.apply(client, {
          ...common,
          kind: 'suspension',
          durationHours: SECOND_APPROVAL_HOURS,
          meta: { ...(input.meta ?? {}), emergencyFor: 'permanent_ban' },
          content,
        });
        const pending = await this.sanctions.apply(client, {
          ...common,
          kind: 'permanent_ban',
          pendingApproval: true,
          meta: { ...(input.meta ?? {}), emergencySanctionId: emergency.sanction.id },
        });
        return { sanctions: [emergency.sanction, pending.sanction], pendingApproval: true, takedown: emergency.takedown };
      }
      const out = await this.sanctions.apply(client, {
        ...common,
        kind: 'permanent_ban',
        zeroTolerance: mode === 'zero_tolerance',
        singleApproved: mode === 'single' || moderators < 2,
        content,
      });
      return { sanctions: [out.sanction], pendingApproval: false, takedown: out.takedown };
    });
  }

  // ---------------------------------------------------------------------------
  // Second approval (ban-approvals.ts)
  // ---------------------------------------------------------------------------

  /** Permanent bans waiting for a second admin, and zero-tolerance ones awaiting confirmation. */
  async approvals(): Promise<PendingApproval[]> {
    return pendingApprovals(this.pool);
  }

  /** A second admin confirms a permanent ban: not the admin who asked for it, nor anyone the case is about or reported by. */
  async approve(sanctionId: string, adminId: string): Promise<CaseSanctionView> {
    return approveBan(this.pool, this.sanctions, sanctionId, adminId);
  }

  /** Reject a permanent ban (or withdraw your own); the case returns to the queue. */
  async reject(sanctionId: string, adminId: string, reason: string): Promise<CaseSanctionView> {
    return rejectBan(this.pool, this.sanctions, sanctionId, adminId, reason);
  }

  /** The sweep: permanent bans nobody confirmed within 72 hours lapse, and their cases reopen. */
  async expireApprovals(): Promise<number> {
    return expireUnconfirmedBans(this.pool, this.sanctions);
  }

  // ---------------------------------------------------------------------------
  // Detail (case-detail.ts)
  // ---------------------------------------------------------------------------

  /**
   * Everything the case view shows. With a viewer, refused to anyone the case is about or reported by, since it names
   * the reporters.
   */
  async detail(caseId: string, viewerId?: string): Promise<CaseDetail | null> {
    return caseDetail(this.deps, caseId, viewerId);
  }
}
