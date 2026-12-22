/** The daily retention sweeps: what each deletes once its time has passed, and what it keeps. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { checkAuditChain } from '../admin/audit-chain.js';
import { FakeStorage } from '../test/fake-storage.js';
import { storeTransactionClosed } from '../iap/locks.js';
import { EXPORT_KEPT_DAYS, GdprService } from './service.js';
import {
  COPYRIGHT_KEPT_YEARS,
  STAFF_RECORDS_KEPT_YEARS,
  STORE_RECORDS_KEPT_YEARS,
  SUPPORT_MAIL_KEPT_YEARS,
  forgetClosedCopyrightNotices,
  forgetEndedSubscriptions,
  forgetOldAccessLog,
  forgetOldAuditTrail,
  forgetOldSupportMail,
  retireOldReceipts,
} from './retention.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('retention sweeps (integration)', () => {
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let userId: string;
  const caseIds: string[] = [];

  /** An interval this far past (positive) or short of (negative) a span of years or days, as SQL. */
  const ago = (years: number, days: number) => `now() - make_interval(years => ${years}, days => ${days})`;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const r = await pool.query<{ id: string }>(`INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`, [
      `keep_${suffix}@it.kurda.app`,
      `keep_${suffix}`,
    ]);
    userId = r.rows[0]!.id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM support_emails WHERE provider_id LIKE $1`, [`keep-${suffix}-%`]);
    await pool.query(`DELETE FROM copyright_notices WHERE notifier_email LIKE $1`, [`%_${suffix}@example.com`]);
    await pool.query(`DELETE FROM appeals WHERE case_id = ANY($1::uuid[])`, [caseIds]);
    await pool.query(`DELETE FROM moderation_cases WHERE id = ANY($1::uuid[])`, [caseIds]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await pool.end();
  });

  /** A trail of its own to sweep, inside a transaction that is rolled back, so the shared one keeps its chain. */
  async function withOwnTrail(work: (db: pg.PoolClient, audit: (at: string) => Promise<string>) => Promise<void>): Promise<void> {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query(`SET LOCAL session_replication_role = 'replica'`);
      await db.query(`DELETE FROM admin_audit_log`);
      await db.query(`SET LOCAL session_replication_role = 'origin'`);
      await work(db, async (at) => {
        const { rows } = await db.query<{ id: string }>(
          `INSERT INTO admin_audit_log (admin_id, action, target_id, created_at) VALUES ($1, 'test.retention', $2, ${at}) RETURNING id`,
          [userId, `keep-${suffix}`],
        );
        return rows[0]!.id;
      });
    } finally {
      await db.query('ROLLBACK');
      db.release();
    }
  }

  /** A statement the table must refuse, with the transaction still usable after it. */
  async function refused(db: pg.PoolClient, sql: string, params: unknown[]): Promise<void> {
    await db.query('SAVEPOINT attempt');
    await expect(db.query(sql, params)).rejects.toThrow(/append-only/);
    await db.query('ROLLBACK TO SAVEPOINT attempt');
  }

  it('deletes the staff audit trail two years on, while it still refuses any younger change', async () => {
    await withOwnTrail(async (db, audit) => {
      await audit(ago(STAFF_RECORDS_KEPT_YEARS, 5));
      const old = await audit(ago(STAFF_RECORDS_KEPT_YEARS, 1));
      const young = await audit(ago(STAFF_RECORDS_KEPT_YEARS, -1));
      // an old row may go, but never be changed
      await refused(db, `UPDATE admin_audit_log SET reason = 'changed' WHERE id = $1`, [old]);

      expect(await forgetOldAuditTrail(db)).toBe(2);
      const left = await db.query<{ id: string }>(`SELECT id FROM admin_audit_log`);
      expect(left.rows.map((r) => r.id)).toEqual([young]);
      expect((await checkAuditChain(db)).intact).toBe(true);
      await refused(db, `DELETE FROM admin_audit_log WHERE id = $1`, [young]);
      await refused(db, `UPDATE admin_audit_log SET reason = 'changed' WHERE id = $1`, [young]);
    });
  });

  it('trims the staff audit trail only from its front, so a row out of step in time never leaves a gap', async () => {
    await withOwnTrail(async (db, audit) => {
      await audit(ago(STAFF_RECORDS_KEPT_YEARS, 3));
      const young = await audit(ago(STAFF_RECORDS_KEPT_YEARS, -1));
      const late = await audit(ago(STAFF_RECORDS_KEPT_YEARS, 1));
      expect(await forgetOldAuditTrail(db)).toBe(1);
      const left = await db.query<{ id: string }>(`SELECT id FROM admin_audit_log ORDER BY chain_seq`);
      expect(left.rows.map((r) => r.id)).toEqual([young, late]);
      expect((await checkAuditChain(db)).intact).toBe(true);
    });
  });

  it('deletes the Access log two years on, while it still refuses any younger change', async () => {
    const access = async (at: string) =>
      (
        await pool.query<{ id: string }>(`INSERT INTO message_access_log (at, kind, staff_id, basis) VALUES (${at}, 'listed', $1, 'report') RETURNING id`, [
          userId,
        ])
      ).rows[0]!.id;
    const old = await access(ago(STAFF_RECORDS_KEPT_YEARS, 1));
    const young = await access(ago(STAFF_RECORDS_KEPT_YEARS, -1));
    expect(await forgetOldAccessLog(pool)).toBeGreaterThanOrEqual(1);
    const left = await pool.query<{ id: string }>(`SELECT id FROM message_access_log WHERE id = ANY($1::uuid[])`, [[old, young]]);
    expect(left.rows.map((r) => r.id)).toEqual([young]);
    await expect(pool.query(`DELETE FROM message_access_log WHERE id = $1`, [young])).rejects.toThrow(/append-only/);
    await expect(pool.query(`UPDATE message_access_log SET messages = 1 WHERE id = $1`, [young])).rejects.toThrow(/append-only/);
  });

  it('deletes support mail two years after it arrived, with its replies, and keeps younger mail', async () => {
    const mail = async (name: string, receivedAt: string) =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO support_emails (provider_id, from_address, received_at) VALUES ($1, 'someone@example.com', ${receivedAt}) RETURNING id`,
          [`keep-${suffix}-${name}`],
        )
      ).rows[0]!.id;
    const old = await mail('old', ago(SUPPORT_MAIL_KEPT_YEARS, 1));
    const young = await mail('young', ago(SUPPORT_MAIL_KEPT_YEARS, -1));
    await pool.query(`INSERT INTO support_email_replies (email_id, body) VALUES ($1, 'thanks')`, [old]);

    expect(await forgetOldSupportMail(pool)).toBeGreaterThanOrEqual(1);
    const left = await pool.query<{ id: string }>(`SELECT id FROM support_emails WHERE id = ANY($1::uuid[])`, [[old, young]]);
    expect(left.rows.map((r) => r.id)).toEqual([young]);
    expect((await pool.query(`SELECT 1 FROM support_email_replies WHERE email_id = $1`, [old])).rowCount).toBe(0);
  });

  /* A receipt is what refuses a second redeem, so a deleted one must still refuse. */
  it('deletes store receipts after seven years and still refuses their transactions', async () => {
    const receipt = (txn: string, createdAt: string) =>
      pool.query(
        `INSERT INTO iap_receipts (user_id, platform, transaction_id, product_id, zer, created_at) VALUES ($1, 'apple', $2, 'zer_100', 100, ${createdAt})`,
        [userId, txn],
      );
    const oldTxn = `keep-${suffix}-old`;
    const youngTxn = `keep-${suffix}-young`;
    await receipt(oldTxn, ago(STORE_RECORDS_KEPT_YEARS, 1));
    await receipt(youngTxn, ago(STORE_RECORDS_KEPT_YEARS, -1));

    expect(await retireOldReceipts(pool, 1)).toBeGreaterThanOrEqual(1);
    const left = await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM iap_receipts WHERE user_id = $1`, [userId]);
    expect(left.rows.map((r) => r.transaction_id)).toEqual([youngTxn]);

    // only a hash is kept, with nothing naming the account
    const retired = await pool.query(`SELECT * FROM iap_retired_transactions WHERE transaction_hash = encode(sha256($1::bytea), 'hex')`, [
      Buffer.from(oldTxn),
    ]);
    expect(retired.rowCount).toBe(1);
    expect(JSON.stringify(retired.rows[0])).not.toContain(userId);

    const client = await pool.connect();
    try {
      expect(await storeTransactionClosed(client, 'apple', oldTxn)).toBe(true);
      expect(await storeTransactionClosed(client, 'google', oldTxn)).toBe(false);
      expect(await storeTransactionClosed(client, 'apple', `keep-${suffix}-never`)).toBe(false);
    } finally {
      client.release();
      await pool.query(`DELETE FROM iap_retired_transactions WHERE transaction_hash = encode(sha256($1::bytea), 'hex')`, [Buffer.from(oldTxn)]);
    }
  });

  it('deletes a Hevalo+ subscription seven years after it ended, and none that runs or ended since', async () => {
    const sub = async (key: string, state: string, expiresAt: string, updatedAt: string) =>
      pool.query(
        `INSERT INTO plus_subscriptions (user_id, platform, subscription_key, product_id, plan, state, expires_at, updated_at)
         VALUES ($1, 'apple', $2, 'plus_yearly', 'yearly', $3, ${expiresAt}, ${updatedAt})`,
        [userId, `keep-${suffix}-${key}`, state],
      );
    const long = ago(STORE_RECORDS_KEPT_YEARS, 1);
    await sub('ended', 'expired', long, long);
    await sub('refunded', 'revoked', long, long);
    await sub('recent', 'expired', ago(STORE_RECORDS_KEPT_YEARS, -1), ago(STORE_RECORDS_KEPT_YEARS, -1));
    // paid time long over, but refunded only lately
    await sub('lateRefund', 'revoked', long, 'now()');
    // a state the store has not settled is never swept
    await sub('active', 'active', long, long);

    expect(await forgetEndedSubscriptions(pool)).toBeGreaterThanOrEqual(2);
    const left = await pool.query<{ subscription_key: string }>(
      `SELECT subscription_key FROM plus_subscriptions WHERE user_id = $1 ORDER BY subscription_key`,
      [userId],
    );
    expect(left.rows.map((r) => r.subscription_key)).toEqual([`keep-${suffix}-active`, `keep-${suffix}-lateRefund`, `keep-${suffix}-recent`]);
  });

  it('deletes a copyright notice three years after its last step, and keeps any still open', async () => {
    const moderationCase = async (status: string, resolvedAt: string | null) => {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO moderation_cases (source, source_ref, severity, summary, source_created_at, status, resolved_at)
         VALUES ('copyright', $1, 1, 'notice', now(), $2, ${resolvedAt ?? 'NULL'}) RETURNING id`,
        [`keep-${suffix}-${caseIds.length}`, status],
      );
      caseIds.push(r.rows[0]!.id);
      return r.rows[0]!.id;
    };
    const notice = async (name: string, caseId: string, status: string, createdAt: string, outcomeSentAt: string | null) =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO copyright_notices (case_id, status, notifier_name, notifier_email, notifier_address, notifier_role, work, content_url,
                                          explanation, good_faith, accurate, signature, created_at, outcome_sent_at)
           VALUES ($1, $2, 'A Name', $3, 'A street 1', 'owner', 'A song', 'https://example.com/x', 'mine', true, true, 'A Name',
                   ${createdAt}, ${outcomeSentAt ?? 'NULL'})
           RETURNING id`,
          [caseId, status, `${name}_${suffix}@example.com`],
        )
      ).rows[0]!.id;
    const counter = async (noticeId: string, appealId: string | null, at: string) =>
      pool.query(
        `INSERT INTO copyright_counter_notices (notice_id, name, address, email, statement, good_faith, consent, signature, appeal_id,
                                                restore_not_before, created_at)
         VALUES ($1, 'B Name', 'B street 2', 'b@example.com', 'it is mine', true, true, 'B Name', $2, ${at}, ${at})`,
        [noticeId, appealId],
      );
    const appeal = async (caseId: string, decidedAt: string | null) =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO appeals (case_id, text, status, decided_at) VALUES ($1, 'please look again', $2, ${decidedAt ?? 'NULL'}) RETURNING id`,
          [caseId, decidedAt ? 'upheld' : 'open'],
        )
      ).rows[0]!.id;
    const long = ago(COPYRIGHT_KEPT_YEARS, 1);
    const lately = ago(COPYRIGHT_KEPT_YEARS, -1);

    const closedCase = await moderationCase('actioned', long);
    const closed = await notice('closed', closedCase, 'actioned', long, long);
    const countered = await notice('countered', closedCase, 'countered', long, long);
    await counter(countered, await appeal(closedCase, long), long);

    const openCase = await moderationCase('open', null);
    const inOpenCase = await notice('opencase', openCase, 'actioned', long, long);
    const undecided = await notice('undecided', closedCase, 'received', long, null);
    const unsent = await notice('unsent', closedCase, 'rejected', long, null);
    const appealing = await notice('appealing', closedCase, 'countered', long, long);
    await counter(appealing, await appeal(closedCase, null), long);
    const lateCase = await moderationCase('no_violation', lately);
    const decidedLately = await notice('lately', lateCase, 'rejected', long, long);
    const lateAppeal = await notice('lateappeal', closedCase, 'countered', long, long);
    await counter(lateAppeal, await appeal(closedCase, lately), long);

    expect(await forgetClosedCopyrightNotices(pool)).toBeGreaterThanOrEqual(2);
    const all = [closed, countered, inOpenCase, undecided, unsent, appealing, decidedLately, lateAppeal];
    const left = new Set(
      (await pool.query<{ id: string }>(`SELECT id FROM copyright_notices WHERE id = ANY($1::uuid[])`, [all])).rows.map((r) => r.id),
    );
    expect(left.has(closed)).toBe(false);
    expect(left.has(countered)).toBe(false);
    for (const kept of [inOpenCase, undecided, unsent, appealing, decidedLately, lateAppeal]) expect(left.has(kept)).toBe(true);
    // the counter-notice went with its notice
    expect((await pool.query(`SELECT 1 FROM copyright_counter_notices WHERE notice_id = $1`, [countered])).rowCount).toBe(0);
  });

  it('stops offering an export after its days, then deletes its file and its record', async () => {
    const storage = new FakeStorage();
    const service = new GdprService(pool, { storage: storage.asStorage });
    const { id: exportId } = await service.requestExport(userId);
    await service.fulfillExport(exportId);
    const key = (await pool.query<{ storage_key: string }>(`SELECT storage_key FROM user_exports WHERE id = $1`, [exportId])).rows[0]!.storage_key;
    const ready = await service.exportStatus(userId);
    expect(ready).toMatchObject({ status: 'ready', expiresAt: expect.any(String) });
    expect(Date.parse(ready.expiresAt!) - Date.parse(ready.completedAt!)).toBe(EXPORT_KEPT_DAYS * 86_400_000);

    const held = async () => (await pool.query(`SELECT 1 FROM user_exports WHERE id = $1`, [exportId])).rowCount;
    // not yet due: kept
    await service.expireExports();
    expect(storage.privateFiles.has(key)).toBe(true);
    expect(await held()).toBe(1);

    await pool.query(
      `UPDATE user_exports SET requested_at = now() - make_interval(days => $2 + 1), completed_at = now() - make_interval(days => $2, mins => 1) WHERE id = $1`,
      [exportId, EXPORT_KEPT_DAYS],
    );
    expect(await service.exportStatus(userId)).toEqual({ status: 'none' });

    // a file that cannot be deleted keeps its record for the next run
    const del = storage.delete.bind(storage);
    storage.delete = async () => {
      throw new Error('storage unavailable');
    };
    await service.expireExports();
    expect(await held()).toBe(1);
    storage.delete = del;

    expect(await service.expireExports()).toBeGreaterThanOrEqual(1);
    expect(storage.privateFiles.has(key)).toBe(false);
    expect(await held()).toBe(0);
    // and the person may ask for a new one
    expect((await service.requestExport(userId)).reused).toBe(false);
  });
});
