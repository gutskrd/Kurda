/** The staff audit trail's hash chain: what the check finds when the table is altered directly, and the nightly seal. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import pg from 'pg';
import { makeAuditSealJob } from '../jobs/audit-seal-jobs.js';
import type { JobContext } from '../jobs/registry.js';
import type { SecurityRecorder } from '../security/log.js';
import { FakeStorage } from '../test/fake-storage.js';
import { AuditService } from './audit-service.js';
import { checkAuditChain, sealAuditChain } from './audit-chain.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the audit trail’s chain (integration)', () => {
  let pool: pg.Pool;
  const admin = randomUUID();

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });
  afterAll(async () => {
    await pool.end();
  });

  /** Changes the table as someone with the database in hand could: with its triggers out of the way. */
  async function tamper(db: pg.PoolClient, sql: string, params: unknown[] = []): Promise<void> {
    await db.query(`SET LOCAL session_replication_role = 'replica'`);
    const res = await db.query(sql, params);
    await db.query(`SET LOCAL session_replication_role = 'origin'`);
    expect(res.rowCount).toBeGreaterThan(0);
  }

  /** A trail of five entries of its own, in a transaction that is rolled back, so the shared one keeps its chain. */
  async function withTrail(work: (db: pg.PoolClient, seqs: number[]) => Promise<void>): Promise<void> {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query(`SET LOCAL session_replication_role = 'replica'`);
      await db.query('DELETE FROM admin_audit_log');
      await db.query('DELETE FROM admin_audit_seals');
      await db.query(`SET LOCAL session_replication_role = 'origin'`);
      const audit = new AuditService(pool);
      for (let i = 1; i <= 5; i++) await audit.record(db, { adminId: admin, action: 'test.chain', targetId: String(i), before: { n: i }, reason: 'a reason' });
      const { rows } = await db.query<{ chain_seq: string }>('SELECT chain_seq FROM admin_audit_log ORDER BY chain_seq');
      await work(db, rows.map((r) => Number(r.chain_seq)));
    } finally {
      await db.query('ROLLBACK');
      db.release();
    }
  }

  it('finds an untouched trail whole, however it is read', async () => {
    await withTrail(async (db, seqs) => {
      expect(seqs).toEqual([1, 2, 3, 4, 5]);
      for (const batch of [1, 2, 5, 100]) {
        expect(await checkAuditChain(db, { batch })).toMatchObject({ intact: true, entries: 5, firstSeq: 1, lastSeq: 5, problem: null });
      }
    });
  });

  it('finds an empty trail whole', async () => {
    await withTrail(async (db) => {
      await tamper(db, 'DELETE FROM admin_audit_log');
      expect(await checkAuditChain(db)).toMatchObject({ intact: true, entries: 0, lastSeq: null });
      expect(await sealAuditChain(db, await checkAuditChain(db))).toBeNull();
    });
  });

  it.each([
    ['the reason', `reason = 'another reason'`],
    ['who did it', `admin_id = gen_random_uuid()`],
    ['when it was done', `created_at = created_at - interval '1 hour'`],
    ['what it was before', `before = '{"n": 99}'::jsonb`],
    ['the network it came from', `network_hash = 'elsewhere'`],
  ])('finds an entry with %s changed', async (_what, set) => {
    await withTrail(async (db) => {
      await tamper(db, `UPDATE admin_audit_log SET ${set} WHERE chain_seq = 3`);
      expect((await checkAuditChain(db)).problem).toMatchObject({ kind: 'changed', seq: 3 });
    });
  });

  it('finds an entry taken out of the middle', async () => {
    await withTrail(async (db) => {
      await tamper(db, 'DELETE FROM admin_audit_log WHERE chain_seq = 3');
      expect((await checkAuditChain(db)).problem).toMatchObject({ kind: 'missing', seq: 3 });
    });
  });

  it('finds an entry changed together with its own fingerprint, by the entry after it', async () => {
    await withTrail(async (db) => {
      await tamper(db, `UPDATE admin_audit_log SET reason = 'another reason' WHERE chain_seq = 3`);
      await tamper(
        db,
        `UPDATE admin_audit_log a SET row_hash = sha256(coalesce(prev_hash, ''::bytea) || convert_to(admin_audit_entry_text(a), 'UTF8')) WHERE chain_seq = 3`,
      );
      expect((await checkAuditChain(db)).problem).toMatchObject({ kind: 'relinked', seq: 4 });
    });
  });

  it('finds the newest entries cut off, or written again whole, by the seal', async () => {
    await withTrail(async (db) => {
      const seal = await sealAuditChain(db, await checkAuditChain(db));
      expect(seal).toMatchObject({ seq: 5, entries: 5 });
      await db.query('SAVEPOINT sealed');
      await tamper(db, 'DELETE FROM admin_audit_log WHERE chain_seq > 3');
      expect((await checkAuditChain(db)).problem).toMatchObject({ kind: 'missing', seq: 5 });
      // two others put in their place, linked as real ones are
      const audit = new AuditService(pool);
      for (const n of ['4', '5']) await audit.record(db, { adminId: admin, action: 'test.chain', targetId: n });
      expect((await checkAuditChain(db)).problem).toMatchObject({ kind: 'seal', seq: 5 });

      await db.query('ROLLBACK TO SAVEPOINT sealed');
      expect((await checkAuditChain(db)).intact).toBe(true);
      expect((await checkAuditChain(db)).lastSeal).toMatchObject({ seq: 5, hash: seal!.hash });
    });
  });

  it('lets retention take sealed entries once their two years are over', async () => {
    await withTrail(async (db) => {
      await sealAuditChain(db, await checkAuditChain(db));
      await tamper(db, `UPDATE admin_audit_seals SET entry_at = now() - interval '2 years 1 day'`);
      await tamper(db, 'DELETE FROM admin_audit_log WHERE chain_seq <= 5');
      expect((await checkAuditChain(db)).intact).toBe(true);
      await sealAuditChain(db, await checkAuditChain(db));
      expect((await db.query('SELECT 1 FROM admin_audit_seals')).rowCount).toBe(0);
    });
  });

  it('refuses to change, delete or empty the seals', async () => {
    await withTrail(async (db) => {
      await sealAuditChain(db, await checkAuditChain(db));
      for (const sql of [`UPDATE admin_audit_seals SET entries = 1`, `DELETE FROM admin_audit_seals`, `TRUNCATE admin_audit_seals`]) {
        await db.query('SAVEPOINT attempt');
        await expect(db.query(sql)).rejects.toThrow(/append-only/);
        await db.query('ROLLBACK TO SAVEPOINT attempt');
      }
    });
  });

  describe('the nightly job', () => {
    const ctx = { log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } } as unknown as JobContext;

    it('seals a whole trail in the database and the private bucket, once for each newest entry', async () => {
      await withTrail(async (db) => {
        const storage = new FakeStorage();
        const security: SecurityRecorder = { record: vi.fn(async () => undefined) };
        const job = makeAuditSealJob(db, { security, storage: storage as never });
        await job.handler({}, ctx);
        await job.handler({}, ctx);
        expect((await db.query('SELECT 1 FROM admin_audit_seals')).rowCount).toBe(1);
        const [[key, body] = ['', Buffer.alloc(0)], ...others] = [...storage.privateFiles];
        expect(others).toEqual([]);
        expect(key).toMatch(/^audit-seal\/\d{4}-\d{2}-\d{2}-5\.json$/);
        expect(JSON.parse(body.toString())).toMatchObject({ seq: 5, entries: 5, hash: (await checkAuditChain(db)).lastHash });
        expect(security.record).not.toHaveBeenCalled();
      });
    });

    it('raises a broken trail once, and never seals it', async () => {
      await withTrail(async (db) => {
        await tamper(db, `UPDATE admin_audit_log SET reason = 'another reason' WHERE chain_seq = 2`);
        const record = vi.fn<SecurityRecorder['record']>(async (kind, input) => {
          await db.query(`INSERT INTO security_events (kind, severity, category, details) VALUES ($1, 'critical', 'access', $2::jsonb)`, [
            kind,
            JSON.stringify(input?.details ?? {}),
          ]);
        });
        const job = makeAuditSealJob(db, { security: { record } });
        await job.handler({}, ctx);
        await job.handler({}, ctx);
        expect(record).toHaveBeenCalledTimes(1);
        expect(record).toHaveBeenCalledWith('audit.chain_broken', { details: { problem: 'changed', seq: '2', entries: 5 } });
        expect((await db.query('SELECT 1 FROM admin_audit_seals')).rowCount).toBe(0);
      });
    });
  });
});
