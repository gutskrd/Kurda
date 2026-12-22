import type pg from 'pg';
import { z } from 'zod';
import { checkAuditChain, sealAuditChain, type AuditChainReport } from '../admin/audit-chain.js';
import { PrivateStorageUnavailable, type MediaStorage } from '../media/storage.js';
import type { SecurityRecorder } from '../security/log.js';
import { defineJob, type JobDefinition } from './registry.js';

/**
 * Once a day the staff audit trail is checked end to end (admin/audit-chain.ts). A whole chain is sealed at its newest
 * entry, in the database and as a small file in the private bucket, where someone who can change the database cannot
 * reach it. A broken chain is a critical security event, raised once for each break.
 */

export const AUDIT_SEAL_JOB_NAME = 'audit-seal';
export const AUDIT_SEAL_INTERVAL_MS = 24 * 3_600_000;

type Executor = Pick<pg.Pool, 'query'>;

export interface AuditSealDeps {
  /** where a break is raised; only the worker that runs the job needs one */
  security?: SecurityRecorder | null;
  storage?: MediaStorage | null;
}

/** Whether this break was already raised, so a chain that stays broken alerts once rather than every night. */
async function alreadyRaised(pool: Executor, report: AuditChainReport): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM security_events WHERE kind = 'audit.chain_broken' AND details->>'problem' = $1 AND details->>'seq' = $2 LIMIT 1`,
    [report.problem!.kind, String(report.problem!.seq)],
  );
  return rows.length > 0;
}

export function makeAuditSealJob(pool: Executor, deps: AuditSealDeps = {}): JobDefinition<Record<string, never>> {
  return defineJob({
    name: AUDIT_SEAL_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const report = await checkAuditChain(pool);
      if (!report.intact) {
        const problem = report.problem!;
        ctx.log.error({ problem: problem.kind, seq: problem.seq }, 'staff audit trail chain is broken');
        if (deps.security && !(await alreadyRaised(pool, report))) {
          await deps.security.record('audit.chain_broken', { details: { problem: problem.kind, seq: String(problem.seq), entries: report.entries } });
        }
      }
      const seal = await sealAuditChain(pool, report);
      if (!seal) {
        ctx.log.info({ intact: report.intact, entries: report.entries }, 'staff audit trail checked');
        return;
      }
      if (deps.storage?.hasPrivateBucket) {
        const day = seal.sealedAt.toISOString().slice(0, 10);
        const body = Buffer.from(JSON.stringify({ seq: seal.seq, hash: seal.hash, entryAt: seal.entryAt.toISOString(), entries: seal.entries, sealedAt: seal.sealedAt.toISOString() }));
        try {
          await deps.storage.putPrivate(`audit-seal/${day}-${seal.seq}.json`, body, 'application/json');
        } catch (err) {
          if (!(err instanceof PrivateStorageUnavailable)) ctx.log.warn({ err }, 'audit seal not copied to the private bucket');
        }
      }
      ctx.log.info({ seq: seal.seq, entries: seal.entries }, 'staff audit trail sealed');
    },
  });
}
