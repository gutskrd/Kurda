/**
 * The owner's Team page on the server: who is on the staff, what each person holds and why, and the two changes made
 * there, their team roles and single permissions (shared staff-permissions.ts). Each change is one transaction with its
 * history entry, and none touches the owner's own access, the caller's own account, or anyone outside the staff.
 */
import type pg from 'pg';
import {
  isPrivileged,
  OWNER_ROLE,
  PRIVILEGED_ROLES,
  staffAccess,
  TEAM_ROLES,
  type Permission,
  type PermissionChange,
  type PermissionChangeRequest,
  type StaffAccess,
  type TeamRole,
} from '@kurda/shared';
import type { AdminAccess } from './owner-access.js';

export interface TeamMember {
  id: string;
  username: string;
  displayName: string | null;
  /** Staff roles only; ordinary account roles are left out. */
  roles: string[];
  owner: boolean;
  /** Changes on top of the roles that still apply. */
  changes: number;
  /** What they hold now: their roles' presets with those changes applied. */
  permissions: Permission[];
  voices: string[];
  passkeys: number;
  authenticator: boolean;
  /** Last use of the console, from any of their console sessions. */
  lastSeenAt: string | null;
  /** Whether the console lets them in at all: a staff role, not banned, and on the address list when one is set. */
  consoleAllowed: boolean;
  banned: boolean;
}

export interface TeamChange extends PermissionChange {
  setAt: string;
  setBy: string | null;
  live: boolean;
}

export interface TeamHistoryEntry {
  action: string;
  reason: string;
  by: string | null;
  at: string;
  meta: unknown;
}

export interface TeamPerson {
  member: TeamMember;
  changes: TeamChange[];
  access: Pick<StaffAccess, 'permissions' | 'voices'>;
  history: TeamHistoryEntry[];
}

export type TeamRefusal = 'NOT_FOUND' | 'SELF' | 'OWNER' | 'NOT_STAFF' | 'USER_BANNED' | 'EMAIL_UNVERIFIED';
export type RolesResult = { ok: true; roles: string[]; added: string[]; removed: string[] } | { ok: false; code: TeamRefusal };
export type ChangesResult = { ok: true; gained: Permission[]; lost: Permission[] } | { ok: false; code: TeamRefusal };

interface MemberRow {
  id: string;
  username: string;
  display_name: string | null;
  email: string | null;
  email_verified_at: Date | null;
  roles: string[];
  deleted_at: Date | null;
  banned_at: Date | null;
  changes: number;
  voices: string[];
  passkeys: number;
  authenticator: boolean;
  last_seen: Date | null;
}

const MEMBER_SELECT = `
  SELECT u.id, u.username, u.display_name, u.email, u.email_verified_at, u.roles, u.deleted_at, u.banned_at,
         (SELECT count(*)::int FROM staff_permissions p WHERE p.user_id = u.id AND (p.expires_at IS NULL OR p.expires_at > now())) AS changes,
         coalesce((SELECT array_agg(r.voice ORDER BY r.linked_at, r.voice) FROM recording_voices r WHERE r.user_id = u.id), '{}') AS voices,
         (SELECT count(*)::int FROM admin_passkeys k WHERE k.user_id = u.id) AS passkeys,
         EXISTS (SELECT 1 FROM admin_totp t WHERE t.user_id = u.id AND t.confirmed_at IS NOT NULL) AS authenticator,
         (SELECT max(coalesce(v.seen_at, v.verified_at)) FROM admin_totp_verifications v WHERE v.user_id = u.id) AS last_seen
    FROM users u`;

/** The actions the Team page shows in a person's history. */
const TEAM_ACTIONS = ['role_grant', 'role_revoke', 'permissions_change'];

type Client = Pick<pg.PoolClient, 'query'>;

export class TeamService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly access: Pick<AdminAccess, 'allowsAccount'> | null,
  ) {}

  /** Everyone holding a staff role, the owner first, then by username. */
  async list(): Promise<TeamMember[]> {
    const { rows } = await this.pool.query<MemberRow>(
      `${MEMBER_SELECT} WHERE u.deleted_at IS NULL AND u.roles && $1::text[] ORDER BY ($2 = ANY(u.roles)) DESC, lower(u.username)`,
      [PRIVILEGED_ROLES, OWNER_ROLE],
    );
    const live = await this.pool.query<{ user_id: string; permission: string; effect: 'allow' | 'deny'; voices: string[] | null; expires_at: Date | null }>(
      `SELECT user_id, permission, effect, voices, expires_at FROM staff_permissions
        WHERE user_id = ANY($1::uuid[]) AND (expires_at IS NULL OR expires_at > now())`,
      [rows.map((r) => r.id)],
    );
    const changesBy = new Map<string, PermissionChange[]>();
    for (const c of live.rows) {
      const list = changesBy.get(c.user_id) ?? [];
      list.push({ permission: c.permission as Permission, effect: c.effect, voices: c.voices, expiresAt: c.expires_at?.toISOString() ?? null });
      changesBy.set(c.user_id, list);
    }
    return rows.map((r) => this.member(r, staffAccess(r.roles, changesBy.get(r.id) ?? []).permissions));
  }

  /** One person as the Team page shows them, or null for an account that is gone. */
  async person(userId: string): Promise<TeamPerson | null> {
    const { rows } = await this.pool.query<MemberRow>(`${MEMBER_SELECT} WHERE u.id = $1 AND u.deleted_at IS NULL`, [userId]);
    if (!rows[0]) return null;
    const changes = await this.changesOf(this.pool, userId);
    const access = staffAccess(rows[0].roles, changes.filter((c) => c.live));
    const history = await this.pool.query<{ action: string; reason: string; by: string | null; created_at: Date; meta: unknown }>(
      `SELECT a.action, a.reason, u.username AS by, a.created_at, a.meta
         FROM admin_actions a LEFT JOIN users u ON u.id = a.admin_id AND u.deleted_at IS NULL
        WHERE a.target_user_id = $1 AND a.action = ANY($2::text[])
        ORDER BY a.created_at DESC LIMIT 30`,
      [userId, TEAM_ACTIONS],
    );
    return {
      member: this.member(rows[0], access.permissions),
      changes,
      access: { permissions: access.permissions, voices: access.voices },
      history: history.rows.map((h) => ({ action: h.action, reason: h.reason, by: h.by, at: h.created_at.toISOString(), meta: h.meta })),
    };
  }

  /**
   * Sets which team roles a person holds; roles set only on the server (the owner's, the legacy admin, founder) stay as
   * they are. A role is given only to a confirmed address that is not banned. Leaving the staff altogether clears their
   * permission changes too, so nothing comes back if they rejoin later.
   */
  async setRoles(adminId: string, userId: string, wanted: readonly TeamRole[], reason: string): Promise<RolesResult> {
    return this.inTransaction(async (client) => {
      const user = await this.lockTarget(client, adminId, userId);
      if (!user.ok) return user;
      const { roles, banned, verified } = user;
      const team = new Set<string>(wanted);
      const added = [...team].filter((r) => !roles.includes(r));
      const removed = roles.filter((r) => (TEAM_ROLES as readonly string[]).includes(r) && !team.has(r));
      if (added.length > 0 && (banned || !verified)) return { ok: false, code: banned ? 'USER_BANNED' : 'EMAIL_UNVERIFIED' };
      if (added.length === 0 && removed.length === 0) return { ok: true, roles: staffRoles(roles), added, removed };
      const next = [...roles.filter((r) => !removed.includes(r)), ...added];
      await client.query(`UPDATE users SET roles = $2 WHERE id = $1`, [userId, next]);
      if (!isPrivileged(next)) await client.query(`DELETE FROM staff_permissions WHERE user_id = $1`, [userId]);
      for (const [action, list] of [['role_grant', added], ['role_revoke', removed]] as const) {
        for (const role of list) {
          await client.query(`INSERT INTO admin_actions (target_user_id, admin_id, action, reason, meta) VALUES ($1, $2, $3, $4, $5::jsonb)`, [
            userId,
            adminId,
            action,
            reason,
            JSON.stringify({ role, before: roles, after: next }),
          ]);
        }
      }
      return { ok: true, roles: staffRoles(next), added, removed };
    });
  }

  /**
   * Applies a checked batch of changes (permissionChangeProblem) for one member of staff: 'inherit' removes the change,
   * the others replace it. Records which permissions the person gained and lost, worked out from their roles before and
   * after, so the history says what changed in effect and not only what was pressed.
   */
  async applyChanges(adminId: string, userId: string, changes: readonly PermissionChangeRequest[], reason: string): Promise<ChangesResult> {
    return this.inTransaction(async (client) => {
      const user = await this.lockTarget(client, adminId, userId);
      if (!user.ok) return user;
      if (!isPrivileged(user.roles)) return { ok: false, code: 'NOT_STAFF' };
      const before = staffAccess(user.roles, (await this.changesOf(client, userId)).filter((c) => c.live)).permissions;
      for (const c of changes) {
        if (c.effect === 'inherit') {
          await client.query(`DELETE FROM staff_permissions WHERE user_id = $1 AND permission = $2`, [userId, c.permission]);
        } else {
          await client.query(
            `INSERT INTO staff_permissions (user_id, permission, effect, voices, expires_at, set_by, set_at)
             VALUES ($1, $2, $3, $4, $5, $6, now())
             ON CONFLICT (user_id, permission) DO UPDATE
               SET effect = EXCLUDED.effect, voices = EXCLUDED.voices, expires_at = EXCLUDED.expires_at, set_by = EXCLUDED.set_by, set_at = now()`,
            [userId, c.permission, c.effect, c.effect === 'allow' ? (c.voices ?? null) : null, c.expiresAt ?? null, adminId],
          );
        }
      }
      const after = staffAccess(user.roles, (await this.changesOf(client, userId)).filter((c) => c.live)).permissions;
      const gained = after.filter((p) => !before.includes(p));
      const lost = before.filter((p) => !after.includes(p));
      await client.query(`INSERT INTO admin_actions (target_user_id, admin_id, action, reason, meta) VALUES ($1, $2, 'permissions_change', $3, $4::jsonb)`, [
        userId,
        adminId,
        reason,
        JSON.stringify({ changes, gained, lost }),
      ]);
      return { ok: true, gained, lost };
    });
  }

  private member(r: MemberRow, permissions: Permission[]): TeamMember {
    return {
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      roles: staffRoles(r.roles),
      owner: r.roles.includes(OWNER_ROLE),
      changes: r.changes,
      permissions,
      voices: r.voices,
      passkeys: r.passkeys,
      authenticator: r.authenticator,
      lastSeenAt: r.last_seen?.toISOString() ?? null,
      consoleAllowed: this.access ? this.access.allowsAccount(r) : isPrivileged(r.roles) && !r.banned_at && !r.deleted_at,
      banned: r.banned_at !== null,
    };
  }

  /** Every change kept for one person, lapsed ones included and marked, newest first. */
  private async changesOf(db: Client, userId: string): Promise<TeamChange[]> {
    const { rows } = await db.query<{
      permission: string;
      effect: 'allow' | 'deny';
      voices: string[] | null;
      expires_at: Date | null;
      set_at: Date;
      set_by: string | null;
      live: boolean;
    }>(
      `SELECT p.permission, p.effect, p.voices, p.expires_at, p.set_at, u.username AS set_by, (p.expires_at IS NULL OR p.expires_at > now()) AS live
         FROM staff_permissions p LEFT JOIN users u ON u.id = p.set_by
        WHERE p.user_id = $1 ORDER BY p.set_at DESC, p.permission`,
      [userId],
    );
    return rows.map((r) => ({
      permission: r.permission as Permission,
      effect: r.effect,
      voices: r.voices,
      expiresAt: r.expires_at?.toISOString() ?? null,
      setAt: r.set_at.toISOString(),
      setBy: r.set_by,
      live: r.live,
    }));
  }

  /** Locks the person's row and refuses the owner, the caller's own account and accounts that are gone. */
  private async lockTarget(
    client: Client,
    adminId: string,
    userId: string,
  ): Promise<{ ok: true; roles: string[]; banned: boolean; verified: boolean } | { ok: false; code: TeamRefusal }> {
    if (userId === adminId) return { ok: false, code: 'SELF' };
    const { rows } = await client.query<{ roles: string[]; banned: boolean; verified: boolean }>(
      `SELECT roles, banned_at IS NOT NULL AS banned, email_verified_at IS NOT NULL AS verified FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [userId],
    );
    const user = rows[0];
    if (!user) return { ok: false, code: 'NOT_FOUND' };
    if (user.roles.includes(OWNER_ROLE)) return { ok: false, code: 'OWNER' };
    return { ok: true, ...user };
  }

  private async inTransaction<T>(work: (client: pg.PoolClient) => Promise<T & ({ ok: true } | { ok: false })>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query(result.ok ? 'COMMIT' : 'ROLLBACK');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

/** The staff roles among an account's roles, in the catalogue's order. */
function staffRoles(roles: readonly string[]): string[] {
  return PRIVILEGED_ROLES.filter((r) => roles.includes(r));
}
