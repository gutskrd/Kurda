import type { FastifyRequest } from 'fastify';
import type pg from 'pg';
import { sessionNameFromAgent } from '../auth/session-name.js';
import { escapeLike } from '../db/like.js';
import { networkHashOf } from '../net/network-key.js';
import { trustedCountry } from '../plugins/client-ip.js';
import { currentRequest } from '../security/context.js';

/** A pg executor: the pool (own transaction) or a client (caller's transaction). */
export interface Executor {
  query: pg.Pool['query'];
}

export interface AuditEntry {
  adminId: string;
  /** Dotted verb, e.g. 'user.ban', 'content.publish', 'wallet.adjust'. */
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  requestId?: string | null;
  /** the request that did it, for a caller outside its handler; otherwise the one being served */
  request?: FastifyRequest;
}

export interface AuditFilters {
  adminId?: string;
  action?: string;
  targetId?: string;
  /**
   * Only entries after this one, newest first (the previous page's last row). An id rather than a time, because rows
   * share a millisecond (pg returns milliseconds, the table holds microseconds) and a time cursor skipped them.
   */
  beforeId?: string;
  limit?: number;
}

export interface AuditRow {
  id: string;
  adminId: string;
  /** who the admin is, so the trail reads as names; null once the account is gone */
  adminUsername: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  requestId: string | null;
  /** the session it was done in, as the Security page lists sessions */
  sessionId: string | null;
  /** the network it came from, as a keyed hash: the same network always reads the same */
  network: string | null;
  country: string | null;
  /** browser and system */
  device: string | null;
  createdAt: Date;
}

interface Origin {
  familyId: string | null;
  network: string | null;
  country: string | null;
  device: string | null;
}

/** Where an entry came from, only when the request is the admin's own: a job or another person's request says nothing about them. */
function originOf(req: FastifyRequest | undefined, adminId: string): Origin {
  if (req?.user?.id !== adminId) return { familyId: null, network: null, country: null, device: null };
  return {
    familyId: req.user.familyId ?? null,
    network: networkHashOf(req.ip),
    country: trustedCountry(req),
    device: sessionNameFromAgent(req.headers['user-agent']) ?? null,
  };
}

/**
 * Immutable admin audit trail. `record` takes any executor so a service can write the audit in the mutation's own
 * transaction: if the audit insert fails, the action rolls back. A DB trigger makes rows append-only, and links each to
 * the one before it (audit-chain.ts).
 */
export class AuditService {
  constructor(private readonly pool: pg.Pool) {}

  async record(executor: Executor, entry: AuditEntry): Promise<void> {
    const origin = originOf(entry.request ?? currentRequest(), entry.adminId);
    await executor.query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, before, after, reason, request_id, family_id, network_hash, country, device)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9, $10, $11, $12)`,
      [
        entry.adminId,
        entry.action,
        entry.targetType ?? null,
        entry.targetId ?? null,
        entry.before === undefined ? null : JSON.stringify(entry.before),
        entry.after === undefined ? null : JSON.stringify(entry.after),
        entry.reason ?? null,
        entry.requestId ?? null,
        origin.familyId,
        origin.network,
        origin.country,
        origin.device,
      ],
    );
  }

  /** Search the trail, newest first, filtered by admin / action prefix / target. */
  async search(filters: AuditFilters = {}): Promise<AuditRow[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filters.adminId) {
      params.push(filters.adminId);
      clauses.push(`a.admin_id = $${params.length}`);
    }
    if (filters.action) {
      params.push(`${escapeLike(filters.action)}%`);
      clauses.push(`a.action LIKE $${params.length}`);
    }
    if (filters.targetId) {
      params.push(filters.targetId);
      clauses.push(`a.target_id = $${params.length}`);
    }
    if (filters.beforeId) {
      params.push(filters.beforeId);
      // an id that is not in the trail compares as null: nothing older to show
      clauses.push(`(a.created_at, a.id) < (SELECT created_at, id FROM admin_audit_log WHERE id = $${params.length})`);
    }
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    params.push(limit);
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string; admin_id: string; admin_username: string | null; action: string; target_type: string | null; target_id: string | null;
      before: unknown; after: unknown; reason: string | null; request_id: string | null;
      family_id: string | null; network_hash: string | null; country: string | null; device: string | null; created_at: Date;
    }>(
      `SELECT a.id, a.admin_id, u.username AS admin_username, a.action, a.target_type, a.target_id, a.before, a.after,
              a.reason, a.request_id, a.family_id, a.network_hash, a.country, a.device, a.created_at
       FROM admin_audit_log a LEFT JOIN users u ON u.id = a.admin_id
       ${where} ORDER BY a.created_at DESC, a.id DESC LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      adminId: r.admin_id,
      adminUsername: r.admin_username,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      before: r.before,
      after: r.after,
      reason: r.reason,
      requestId: r.request_id,
      sessionId: r.family_id,
      network: r.network_hash,
      country: r.country,
      device: r.device,
      createdAt: r.created_at,
    }));
  }
}
