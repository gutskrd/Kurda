/**
 * Checks that the staff audit trail is whole. Each entry's fingerprint covers its own fields and the entry before it
 * (migration 1751001190000), so a changed, removed or relinked entry breaks the chain from there on. Retention deletes
 * entries older than two years, so the walk starts at the oldest kept entry; the nightly seals then show entries cut
 * from either end, or a chain worked out again from some point on.
 */
import type pg from 'pg';
import { STAFF_RECORDS_KEPT_YEARS } from '../gdpr/retention.js';

type Executor = Pick<pg.Pool, 'query'>;

/**
 * - `changed`: an entry's fields no longer match its fingerprint.
 * - `missing`: an entry is gone that retention would still keep.
 * - `relinked`: an entry no longer points at the one before it.
 * - `seal`: the entry a seal noted now has another fingerprint, so the chain was worked out again from there.
 */
export type AuditChainProblemKind = 'changed' | 'missing' | 'relinked' | 'seal';

export interface AuditChainProblem {
  kind: AuditChainProblemKind;
  /** the first place in the chain where it breaks */
  seq: number;
  /** when that entry was written, when it is still there or a seal remembers it */
  at: Date | null;
}

export interface AuditSeal {
  seq: number;
  hash: string;
  /** when the sealed entry was written */
  entryAt: Date;
  entries: number;
  sealedAt: Date;
}

export interface AuditChainReport {
  intact: boolean;
  /** entries kept */
  entries: number;
  firstSeq: number | null;
  lastSeq: number | null;
  lastHash: string | null;
  lastAt: Date | null;
  /** seals compared against the chain */
  seals: number;
  lastSeal: AuditSeal | null;
  problem: AuditChainProblem | null;
}

interface ChainRow {
  seq: string;
  prev: string | null;
  hash: string;
  computed: string;
  at: Date;
}

interface SealRow {
  seq: string;
  hash: string;
  entry_at: Date;
  entries: number;
  sealed_at: Date;
  /** whether retention still keeps the sealed entry */
  kept: boolean;
}

const BATCH = 2000;

/** Walks the whole chain in order, then holds it against every seal. Reads only. */
export async function checkAuditChain(db: Executor, opts: { batch?: number } = {}): Promise<AuditChainReport> {
  const batch = opts.batch ?? BATCH;
  const { rows: sealRows } = await db.query<SealRow>(
    `SELECT seq, encode(row_hash, 'hex') AS hash, entry_at, entries, sealed_at,
            entry_at >= now() - make_interval(years => $1::int) AS kept
       FROM admin_audit_seals ORDER BY seq`,
    [STAFF_RECORDS_KEPT_YEARS],
  );
  const seals = sealRows.map((r) => ({ ...r, seqNo: Number(r.seq) }));
  const sealAt = new Map(seals.map((s) => [s.seqNo, s]));

  let entries = 0;
  let firstSeq: number | null = null;
  let last: { seq: number; hash: string; at: Date } | null = null;
  let problem: AuditChainProblem | null = null;
  const note = (p: AuditChainProblem) => {
    if (!problem || p.seq < problem.seq) problem = p;
  };

  for (let after = 0; ; ) {
    const { rows } = await db.query<ChainRow>(
      `SELECT chain_seq AS seq, encode(prev_hash, 'hex') AS prev, encode(row_hash, 'hex') AS hash,
              encode(sha256(coalesce(prev_hash, ''::bytea) || convert_to(admin_audit_entry_text(a), 'UTF8')), 'hex') AS computed,
              created_at AS at
         FROM admin_audit_log a WHERE chain_seq > $1 ORDER BY chain_seq LIMIT $2`,
      [after, batch],
    );
    for (const row of rows) {
      const seq = Number(row.seq);
      entries += 1;
      if (firstSeq === null) {
        firstSeq = seq;
        // The first kept entry points at one retention removed, unless it began the chain.
        if ((seq === 1) !== (row.prev === null)) note({ kind: 'relinked', seq, at: row.at });
      } else if (last && seq !== last.seq + 1) {
        note({ kind: 'missing', seq: last.seq + 1, at: null });
      } else if (last && row.prev !== last.hash) {
        note({ kind: 'relinked', seq, at: row.at });
      }
      if (row.computed !== row.hash) note({ kind: 'changed', seq, at: row.at });
      const seal = sealAt.get(seq);
      if (seal && seal.hash !== row.hash) note({ kind: 'seal', seq, at: row.at });
      sealAt.delete(seq);
      last = { seq, hash: row.hash, at: row.at };
    }
    if (rows.length < batch) break;
    after = Number(rows[rows.length - 1]!.seq);
  }

  // Seals whose entry is gone: fine once retention removed it, otherwise the entry was cut.
  for (const seal of sealAt.values()) {
    if (seal.kept) note({ kind: 'missing', seq: seal.seqNo, at: seal.entry_at });
  }

  const newest = seals[seals.length - 1];
  const found = problem as AuditChainProblem | null;
  return {
    intact: found === null,
    entries,
    firstSeq,
    lastSeq: last?.seq ?? null,
    lastHash: last?.hash ?? null,
    lastAt: last?.at ?? null,
    seals: seals.length,
    lastSeal: newest ? { seq: newest.seqNo, hash: newest.hash, entryAt: newest.entry_at, entries: newest.entries, sealedAt: newest.sealed_at } : null,
    problem: found,
  };
}

/**
 * Notes the newest entry as a seal when the chain is whole and has grown since the last one. A broken chain is never
 * sealed, so a seal always vouches for a chain that checked out. Seals older than the entries retention keeps go too.
 */
export async function sealAuditChain(db: Executor, report: AuditChainReport): Promise<AuditSeal | null> {
  await db.query(`DELETE FROM admin_audit_seals WHERE entry_at < now() - make_interval(years => $1::int)`, [STAFF_RECORDS_KEPT_YEARS]);
  if (!report.intact || report.lastSeq === null || report.lastHash === null || report.lastAt === null) return null;
  if (report.lastSeal && report.lastSeal.seq >= report.lastSeq) return null;
  const { rows } = await db.query<{ sealed_at: Date }>(
    `INSERT INTO admin_audit_seals (seq, row_hash, entry_at, entries) VALUES ($1, decode($2, 'hex'), $3, $4)
     ON CONFLICT (seq) DO NOTHING RETURNING sealed_at`,
    [report.lastSeq, report.lastHash, report.lastAt, report.entries],
  );
  if (!rows[0]) return null;
  return { seq: report.lastSeq, hash: report.lastHash, entryAt: report.lastAt, entries: report.entries, sealedAt: rows[0].sealed_at };
}
