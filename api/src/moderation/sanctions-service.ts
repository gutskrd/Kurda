import type pg from 'pg';
import {
  APPEAL_WINDOW_DAYS,
  isPrivileged,
  OWNER_ROLE,
  SANCTION_SCOPE,
  reportCategoryInfo,
  sanctionHasDuration,
  type AccountStanding,
  type AppealStatus,
  type BanContentChoice,
  type AppealView,
  type CaseSanctionView,
  type ReportCategory,
  type RestrictionScope,
  type SanctionKind,
  type SanctionOrigin,
  type StandingSanction,
  type StandingStatus,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { endAllSessions } from '../auth/tokens.js';
import { handOverOwnedGroups } from '../groups/service.js';
import type { MediaStorage } from '../media/storage.js';
import { collectSignals, registerBan, unregisterBans } from './ban-registry.js';
import { OUTSIDE_REDRESS, SAFETY_CATEGORY, sanctionLiftedNotice, sanctionNotice, type Notice } from './notices.js';
import { runHoldMoves } from './picture-release.js';
import { userHash } from './pseudonym.js';
import { closeReturnsOf } from './returns.js';
import { settleTakedowns, takeDown, type TakedownCounts } from './takedown.js';
import { afterCommit, inTransaction, type Executor } from './tx.js';
import { endLinksOfBarredParent } from '../parental/supervision.js';

/**
 * Sanctions: applying, lifting, enforcing and explaining them.
 *
 * The `sanctions` table is the record; `users.banned_at`, `banned_until` and `muted_until` are what requests check
 * (auth hook, chat routes), so every change re-derives them from the sanctions in force in the same transaction. A ban
 * is never recorded without enforcement, nor lifted while the account stays locked.
 *
 * Each sanction also writes an `admin_actions` row (case, rule, what the person was told, enforced state before and
 * after) and, unless awaiting a second admin, an inbox notice with the statement of reasons (notices.ts), which a
 * suspension or ban also emails, since a locked-out person cannot open the inbox (`sendNoticeEmails`).
 *
 * Every suspension and ban goes through `apply`, wherever it was decided: its signals go on the ban registry
 * (ban-registry.ts) before its sessions end, the content choice is carried out (takedown.ts), groups they own pass to
 * the next admin, and their games end once it commits. `revoke` undoes each: signals off the registry, content back,
 * holds on possible returns of the person lifted.
 *
 * Every change to one person's sanctions first locks their `users` row (`lockPerson`), so concurrent changes run in
 * sequence; otherwise the second re-derivation would read stale sanctions and overwrite the first (a suspension
 * recorded but not enforced). Lock order is always the person, then any sanction row.
 */

/** The longest a timed sanction can run; anything longer is a permanent ban, with its own rules. */
export const MAX_SANCTION_HOURS = 24 * 365;

/** SQL: sanction `s` is in force right now. */
export const IN_FORCE_SQL = `s.revoked_at IS NULL AND NOT s.pending_approval AND s.starts_at <= now()
  AND (s.ends_at IS NULL OR s.ends_at > now())`;

/**
 * Refuses restricting somebody of the team: nobody restricts the owner, and only the owner restricts other staff.
 * Otherwise one moderator, or a console somebody else got into, could lock out the people who would put it right.
 */
export async function assertMayRestrict(db: Executor, byId: string, targetId: string): Promise<void> {
  const { rows } = await db.query<{ id: string; roles: string[] }>(`SELECT id, roles FROM users WHERE id = ANY($1::uuid[])`, [[byId, targetId]]);
  const rolesOf = (id: string): string[] => rows.find((r) => r.id === id)?.roles ?? [];
  const target = rolesOf(targetId);
  if (target.includes(OWNER_ROLE)) throw new AppError('STAFF_PROTECTED', 403, 'the owner’s account cannot be restricted');
  if (isPrivileged(target) && !rolesOf(byId).includes(OWNER_ROLE)) {
    throw new AppError('STAFF_PROTECTED', 403, 'this person is on the team, so only the owner can restrict them');
  }
}

/** The `admin_actions.action` each kind is logged as (the old names kept for the old ones). */
const AUDIT_ACTION: Readonly<Record<SanctionKind, string>> = {
  warning: 'warn',
  content_removal: 'content_removal',
  chat_mute: 'mute',
  post_mute: 'post_mute',
  feature_limit: 'feature_limit',
  suspension: 'temp_ban',
  permanent_ban: 'perm_ban',
};

const KINDS_FOR_SCOPE: Readonly<Record<Exclude<RestrictionScope, 'account'>, SanctionKind[]>> = {
  chat: ['chat_mute'],
  post: ['post_mute'],
  media: ['feature_limit'],
};

export interface ApplySanctionInput {
  userId: string;
  kind: SanctionKind;
  policy: ReportCategory;
  statement: string;
  internalNote?: string | null;
  /** null or absent = no end, for the kinds that have a length */
  durationHours?: number | null;
  caseId?: string | null;
  /** the admin; null when nobody decided it (the spam engine) */
  createdBy: string | null;
  origin: SanctionOrigin;
  zeroTolerance?: boolean;
  /** a permanent ban waiting for a second admin: recorded, not in force, not announced */
  pendingApproval?: boolean;
  /** applied by the only moderation admin there is */
  singleApproved?: boolean;
  /** send the person the statement of reasons (default true) */
  notify?: boolean;
  /** override the `admin_actions.action` (the spam engine logs `auto_mute`) */
  auditAction?: string;
  meta?: Record<string, unknown>;
  /** a suspension or ban: what happens to their content (absent: kept, and the notice does not say) */
  content?: { choice: BanContentChoice; includeMessages: boolean } | null;
}

export interface AppliedSanction {
  sanction: CaseSanctionView;
  notice: Notice | null;
  /** what the content choice took down, when it took anything */
  takedown: TakedownCounts | null;
}

/** Whether a kind locks a person out of the account. */
export function isBanKind(kind: SanctionKind): boolean {
  return kind === 'suspension' || kind === 'permanent_ban';
}

/** Sends the emailed statement of reasons (wire.ts: through the job queue). */
export interface BanMailer {
  send(sanctionId: string): Promise<'sent' | 'skipped'>;
}

export interface SanctionRow {
  id: string;
  user_id: string | null;
  kind: SanctionKind;
  policy: ReportCategory;
  statement: string;
  internal_note: string | null;
  starts_at: Date;
  ends_at: Date | null;
  case_id: string | null;
  origin: SanctionOrigin;
  created_by: string | null;
  approved_by: string | null;
  approved_at: Date | null;
  pending_approval: boolean;
  single_approved: boolean;
  zero_tolerance: boolean;
  revoked_at: Date | null;
  revoked_by: string | null;
  revoke_reason: string | null;
  acknowledged_at: Date | null;
  meta: Record<string, unknown>;
  created_at: Date;
}

const SANCTION_COLUMNS = `s.id, s.user_id, s.kind, s.policy, s.statement, s.internal_note, s.starts_at, s.ends_at, s.case_id, s.origin, s.created_by,
              s.approved_by, s.approved_at, s.pending_approval, s.single_approved, s.zero_tolerance, s.revoked_at, s.revoked_by, s.revoke_reason,
              s.acknowledged_at, s.meta, s.created_at`;

function isInForce(row: SanctionRow, now: Date): boolean {
  return (
    row.revoked_at === null &&
    !row.pending_approval &&
    row.starts_at.getTime() <= now.getTime() &&
    (row.ends_at === null || row.ends_at.getTime() > now.getTime())
  );
}

export function toSanctionView(row: SanctionRow, now: Date = new Date()): CaseSanctionView {
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    policy: row.policy,
    statement: row.statement,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at ? row.ends_at.toISOString() : null,
    active: isInForce(row, now),
    pendingApproval: row.pending_approval,
    zeroTolerance: row.zero_tolerance,
    singleApproved: row.single_approved,
    createdBy: row.created_by,
    approvedBy: row.approved_by,
    revokedAt: row.revoked_at ? row.revoked_at.toISOString() : null,
    revokeReason: row.revoke_reason,
    caseId: row.case_id,
    createdAt: row.created_at.toISOString(),
  };
}

/** Record a notice in a person's inbox, inside the caller's transaction. */
export async function deliverNotice(db: Executor, userId: string, notice: Notice): Promise<void> {
  await db.query(
    `INSERT INTO notifications (user_id, category, title, body, data) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, SAFETY_CATEGORY, notice.title, notice.body, JSON.stringify(notice.data)],
  );
}

/** `deliverNotice` to many people at once (every reporter of a case), in one statement. */
export async function deliverNotices(db: Executor, notices: ReadonlyArray<{ userId: string; notice: Notice }>): Promise<void> {
  if (notices.length === 0) return;
  await db.query(
    `INSERT INTO notifications (user_id, category, title, body, data)
     SELECT n.user_id, $1::text, n.title, n.body, n.data::jsonb
       FROM unnest($2::uuid[], $3::text[], $4::text[], $5::text[]) WITH ORDINALITY AS n(user_id, title, body, data, i)
      ORDER BY n.i`,
    [
      SAFETY_CATEGORY,
      notices.map((n) => n.userId),
      notices.map((n) => n.notice.title),
      notices.map((n) => n.notice.body),
      notices.map((n) => JSON.stringify(n.notice.data)),
    ],
  );
}

/** One `admin_actions` row: the decision log the case view and the user page read. */
export async function logAdminAction(
  db: Executor,
  entry: {
    targetUserId: string | null;
    adminId: string | null;
    action: string;
    reason: string;
    caseId?: string | null;
    sanctionId?: string | null;
    policy?: string | null;
    statement?: string | null;
    before?: unknown;
    after?: unknown;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await db.query(
    `INSERT INTO admin_actions (target_user_id, target_user_hash, admin_id, action, reason, meta,
                                case_id, sanction_id, policy, statement, before, after)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11::jsonb, $12::jsonb)`,
    [
      entry.targetUserId,
      entry.targetUserId ? userHash(entry.targetUserId) : null,
      entry.adminId,
      entry.action,
      entry.reason.slice(0, 2000),
      JSON.stringify(entry.meta ?? {}),
      entry.caseId ?? null,
      entry.sanctionId ?? null,
      entry.policy ?? null,
      entry.statement ?? null,
      entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === undefined ? null : JSON.stringify(entry.after),
    ],
  );
}

/** The enforced columns, as the decision log records them before and after. */
interface EnforcedState {
  bannedAt: string | null;
  bannedUntil: string | null;
  mutedUntil: string | null;
}

async function enforcedState(db: Executor, userId: string): Promise<EnforcedState | null> {
  const r = await db.query<{ banned_at: Date | null; banned_until: Date | null; muted_until: Date | null; muted_forever: boolean }>(
    `SELECT banned_at, banned_until,
            CASE WHEN muted_until = 'infinity' THEN NULL ELSE muted_until END AS muted_until,
            COALESCE(muted_until = 'infinity', false) AS muted_forever
       FROM users WHERE id = $1`,
    [userId],
  );
  const u = r.rows[0];
  if (!u) return null;
  return {
    bannedAt: u.banned_at?.toISOString() ?? null,
    bannedUntil: u.banned_until?.toISOString() ?? null,
    mutedUntil: u.muted_forever ? 'permanent' : (u.muted_until?.toISOString() ?? null),
  };
}

/**
 * What stops this person doing `scope` now, and until when (null end = indefinite); null when nothing does. One query:
 * the enforced column for chat, plus the sanctions in force for every scope (covering mutes written before the column
 * was kept in step).
 */
export async function activeRestriction(
  db: Executor,
  userId: string,
  scope: Exclude<RestrictionScope, 'account'>,
  opts: { withHold?: boolean } = {},
): Promise<{ until: Date | null; held?: boolean } | null> {
  const r = await askOften<{ column_until: Date | null; column_forever: boolean; forever: boolean | null; until: Date | null; held: boolean }>(
    db,
    `SELECT CASE WHEN $3 AND u.muted_until > now() AND u.muted_until <> 'infinity' THEN u.muted_until END AS column_until,
            COALESCE($3 AND u.muted_until = 'infinity', false) AS column_forever,
            (SELECT bool_or(s.ends_at IS NULL) FROM sanctions s
              WHERE s.user_id = u.id AND s.kind = ANY($2::text[]) AND ${IN_FORCE_SQL}) AS forever,
            (SELECT max(s.ends_at) FROM sanctions s
              WHERE s.user_id = u.id AND s.kind = ANY($2::text[]) AND ${IN_FORCE_SQL}) AS until,
            u.held_at IS NOT NULL AS held
       FROM users u WHERE u.id = $1`,
    [userId, KINDS_FOR_SCOPE[scope], scope === 'chat'],
  );
  const row = r.rows[0];
  if (!row) return null;
  // a hold (moderation/returns.ts) is read in the same statement, for the checks that refuse a held account too
  if (opts.withHold && row.held) return { until: null, held: true };
  if (row.column_forever || row.forever) return { until: null };
  const ends = [row.column_until, row.until].filter((d): d is Date => d !== null);
  if (ends.length === 0) return null;
  return { until: new Date(Math.max(...ends.map((d) => d.getTime()))) };
}

/** The error a restricted action answers with: 403 MUTED {until, scope}. */
export function mutedError(scope: Exclude<RestrictionScope, 'account'>, until: Date | null): AppError {
  const what = scope === 'chat' ? 'send messages' : scope === 'post' ? 'post or comment' : 'upload pictures or voice';
  return new AppError('MUTED', 403, `you can't ${what} right now`, {
    until: until ? until.toISOString() : null,
    scope,
  });
}

export interface SanctionsOptions {
  /** how many admins can moderate (the second-approval rule); a test seam */
  moderatorCount?: () => Promise<number>;
  /** the bucket a Remove takes pictures off, found when needed */
  storage?: () => MediaStorage | null | undefined;
  /** after a ban commits: end the person's games (wire.ts gives the game services) */
  afterBan?: (userId: string) => Promise<void>;
  /** sends the emailed statement of reasons; without one, nothing is emailed */
  mailer?: BanMailer;
  /** after a restriction is applied or lifted: the person's apps are told to read their account again */
  accountChanged?: (userId: string) => Promise<void>;
  log?: { warn: (obj: unknown, msg: string) => void };
}

/** `sanctions.meta.hold` on the sanction that stands for a hold while a person checks a possible return. */
export const HOLD_META = 'possible_return';

/**
 * The statement of reasons of a hold: a person is checking the account, nothing about which signals matched or whose
 * account it may be.
 */
export const HOLD_STATEMENT =
  'A person is checking your account before you can post, comment, send messages, share pictures, write letters or join groups. Learning works as usual meanwhile.';

/** Whether a sanction row stands for a hold (returns.ts). */
export function isHoldSanction(row: { meta: Record<string, unknown> | null }): boolean {
  return row.meta?.hold === HOLD_META;
}

/**
 * How many admins can moderate, for the two-person rules (a second admin confirms a permanent ban; someone else reviews
 * an appeal): the role and a second factor (a passkey or a confirmed authenticator), on an account not deleted and not
 * closed by a confirmed permanent ban.
 *
 * Suspended moderators and those with unconfirmed permanent bans still count. Otherwise one moderator could suspend the
 * only other one, drop the count to one, permanently ban anyone with just the username typed (single-approved, never
 * reviewed), and lift the suspension.
 */
export async function countModerators(db: Executor): Promise<number> {
  const r = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM users u
      WHERE u.deleted_at IS NULL
        AND (EXISTS (SELECT 1 FROM admin_totp t WHERE t.user_id = u.id AND t.confirmed_at IS NOT NULL)
             OR EXISTS (SELECT 1 FROM admin_passkeys p WHERE p.user_id = u.id))
        AND u.roles && ARRAY['moderator','superadmin','admin']::text[]
        AND NOT EXISTS (SELECT 1 FROM sanctions s
                         WHERE s.user_id = u.id AND s.kind = 'permanent_ban' AND ${IN_FORCE_SQL}
                           AND (s.approved_at IS NOT NULL OR s.single_approved))`,
  );
  return r.rows[0]?.n ?? 0;
}

export class SanctionsService {
  private readonly countFn: () => Promise<number>;

  constructor(
    private readonly pool: pg.Pool,
    private readonly opts: SanctionsOptions = {},
  ) {
    this.countFn = opts.moderatorCount ?? (() => countModerators(this.pool));
  }

  moderatorCount(): Promise<number> {
    return this.countFn();
  }

  /**
   * Record a sanction and enforce it in the caller's transaction. A ban in force ends every session (token version and
   * refresh tokens); a permanent one also adds the address to the ban registry.
   */
  async apply(db: Executor, input: ApplySanctionInput): Promise<AppliedSanction> {
    const statement = input.statement.trim();
    if (!statement) throw new AppError('STATEMENT_REQUIRED', 400, 'say what the person will be told');
    let endsAt: Date | null = null;
    if (sanctionHasDuration(input.kind) && input.durationHours != null) {
      if (!Number.isInteger(input.durationHours) || input.durationHours < 1 || input.durationHours > MAX_SANCTION_HOURS) {
        throw new AppError('INVALID_DURATION', 400, `a duration is 1–${MAX_SANCTION_HOURS} whole hours`);
      }
      endsAt = new Date(Date.now() + input.durationHours * 3_600_000);
    }
    // a suspension without an end would be a permanent ban without its safeguards
    if (input.kind === 'suspension' && endsAt === null) {
      throw new AppError('DURATION_REQUIRED', 400, 'a suspension needs an end; use a permanent ban for none');
    }

    const ban = isBanKind(input.kind);
    if (input.content && input.content.choice !== 'keep' && !ban) {
      throw new AppError('CONTENT_CHOICE_CONFLICT', 422, 'only a suspension or ban takes content down');
    }

    // nobody sanctions themselves, by any route
    if (input.createdBy !== null && input.createdBy === input.userId) {
      throw new AppError('CONFLICT_OF_INTEREST', 403, 'you cannot sanction yourself');
    }
    if (!(await this.lockPerson(db, input.userId))) throw new AppError('NOT_FOUND', 404, 'no such user');
    if (input.createdBy !== null) await assertMayRestrict(db, input.createdBy, input.userId);
    const before = await enforcedState(db, input.userId);
    if (!before) throw new AppError('NOT_FOUND', 404, 'no such user');

    const pending = input.pendingApproval === true;
    // read before the sessions end, which takes the push tokens with them
    const signals = ban ? await collectSignals(db, input.userId) : [];
    const inserted = await db.query<SanctionRow>(
      `INSERT INTO sanctions (user_id, user_hash, kind, policy, statement, internal_note, ends_at, case_id, origin,
                              created_by, approved_by, approved_at, pending_approval, single_approved, zero_tolerance, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
               CASE WHEN $11 THEN $10::uuid END, CASE WHEN $11 THEN now() END,
               $12, $13, $14, $15::jsonb)
       RETURNING *`,
      [
        input.userId,
        userHash(input.userId),
        input.kind,
        input.policy,
        statement,
        input.internalNote?.trim() || null,
        endsAt,
        input.caseId ?? null,
        input.origin,
        input.createdBy,
        // only a permanent ban waits for a second admin; everything else is
        // confirmed by being applied (a single-admin ban says so separately)
        input.kind !== 'permanent_ban' || input.singleApproved === true,
        pending,
        input.singleApproved === true,
        input.zeroTolerance === true,
        JSON.stringify(input.meta ?? {}),
      ],
    );
    const row = inserted.rows[0]!;

    // a waiting ban registers too: the person is suspended meanwhile, and the signals stand until it is decided
    if (ban) await registerBan(db, { sanctionId: row.id, userId: input.userId, endsAt }, signals);
    if (!pending && SANCTION_SCOPE[input.kind] === 'account') await this.endSessions(db, input.userId);
    await this.syncEnforcedColumns(db, input.userId);

    let takedown: TakedownCounts | null = null;
    if (ban && input.content && input.content.choice !== 'keep') {
      const taken = await takeDown(db, {
        sanctionId: row.id,
        userId: input.userId,
        choice: input.content.choice,
        includeMessages: input.content.includeMessages,
        adminId: input.createdBy,
      });
      takedown = taken.counts;
      if (taken.withdrawn.length > 0) {
        const keys = taken.withdrawn;
        afterCommit(db, async () => {
          await runHoldMoves(this.pool, this.opts.storage?.(), { keys, log: this.opts.log });
        });
      }
    }
    // Someone barred for a child's safety supervises no teen from now, a ban waiting for its second admin included,
    // and the teens are told.
    if (ban && (input.policy === 'child_safety' || input.zeroTolerance === true)) await endLinksOfBarredParent(db, input.userId);
    if (ban && !pending) {
      // whoever is next keeps a group running; the new owner is told
      await handOverOwnedGroups(db, input.userId);
      const userId = input.userId;
      afterCommit(db, async () => {
        await this.opts.afterBan?.(userId).catch((err) => this.opts.log?.warn({ err }, 'ending a banned person’s games failed'));
      });
    }

    const after = await enforcedState(db, input.userId);
    await logAdminAction(db, {
      targetUserId: input.userId,
      adminId: input.createdBy,
      action: input.auditAction ?? AUDIT_ACTION[input.kind],
      reason: input.internalNote?.trim() || statement,
      caseId: input.caseId,
      sanctionId: row.id,
      policy: input.policy,
      statement,
      before,
      after,
      meta: {
        kind: input.kind,
        endsAt: endsAt?.toISOString() ?? null,
        pendingApproval: pending,
        ...(ban && input.content ? { content: input.content.choice, includeMessages: input.content.includeMessages } : {}),
        ...(takedown ? { takedown } : {}),
        ...(ban ? { signals: signals.length } : {}),
      },
    });

    let notice: Notice | null = null;
    if (!pending) {
      notice = this.noticeFor(row, input.content ?? null);
      if (input.notify !== false) await this.announce(db, row, notice);
      if (SANCTION_SCOPE[input.kind] !== null) this.pingAccount(db, input.userId);
    }
    return { sanction: toSanctionView(row), notice, takedown };
  }

  /** Once the change commits, the person's open apps hear that their account changed and read it again. */
  private pingAccount(db: Executor, userId: string): void {
    const ping = this.opts.accountChanged;
    if (!ping) return;
    afterCommit(db, async () => {
      await ping(userId).catch((err) => this.opts.log?.warn({ err }, 'telling the apps an account changed failed'));
    });
  }

  /**
   * Hold an account while a person checks whether it belongs to someone banned (returns.ts), in the caller's
   * transaction: `users.held_at`, which every posting and messaging route refuses with 403 ACCOUNT_HELD, and a sanction
   * standing for it, so the person sees the decision in Account standing and can appeal it like any other. It is a post
   * mute in kind (the nearest there is), with no end and its own statement; standing lists it as limiting messages,
   * posts and media. Returns the sanction's id; an account already held keeps its hold.
   */
  async holdAccount(db: Executor, userId: string, event: string): Promise<string | null> {
    const held = await db.query<{ id: string }>(
      `UPDATE users SET held_at = now(), hold_reason = 'possible_return' WHERE id = $1 AND held_at IS NULL RETURNING id`,
      [userId],
    );
    if (!held.rowCount) return null;
    const out = await this.apply(db, {
      userId,
      kind: 'post_mute',
      policy: 'other',
      statement: HOLD_STATEMENT,
      internalNote: `held at ${event}: may be the same person as a banned account`,
      createdBy: null,
      origin: 'automatic',
      notify: false,
      auditAction: 'possible_return_hold',
      meta: { hold: HOLD_META, event },
    });
    // its own words, naming no rule: nobody has found one broken
    await deliverNotice(db, userId, {
      title: 'Your account is being checked',
      body: `${HOLD_STATEMENT}\n\nThink this is a mistake? You can ask for a review from Account standing within six months.\n\n${OUTSIDE_REDRESS}`,
      data: { kind: 'sanction', sanctionId: out.sanction.id, sanction: 'post_mute', policy: 'other', until: null, hold: true },
    });
    return out.sanction.id;
  }

  /**
   * End a hold, in the caller's transaction: its sanction lifted (the person told with the usual "lifted" notice unless
   * `notify` is false, as when a ban takes its place) and `users.held_at` cleared. The caller settles the possible
   * returns it came from.
   */
  async endHold(db: Executor, userId: string, adminId: string | null, reason: string, opts: { notify?: boolean } = {}): Promise<boolean> {
    const live = await db.query<{ id: string }>(
      `SELECT id FROM sanctions WHERE user_id = $1 AND kind = 'post_mute' AND revoked_at IS NULL AND meta->>'hold' = $2`,
      [userId, HOLD_META],
    );
    for (const { id } of live.rows) {
      await this.revoke(db, id, adminId, reason, { notify: opts.notify, auditAction: 'possible_return_cleared', holdSettled: true });
    }
    const cleared = await db.query(`UPDATE users SET held_at = NULL, hold_reason = NULL WHERE id = $1 AND held_at IS NOT NULL`, [userId]);
    if (cleared.rowCount && live.rows.length === 0) this.pingAccount(db, userId);
    return live.rows.length > 0 || (cleared.rowCount ?? 0) > 0;
  }

  /** The statement of reasons for a sanction row, as it is (or would be) sent. */
  noticeFor(
    row: Pick<SanctionRow, 'id' | 'kind' | 'policy' | 'statement' | 'ends_at' | 'origin' | 'created_by'>,
    content: { choice: BanContentChoice; includeMessages: boolean } | null = null,
  ): Notice {
    return sanctionNotice({
      sanctionId: row.id,
      kind: row.kind,
      policy: row.policy,
      statement: row.statement,
      endsAt: row.ends_at,
      origin: row.origin,
      reviewedByPerson: row.created_by !== null,
      content,
    });
  }

  /**
   * Tell the person: the inbox notice, and for a suspension or ban the same statement of reasons by email, sent from
   * an outbox once the decision commits (or by the sweep, if that send fails), so it goes once.
   */
  async announce(db: Executor, row: Pick<SanctionRow, 'id' | 'kind' | 'user_id'>, notice: Notice): Promise<void> {
    if (!row.user_id) return;
    await deliverNotice(db, row.user_id, notice);
    if (!isBanKind(row.kind)) return;
    await db.query(`UPDATE sanctions SET notice_email_state = 'pending' WHERE id = $1`, [row.id]);
    const id = row.id;
    afterCommit(db, async () => {
      await this.sendNoticeEmails([id]);
    });
  }

  /**
   * Send the emailed statements of reasons waiting in the outbox (the named ones, or any the sweep finds). Each is
   * claimed before it is sent, so two instances never send one twice; a failed send goes back to wait.
   */
  async sendNoticeEmails(ids: string[] | null = null, limit = 50): Promise<number> {
    const mailer = this.opts.mailer;
    if (!mailer) return 0;
    const claimed = await this.pool.query<{ id: string }>(
      `UPDATE sanctions SET notice_email_state = 'sent', notice_emailed_at = now()
        WHERE id IN (SELECT id FROM sanctions
                      WHERE notice_email_state = 'pending' AND ($1::uuid[] IS NULL OR id = ANY($1::uuid[]))
                      ORDER BY created_at LIMIT $2 FOR UPDATE SKIP LOCKED)
        RETURNING id`,
      [ids, limit],
    );
    let sent = 0;
    for (const { id } of claimed.rows) {
      try {
        const outcome = await mailer.send(id);
        if (outcome === 'skipped') await this.pool.query(`UPDATE sanctions SET notice_email_state = 'skipped' WHERE id = $1`, [id]);
        else sent++;
      } catch (err) {
        this.opts.log?.warn({ err, sanctionId: id }, 'emailing a statement of reasons failed; the sweep will retry');
        await this.pool.query(`UPDATE sanctions SET notice_email_state = 'pending', notice_emailed_at = NULL WHERE id = $1`, [id]);
      }
    }
    return sent;
  }

  /**
   * Lift a sanction early: re-derive enforcement, remove the address from the ban registry when no permanent ban
   * remains, and tell the person if it was actually limiting them.
   */
  async revoke(
    db: Executor,
    sanctionId: string,
    adminId: string | null,
    reason: string,
    /** holdSettled: the caller decides the possible returns behind a hold it lifts (`endHold`) */
    opts: { notify?: boolean; auditAction?: string; holdSettled?: boolean } = {},
  ): Promise<CaseSanctionView> {
    await this.lockOwnerOf(db, sanctionId);
    const found = await db.query<SanctionRow>(`SELECT * FROM sanctions WHERE id = $1 FOR UPDATE`, [sanctionId]);
    const row = found.rows[0];
    if (!row) throw new AppError('NOT_FOUND', 404, 'no such sanction');
    // nor lifts their own, by any route (the revoke button, unmute, an appeal)
    if (adminId !== null && row.user_id === adminId) {
      throw new AppError('CONFLICT_OF_INTEREST', 403, 'you cannot lift a sanction on yourself');
    }
    if (row.revoked_at) throw new AppError('ALREADY_REVOKED', 409, 'this sanction was already lifted');
    const wasInForce = isInForce(row, new Date());
    const before = row.user_id ? await enforcedState(db, row.user_id) : null;

    const updated = await db.query<SanctionRow>(
      `UPDATE sanctions SET revoked_at = now(), revoked_by = $2, revoke_reason = $3 WHERE id = $1 RETURNING *`,
      [sanctionId, adminId, reason.trim().slice(0, 2000)],
    );
    if (row.user_id) {
      await this.syncEnforcedColumns(db, row.user_id);
      if (isBanKind(row.kind)) {
        await unregisterBans(db, [row.id]);
        // content comes back unless another ban in force keeps it down; holds on accounts that may be theirs end
        await settleTakedowns(db, row.user_id);
        await closeReturnsOf(db, this, row.user_id);
      }
      if (isHoldSanction(row)) {
        await db.query(`UPDATE users SET held_at = NULL, hold_reason = NULL WHERE id = $1`, [row.user_id]);
        // a moderator lifting the hold itself (on the person's page, or an appeal overturned) decides they are not the
        // person it was about, so the pair is not flagged again
        if (adminId !== null && !opts.holdSettled) {
          await db.query(
            `UPDATE possible_returns SET status = 'not_same_person', decided_by = $2, decided_at = now(), decision_note = $3
              WHERE user_id = $1 AND status = 'open'`,
            [row.user_id, adminId, `the hold was lifted: ${reason.trim().slice(0, 1900)}`],
          );
        }
      }
      await logAdminAction(db, {
        targetUserId: row.user_id,
        adminId,
        action: opts.auditAction ?? 'revoke_sanction',
        reason,
        caseId: row.case_id,
        sanctionId: row.id,
        policy: row.policy,
        before,
        after: await enforcedState(db, row.user_id),
        meta: { kind: row.kind },
      });
      if (wasInForce && SANCTION_SCOPE[row.kind] !== null && opts.notify !== false) {
        await deliverNotice(db, row.user_id, sanctionLiftedNotice(row.id));
      }
      if (wasInForce && SANCTION_SCOPE[row.kind] !== null) this.pingAccount(db, row.user_id);
    }
    return toSanctionView(updated.rows[0]!);
  }

  /** Lift every sanction of the given kinds in force on a person; returns how many. */
  async revokeAllOf(db: Executor, userId: string, kinds: SanctionKind[], adminId: string, reason: string, auditAction: string): Promise<number> {
    const live = await db.query<{ id: string }>(
      `SELECT s.id FROM sanctions s
        WHERE s.user_id = $1 AND s.kind = ANY($2::text[]) AND s.revoked_at IS NULL
          AND (s.ends_at IS NULL OR s.ends_at > now())`,
      [userId, kinds],
    );
    for (const { id } of live.rows) await this.revoke(db, id, adminId, reason, { auditAction });
    // whatever the columns said without a sanction behind them goes too
    await this.syncEnforcedColumns(db, userId);
    return live.rowCount ?? 0;
  }

  /** Unban: lift every suspension and permanent ban, including one still waiting for approval. */
  async unban(adminId: string, userId: string, reason: string): Promise<number> {
    notSelf(adminId, userId);
    return inTransaction(this.pool, async (client) => {
      await this.requireUser(client, userId);
      const n = await this.revokeAllOf(client, userId, ['suspension', 'permanent_ban'], adminId, reason, 'unban');
      if (n === 0) await logAdminAction(client, { targetUserId: userId, adminId, action: 'unban', reason });
      return n;
    });
  }

  /** Unmute: lift every chat mute, post mute and feature limit. */
  async unmute(adminId: string, userId: string, reason: string): Promise<number> {
    notSelf(adminId, userId);
    return inTransaction(this.pool, async (client) => {
      await this.requireUser(client, userId);
      const n = await this.revokeAllOf(client, userId, ['chat_mute', 'post_mute', 'feature_limit'], adminId, reason, 'unmute');
      if (n === 0) await logAdminAction(client, { targetUserId: userId, adminId, action: 'unmute', reason });
      return n;
    });
  }

  /**
   * Lift the automatic chat mute (the 1 h → 24 h → permanent ladder for repeated flagged messages) and reset the count,
   * so one more slip does not put them straight back.
   */
  async liftChatOffenses(adminId: string, userId: string, reason: string): Promise<boolean> {
    notSelf(adminId, userId);
    return inTransaction(this.pool, async (client) => {
      await this.requireUser(client, userId);
      const res = await client.query<{ perm_muted: boolean; muted_until: Date | null; offense_count: number }>(
        `UPDATE chat_offenses SET perm_muted = false, muted_until = NULL, offense_count = 0, updated_at = now()
          WHERE user_id = $1
          RETURNING perm_muted, muted_until, offense_count`,
        [userId],
      );
      await logAdminAction(client, { targetUserId: userId, adminId, action: 'lift_chat_mute', reason });
      return (res.rowCount ?? 0) > 0;
    });
  }

  /**
   * Re-derive the enforced columns from the sanctions in force: the ban from suspensions and permanent bans (no end
   * with any permanent one), the chat mute from chat mutes ('infinity' for one with no end).
   */
  async syncEnforcedColumns(db: Executor, userId: string): Promise<void> {
    await db.query(
      `WITH live AS (
         SELECT s.kind, s.starts_at, s.ends_at FROM sanctions s
          WHERE s.user_id = $1 AND s.kind IN ('suspension','permanent_ban','chat_mute') AND ${IN_FORCE_SQL}
       ), agg AS (
         SELECT bool_or(kind = 'permanent_ban') AS perm,
                min(starts_at) FILTER (WHERE kind IN ('suspension','permanent_ban')) AS ban_start,
                max(ends_at) FILTER (WHERE kind = 'suspension') AS ban_end,
                bool_or(kind = 'chat_mute' AND ends_at IS NULL) AS mute_forever,
                max(ends_at) FILTER (WHERE kind = 'chat_mute') AS mute_end
           FROM live
       )
       UPDATE users u SET
         banned_at = CASE WHEN agg.perm OR agg.ban_end IS NOT NULL THEN agg.ban_start END,
         banned_until = CASE WHEN agg.perm THEN NULL ELSE agg.ban_end END,
         muted_until = CASE WHEN agg.mute_forever THEN 'infinity'::timestamptz ELSE agg.mute_end END
         FROM agg
        WHERE u.id = $1`,
      [userId],
    );
  }

  /**
   * Take the lock every change to this person's sanctions starts with (see the module header). False when there is no
   * such person.
   */
  async lockPerson(db: Executor, userId: string): Promise<boolean> {
    const r = await db.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    return (r.rowCount ?? 0) > 0;
  }

  /** The same lock, for a change that starts from a sanction: its person first, then the row. */
  async lockOwnerOf(db: Executor, sanctionId: string): Promise<void> {
    const owner = await db.query<{ user_id: string | null }>(`SELECT user_id FROM sanctions WHERE id = $1`, [sanctionId]);
    const userId = owner.rows[0]?.user_id;
    if (userId) await this.lockPerson(db, userId);
  }

  /** End every session: access tokens die on the next request, refresh tokens at once (auth/tokens.ts). */
  async endSessions(db: Executor, userId: string): Promise<number> {
    return endAllSessions(db, userId);
  }

  /** Put a ban's signals on the registry again (a confirmed ban refreshes what its waiting one registered). */
  async registerSignals(db: Executor, userId: string, sanctionId: string, endsAt: Date | null): Promise<void> {
    await registerBan(db, { sanctionId, userId, endsAt });
  }

  /**
   * Register every ban in force that the registry has nothing for: the ones carried over from the old columns, and any
   * written before every signal was registered. Runs with the retention sweep (after start, then daily) and is a no-op
   * once complete. Returns how many bans it registered.
   */
  async backfillBanRegistry(limit = 200): Promise<number> {
    const due = await this.pool.query<{ id: string; user_id: string; ends_at: Date | null }>(
      `SELECT s.id, s.user_id, s.ends_at FROM sanctions s
        WHERE s.kind IN ('suspension','permanent_ban') AND s.user_id IS NOT NULL AND s.revoked_at IS NULL
          AND (s.ends_at IS NULL OR s.ends_at > now())
          AND NOT EXISTS (SELECT 1 FROM ban_registry r WHERE r.sanction_id = s.id)
        ORDER BY s.created_at
        LIMIT $1`,
      [limit],
    );
    let n = 0;
    for (const s of due.rows) {
      // each still in force when it is written: an unban may have come in between
      const written = await inTransaction(this.pool, async (client) => {
        await this.lockPerson(client, s.user_id);
        const live = await client.query(`SELECT 1 FROM sanctions WHERE id = $1 AND revoked_at IS NULL`, [s.id]);
        return live.rowCount ? registerBan(client, { sanctionId: s.id, userId: s.user_id, endsAt: s.ends_at }) : 0;
      });
      if (written > 0) n++;
    }
    return n;
  }

  /** The person exists, and is locked for the change that follows. */
  private async requireUser(db: Executor, userId: string): Promise<void> {
    if (!(await this.lockPerson(db, userId))) throw new AppError('NOT_FOUND', 404, 'no such user');
  }

  /** A sanction row, for routes that act on one. */
  async find(db: Executor, sanctionId: string): Promise<CaseSanctionView | null> {
    const r = await db.query<SanctionRow>(`SELECT * FROM sanctions WHERE id = $1`, [sanctionId]);
    return r.rows[0] ? toSanctionView(r.rows[0]) : null;
  }

  /** Every sanction on a person, newest first (the admin's user page and case view). */
  async forUser(userId: string): Promise<CaseSanctionView[]> {
    const r = await this.pool.query<SanctionRow>(
      `SELECT * FROM sanctions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [userId],
    );
    const now = new Date();
    return r.rows.map((row) => toSanctionView(row, now));
  }

  // ---------------------------------------------------------------------------
  // What the person sees
  // ---------------------------------------------------------------------------

  /** `GET /me/standing`: sanctions with their statements, appeals, and what is limited now. */
  async standing(userId: string): Promise<AccountStanding> {
    const now = new Date();
    const rows = await askOften<SanctionRow & {
      appeal_id: string | null; appeal_text: string | null; appeal_status: AppealStatus | null;
      appeal_note: string | null; appeal_created_at: Date | null; appeal_decided_at: Date | null;
    }>(
      this.pool,
      `SELECT ${SANCTION_COLUMNS}, a.id AS appeal_id, a.text AS appeal_text, a.status AS appeal_status, a.decision_note AS appeal_note,
              a.created_at AS appeal_created_at, a.decided_at AS appeal_decided_at
         FROM sanctions s LEFT JOIN appeals a ON a.sanction_id = s.id
        WHERE s.user_id = $1 AND NOT s.pending_approval
        ORDER BY s.created_at DESC
        LIMIT 200`,
      [userId],
    );
    const reportAppeals = await askOften<AppealRow>(
      this.pool,
      `SELECT id, sanction_id, case_id, user_id, text, status, decided_by, decided_at, decision_note, created_at
         FROM appeals WHERE user_id = $1 AND sanction_id IS NULL ORDER BY created_at DESC LIMIT 50`,
      [userId],
    );

    const active: StandingSanction[] = [];
    const past: StandingSanction[] = [];
    const warnings: StandingSanction[] = [];
    const restrictions: AccountStanding['restrictions'] = {};
    let status: StandingStatus = 'good';
    const rank: Record<StandingStatus, number> = { good: 0, limited: 1, suspended: 2, banned: 3 };

    for (const row of rows.rows) {
      const scope = SANCTION_SCOPE[row.kind];
      const inForce = isInForce(row, now);
      const deadline = new Date(row.created_at.getTime() + APPEAL_WINDOW_DAYS * 86_400_000);
      const appeal: AppealView | null = row.appeal_id
        ? {
            id: row.appeal_id,
            sanctionId: row.id,
            caseId: null,
            text: row.appeal_text!,
            status: row.appeal_status!,
            decisionNote: row.appeal_note,
            createdAt: row.appeal_created_at!.toISOString(),
            decidedAt: row.appeal_decided_at?.toISOString() ?? null,
          }
        : null;
      const view: StandingSanction = {
        id: row.id,
        kind: row.kind,
        policy: row.policy,
        policyLabelKey: reportCategoryInfo(row.policy).labelKey,
        statement: row.statement,
        startsAt: row.starts_at.toISOString(),
        endsAt: row.ends_at?.toISOString() ?? null,
        origin: row.origin,
        reviewedByPerson: row.created_by !== null || row.approved_by !== null,
        active: inForce && scope !== null,
        revokedAt: row.revoked_at?.toISOString() ?? null,
        acknowledged: row.acknowledged_at !== null,
        appeal: {
          allowed: appeal === null && row.revoked_at === null && deadline.getTime() > now.getTime(),
          deadline: deadline.toISOString(),
          current: appeal,
        },
        // the hold names no rule: the apps say a person is checking the account
        ...(isHoldSanction(row) ? { hold: true as const } : {}),
      };
      // what limits them now is "active"; warnings and removals are a record, not a limit
      if (view.active) active.push(view);
      else past.push(view);
      if (row.kind === 'warning' && row.revoked_at === null && row.acknowledged_at === null) warnings.push(view);

      if (inForce && scope !== null) {
        const until = row.ends_at?.toISOString() ?? null;
        // a hold limits messages and media as well as posts, until a person decides
        for (const sc of isHoldSanction(row) ? (['chat', 'post', 'media'] as const) : [scope]) {
          const current = restrictions[sc];
          // keep the latest end; no end beats any end
          if (!current || current.until !== null && (until === null || until > current.until)) restrictions[sc] = { until };
        }
        const s: StandingStatus = row.kind === 'permanent_ban' ? 'banned' : row.kind === 'suspension' ? 'suspended' : 'limited';
        if (rank[s] > rank[status]) status = s;
      }
    }

    return {
      status,
      active,
      past,
      unacknowledgedWarnings: warnings,
      reportAppeals: reportAppeals.rows.map(toAppealView),
      restrictions,
    };
  }

  /** The warning dialog was seen: mark warnings acknowledged (all, or the ones named). */
  async acknowledge(userId: string, ids?: string[]): Promise<number> {
    const res = await this.pool.query(
      `UPDATE sanctions SET acknowledged_at = now()
        WHERE user_id = $1 AND kind = 'warning' AND acknowledged_at IS NULL
          AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))`,
      [userId, ids && ids.length > 0 ? ids : null],
    );
    return res.rowCount ?? 0;
  }
}

/** A moderator never lifts their own restrictions. */
function notSelf(adminId: string, userId: string): void {
  if (adminId === userId) throw new AppError('CONFLICT_OF_INTEREST', 403, 'you cannot lift your own restrictions');
}

export interface CurrentBan {
  sanctionId: string | null;
  /** null = permanent */
  until: Date | null;
  /**
   * When the bans in force first locked the account out (when the earliest was recorded and every session ended).
   * Refresh tokens revoked at or after this were revoked by the ban.
   */
  since: Date;
  policy: ReportCategory | null;
  statement: string;
  appealable: boolean;
}

/**
 * The ban keeping this account out, for the sign-in refusal: the permanent one if any, else the suspension ending last;
 * null when not banned. The enforced columns decide whether it is banned and the sanction supplies the reason. A ban
 * written straight to the columns still counts, with a generic statement and nothing to appeal.
 */
export async function currentBan(db: Executor, userId: string): Promise<CurrentBan | null> {
  const u = await db.query<{ banned_at: Date | null; banned_until: Date | null }>(
    `SELECT banned_at, banned_until FROM users WHERE id = $1`,
    [userId],
  );
  const user = u.rows[0];
  const now = new Date();
  if (!user?.banned_at || (user.banned_until !== null && user.banned_until <= now)) return null;
  const s = await db.query<SanctionRow & { appealed: boolean; first_recorded: Date }>(
    `SELECT s.*, EXISTS (SELECT 1 FROM appeals a WHERE a.sanction_id = s.id) AS appealed,
            min(s.created_at) OVER () AS first_recorded
       FROM sanctions s
      WHERE s.user_id = $1 AND s.kind IN ('suspension','permanent_ban') AND ${IN_FORCE_SQL}
      ORDER BY (s.kind = 'permanent_ban') DESC, s.ends_at DESC NULLS FIRST, s.created_at DESC
      LIMIT 1`,
    [userId],
  );
  const row = s.rows[0];
  if (!row) {
    return {
      sanctionId: null,
      until: user.banned_until,
      since: user.banned_at,
      policy: null,
      statement: 'Your account has been suspended.',
      appealable: false,
    };
  }
  const deadline = row.created_at.getTime() + APPEAL_WINDOW_DAYS * 86_400_000;
  return {
    sanctionId: row.id,
    until: row.kind === 'permanent_ban' ? null : row.ends_at,
    since: row.first_recorded < user.banned_at ? row.first_recorded : user.banned_at,
    policy: row.policy,
    statement: row.statement,
    appealable: !row.appealed && deadline > now.getTime(),
  };
}

export interface AppealRow {
  id: string;
  sanction_id: string | null;
  case_id: string | null;
  user_id: string | null;
  text: string;
  status: AppealStatus;
  decided_by: string | null;
  decided_at: Date | null;
  decision_note: string | null;
  created_at: Date;
}

export function toAppealView(r: AppealRow): AppealView {
  return {
    id: r.id,
    sanctionId: r.sanction_id,
    caseId: r.case_id,
    text: r.text,
    status: r.status,
    decisionNote: r.decision_note,
    createdAt: r.created_at.toISOString(),
    decidedAt: r.decided_at?.toISOString() ?? null,
  };
}
