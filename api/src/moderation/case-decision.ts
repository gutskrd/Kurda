/**
 * The steps of a case decision around what it applies: checking each action and finding its person, the exact
 * messages the decision sends, closing the case's reports and source with its reporters told, and closing the cases
 * decided with it (a reported picture and its report case are decided once).
 */
import {
  SECOND_APPROVAL_HOURS,
  isSanctionKind,
  sameUsername,
  type DecideRequest,
  type DecideResult,
  type DecisionAction,
  type ReportCategory,
  type SanctionOrigin,
  type UserMessagePreview,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { DEFAULT_STATEMENTS, assertNotCaseParty, findCase, originFor, type BanContent, type CaseRow } from './case-rows.js';
import { caringMessage, reportOutcomeNotice, sanctionNotice, type Notice } from './notices.js';
import { isZeroTolerance, permanentBanMode } from './rules.js';
import { deliverNotices, logAdminAction, type SanctionsService } from './sanctions-service.js';
import { closeSource, reporterIdsOf, type Outcome } from './sources.js';
import type { Executor } from './tx.js';

type PermanentBanCheck = DecideResult['permanentBans'][number];

export interface ResolvedAction {
  action: DecisionAction;
  userId: string;
  username: string;
  /** the rule this action is under: the decision's, or misuse of reporting for a reporter */
  policy: ReportCategory;
  origin: SanctionOrigin;
  mode: ReturnType<typeof permanentBanMode> | null;
}

/**
 * The rule a reporter is sanctioned under by default. Sanctioning a false reporter under the case's own rule would tell
 * them they broke, say, the child-safety rule by reporting; report abuse is filed as spam.
 */
const REPORTER_POLICY: ReportCategory = 'spam';

/**
 * Check every action and attach its target; nothing is written.
 *
 * A removal is a restriction the person must be told about with reasons (DSA Art. 17) and can appeal on its own, so
 * when content goes and no action says so, a content removal is added for the reported person, with their first
 * sanction's statement or a plain default. Not for someone at risk of self-harm: their post may be removed to protect
 * others, but they receive the caring message, never a sanction.
 *
 * A permanent ban only one moderator can confirm needs their username typed; a preview reports this instead of
 * refusing, so the panel knows to ask.
 */
export async function resolveActions(
  db: Executor,
  sanctions: SanctionsService,
  c: CaseRow,
  req: DecideRequest,
  ctx: {
    outcome: Outcome;
    policy: ReportCategory;
    removeContent: boolean;
    reporters: Set<string>;
    preview: boolean;
  },
): Promise<{ actions: ResolvedAction[]; permanentBans: PermanentBanCheck[] }> {
  const { outcome, policy, reporters } = ctx;
  const out: ResolvedAction[] = [];
  const permanentBans: PermanentBanCheck[] = [];
  let moderators: number | null = null;
  for (const action of req.actions) {
    let userId: string;
    let actionPolicy = action.policy ?? policy;
    let origin = originFor(c.source, c.evidence);
    if (action.target === 'subject') {
      if (!c.subject_user_id) throw new AppError('NO_SUBJECT', 422, 'this case has no reported person to act on');
      userId = c.subject_user_id;
      if (outcome === 'no_violation' && action.kind !== 'caring_message') {
        throw new AppError('CONTRADICTORY_DECISION', 422, 'a decision of no violation cannot sanction the reported person');
      }
      // a person at risk is helped, never punished (M5)
      if (policy === 'self_harm' && action.kind !== 'caring_message') {
        throw new AppError('SELF_HARM_NOT_SANCTIONED', 422, 'someone who may hurt themselves gets a caring message, not a sanction');
      }
    } else if (action.target.startsWith('reporter:')) {
      userId = action.target.slice('reporter:'.length);
      if (!reporters.has(userId)) throw new AppError('NOT_A_REPORTER', 422, 'that person did not report this case');
      actionPolicy = action.policy ?? REPORTER_POLICY;
      // a moderator judged their reporting; no report about them started it
      origin = 'moderator';
    } else {
      throw new AppError('BAD_TARGET', 400, 'an action is for the subject or a reporter');
    }
    // and nobody is sanctioned *under* the self-harm rule, whatever the
    // decision's own rule is: a person at risk is not a rule-breaker
    if (actionPolicy === 'self_harm' && action.kind !== 'caring_message') {
      throw new AppError('SELF_HARM_NOT_SANCTIONED', 422, 'someone who may hurt themselves gets a caring message, not a sanction');
    }
    if (action.kind !== 'caring_message' && !action.statement?.trim()) {
      throw new AppError('STATEMENT_REQUIRED', 400, 'say what the person will be told');
    }
    // checked here too (the sanctions service checks again), so a preview never
    // shows a message the decision would then refuse to send
    if (action.kind === 'suspension' && action.durationHours == null) {
      throw new AppError('DURATION_REQUIRED', 400, 'a suspension needs an end; use a permanent ban for none');
    }
    const u = await db.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [userId]);
    if (!u.rows[0]) throw new AppError('NOT_FOUND', 404, 'that person no longer exists');
    let mode: ResolvedAction['mode'] = null;
    if (action.kind === 'permanent_ban') {
      moderators ??= await sanctions.moderatorCount();
      mode = permanentBanMode(moderators, isZeroTolerance(actionPolicy));
      const usernameRequired = mode === 'single';
      permanentBans.push({ target: action.target, userId, username: u.rows[0].username, mode, usernameRequired });
      // each ban is confirmed by its own person's name; one decision may ban two (the subject and a reporter)
      // "@Hamo" typed for hamo is the same name (shared/src/username.ts `sameUsername`)
      const typed = [req.confirmUsername, ...(req.confirmUsernames ?? [])];
      if (usernameRequired && !ctx.preview && !typed.some((n) => sameUsername(n, u.rows[0]!.username))) {
        throw new AppError('CONFIRM_USERNAME_REQUIRED', 409, 'you are the only moderator: type their username to confirm a permanent ban');
      }
    }
    out.push({ action, userId, username: u.rows[0].username, policy: actionPolicy, origin, mode });
  }

  const removalStated = out.some((r) => r.action.target === 'subject' && r.action.kind === 'content_removal');
  if (ctx.removeContent && c.subject_user_id && !removalStated && policy !== 'self_harm') {
    const u = await db.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [c.subject_user_id]);
    if (u.rows[0]) {
      const reason = out.find((r) => r.action.target === 'subject' && isSanctionKind(r.action.kind))?.action.statement?.trim();
      out.unshift({
        action: { target: 'subject', kind: 'content_removal', statement: reason || DEFAULT_STATEMENTS.content_removal },
        userId: c.subject_user_id,
        username: u.rows[0].username,
        policy,
        origin: originFor(c.source, c.evidence),
        mode: null,
      });
    }
  }
  return { actions: out, permanentBans };
}

/** The exact messages a decision sends (or, for a ban awaiting approval, will send). */
export function previewMessages(
  resolved: ResolvedAction[],
  outcome: Outcome,
  req: DecideRequest,
  reporters: Set<string>,
  banContent: BanContent | null,
): UserMessagePreview[] {
  const now = Date.now();
  const out: UserMessagePreview[] = [];
  const push = (target: UserMessagePreview['to'], userId: string | null, n: Notice) =>
    out.push({ to: target, userId, title: n.title, body: n.body });
  for (const r of resolved) {
    const a = r.action;
    if (a.kind === 'caring_message') {
      push(a.target, r.userId, caringMessage(a.statement));
      continue;
    }
    if (!isSanctionKind(a.kind)) continue;
    const notice = (kind: typeof a.kind, hours: number | null) =>
      sanctionNotice({
        sanctionId: 'preview',
        kind,
        policy: r.policy,
        statement: a.statement ?? '',
        endsAt: hours ? new Date(now + hours * 3_600_000) : null,
        origin: r.origin,
        reviewedByPerson: true,
        content: a.target === 'subject' ? banContent : null,
      });
    if (a.kind === 'permanent_ban' && r.mode === 'second_approval') {
      push(a.target, r.userId, notice('suspension', SECOND_APPROVAL_HOURS));
      push(a.target, r.userId, notice('permanent_ban', null));
    } else {
      push(a.target, r.userId, notice(a.kind, a.kind === 'permanent_ban' ? null : (a.durationHours ?? null)));
    }
  }
  if (req.notifyReporters && reporters.size > 0) {
    const n = reportOutcomeNotice(outcome, []);
    out.push({ to: 'reporters', userId: null, title: n.title, body: n.body });
  }
  return out;
}

/** Close the case's reports and source, and tell the reporters if asked. `removed`: the decision took the content down. */
export async function finalizeCase(
  db: Executor,
  c: CaseRow,
  outcome: Outcome,
  adminId: string | null,
  notifyReporters: boolean,
  removed: boolean,
): Promise<void> {
  if (c.source === 'report') {
    const closed = await db.query<{ id: string; reporter_id: string | null }>(
      `UPDATE reports SET status = $2, closed_at = now() WHERE case_id = $1 RETURNING id, reporter_id`,
      [c.id, outcome],
    );
    if (notifyReporters) {
      const byReporter = new Map<string, string[]>();
      for (const r of closed.rows) {
        if (!r.reporter_id) continue;
        byReporter.set(r.reporter_id, [...(byReporter.get(r.reporter_id) ?? []), r.id]);
      }
      // every reporter told in one statement, however many reported it
      await deliverNotices(db, [...byReporter].map(([userId, ids]) => ({ userId, notice: reportOutcomeNotice(outcome, ids) })));
    }
  } else if (notifyReporters) {
    const reporters = await reporterIdsOf(db, c);
    await deliverNotices(db, reporters.map((userId) => ({ userId, notice: reportOutcomeNotice(outcome, []) })));
  }
  await closeSource(db, c, outcome, adminId, removed);
}

/**
 * A reported picture is decided once. Deciding its picture case decides the report case about the same thing (with
 * the usual notices to reporters, once no other of its pictures still waits for a yes), and deciding the report case
 * decides its picture cases, in the same transaction. A report case actioned without taking anything down leaves its
 * pictures waiting, since nobody has decided them.
 */
export async function closeLinked(
  db: Executor,
  c: CaseRow,
  outcome: Outcome,
  adminId: string,
  removedSomething: boolean,
  policy: ReportCategory,
): Promise<void> {
  const open = `status IN ('open','in_review','escalated') AND resolution IS DISTINCT FROM 'csam'`;
  if (c.source === 'report') {
    if (outcome === 'actioned' && !removedSomething) return;
    const pictures = await db.query<CaseRow>(
      `SELECT * FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'reportCaseId' = $1 AND ${open} ORDER BY id FOR UPDATE`,
      [c.id],
    );
    for (const p of pictures.rows) await closeWith(db, p, outcome, adminId, policy, `decided with its report case ${c.id}`, false);
    return;
  }
  const reportCaseId = c.source === 'image_flag' ? (c.evidence as { reportCaseId?: unknown }).reportCaseId : null;
  if (typeof reportCaseId !== 'string') return;
  const report = await findCase(db, reportCaseId, true);
  if (!report || report.source !== 'report' || !(['open', 'in_review', 'escalated'] as string[]).includes(report.status)) return;
  if (outcome === 'no_violation') {
    const others = await db.query(
      `SELECT 1 FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'reportCaseId' = $1 AND id <> $2 AND ${open} LIMIT 1`,
      [reportCaseId, c.id],
    );
    if (others.rowCount) return;
  }
  // nobody decides a report they made, whichever page they decide it from
  await assertNotCaseParty(db, report, adminId);
  await closeWith(db, report, outcome, adminId, policy, `decided with its picture case ${c.id}`, true);
}

/** Close a case that another decision decided: its reports and source closed, reporters told, nothing else applied. */
async function closeWith(db: Executor, row: CaseRow, outcome: Outcome, adminId: string, policy: ReportCategory, why: string, notifyReporters: boolean): Promise<void> {
  await finalizeCase(db, row, outcome, adminId, notifyReporters, false);
  await db.query(
    `UPDATE moderation_cases SET status = $2, resolution = $2, resolved_by = $3, resolved_at = now(),
            policy = CASE WHEN $2 = 'actioned' THEN $4 ELSE policy END, resolution_note = COALESCE(resolution_note, $5),
            notify_reporters = $6, claimed_by = NULL, lease_until = NULL, updated_at = now()
      WHERE id = $1`,
    [row.id, outcome, adminId, policy, why, notifyReporters],
  );
  await logAdminAction(db, {
    targetUserId: row.subject_user_id,
    adminId,
    action: 'case_decision',
    reason: why,
    caseId: row.id,
    policy,
    before: { status: row.status },
    after: { status: outcome, decidedWith: true },
  });
}
