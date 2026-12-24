import type pg from 'pg';
import { DELETE_BATCH, deleteInBatches } from '../db/batches.js';
import { forgetOldHomeSeen } from '../feed/homeSeen.js';
import { transactionHashSql } from '../iap/locks.js';
import { OPEN_CASE_PREDICATE } from '../moderation/reports-service.js';

/**
 * Ends for the records nothing else deletes while the account lives: support mail, store receipts and ended
 * subscriptions, copyright notices once their case is closed, deleted accounts' usernames once their hold is over, what
 * Home has shown each reader, and the staff audit trail and Access log, each kept only as long as the privacy policy says.
 * Run daily by jobs/retention-jobs.ts, beside data exports' own end (gdpr/service.ts `expireExports`). The wallet's
 * ledger is not among them: it is the account's balance, and goes only with the account.
 */

/** Support mail is kept two years from its arrival, for the questions that follow it. */
export const SUPPORT_MAIL_KEPT_YEARS = 2;
/** Store receipts and ended subscriptions are kept seven years, as bookkeeping law asks. */
export const STORE_RECORDS_KEPT_YEARS = 7;
/** Copyright notices and counter-notices are kept three years after their last decision. */
export const COPYRIGHT_KEPT_YEARS = 3;
/**
 * The staff audit trail and the Access log of who read members' messages are kept two years, long enough to answer a
 * complaint or an inquiry about what staff did; the tables refuse any younger delete themselves.
 */
export const STAFF_RECORDS_KEPT_YEARS = 2;

export interface RetentionCounts {
  supportMail: number;
  receipts: number;
  subscriptions: number;
  copyrightNotices: number;
  releasedUsernames: number;
  auditTrail: number;
  accessLog: number;
  homeSeen: number;
}

/** Support mail received more than SUPPORT_MAIL_KEPT_YEARS ago, with the replies to it (by foreign key). */
export function forgetOldSupportMail(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(db, 'support_emails', `received_at < now() - make_interval(years => $1::int)`, [SUPPORT_MAIL_KEPT_YEARS]);
}

/**
 * Store receipts older than STORE_RECORDS_KEPT_YEARS. Each leaves its transaction's hash behind in the same statement,
 * since the receipt was what refused a second redeem (iap/locks.ts `storeTransactionClosed`).
 */
export async function retireOldReceipts(db: Pick<pg.Pool, 'query'>, batch: number = DELETE_BATCH): Promise<number> {
  let retired = 0;
  for (;;) {
    const res = await db.query<{ n: number }>(
      `WITH gone AS (
         DELETE FROM iap_receipts
          WHERE ctid IN (SELECT ctid FROM iap_receipts WHERE created_at < now() - make_interval(years => $1::int) LIMIT ${batch})
          RETURNING platform, transaction_id
       ), kept AS (
         INSERT INTO iap_retired_transactions (platform, transaction_hash)
         SELECT platform, ${transactionHashSql('transaction_id')} FROM gone
         ON CONFLICT DO NOTHING
       )
       SELECT count(*)::int AS n FROM gone`,
      [STORE_RECORDS_KEPT_YEARS],
    );
    const n = res.rows[0]?.n ?? 0;
    retired += n;
    if (n < batch) return retired;
  }
}

/**
 * Hevalo+ subscriptions that ended, lapsed or refunded, more than STORE_RECORDS_KEPT_YEARS ago. The later of their end
 * and their last change counts, since a refund can come after the paid time ran out.
 */
export function forgetEndedSubscriptions(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(
    db,
    'plus_subscriptions',
    `state IN ('expired', 'revoked') AND GREATEST(expires_at, updated_at) < now() - make_interval(years => $1::int)`,
    [STORE_RECORDS_KEPT_YEARS],
  );
}

/**
 * Copyright notices whose last step is more than COPYRIGHT_KEPT_YEARS behind them, with their counter-notice (by
 * foreign key). A notice still waits while it is undecided, its decision is not yet sent, its case is open, or the
 * review a counter-notice asked for is not decided; and the clock starts at the latest of those steps.
 */
export function forgetClosedCopyrightNotices(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(
    db,
    'copyright_notices',
    `status <> 'received' AND outcome_sent_at IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM moderation_cases c WHERE c.id = copyright_notices.case_id AND c.${OPEN_CASE_PREDICATE})
     AND NOT EXISTS (
       SELECT 1 FROM copyright_counter_notices cc JOIN appeals a ON a.id = cc.appeal_id
        WHERE cc.notice_id = copyright_notices.id AND a.decided_at IS NULL
     )
     AND GREATEST(
       created_at,
       outcome_sent_at,
       (SELECT c.resolved_at FROM moderation_cases c WHERE c.id = copyright_notices.case_id),
       (SELECT GREATEST(cc.created_at, cc.forwarded_at, cc.restore_not_before, a.decided_at)
          FROM copyright_counter_notices cc LEFT JOIN appeals a ON a.id = cc.appeal_id
         WHERE cc.notice_id = copyright_notices.id)
     ) < now() - make_interval(years => $1::int)`,
    [COPYRIGHT_KEPT_YEARS],
  );
}

/** Usernames held for deleted accounts (gdpr/service.ts `anonymize`) whose hold has ended; their names are free already. */
export function forgetReleasedUsernames(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(db, 'username_history', `user_id IS NULL AND held_until <= now()`);
}

/**
 * Staff audit trail rows (admin/audit-service.ts) older than STAFF_RECORDS_KEPT_YEARS, from the front of their chain up
 * to the first row still kept. Two rows written at the same moment can stand in the chain in the other order, and a gap
 * between them would read as tampering (admin/audit-chain.ts).
 */
export function forgetOldAuditTrail(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(
    db,
    'admin_audit_log',
    `created_at < now() - make_interval(years => $1::int)
     AND chain_seq < coalesce(
       (SELECT min(kept.chain_seq) FROM admin_audit_log kept WHERE kept.created_at >= now() - make_interval(years => $1::int)),
       ${Number.MAX_SAFE_INTEGER}
     )`,
    [STAFF_RECORDS_KEPT_YEARS],
  );
}

/** Access log rows (message-access/service.ts) older than STAFF_RECORDS_KEPT_YEARS. */
export function forgetOldAccessLog(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(db, 'message_access_log', `at < now() - make_interval(years => $1::int)`, [STAFF_RECORDS_KEPT_YEARS]);
}

/** Every sweep above, one after the other. */
export async function endKeptRecords(db: Pick<pg.Pool, 'query'>): Promise<RetentionCounts> {
  return {
    supportMail: await forgetOldSupportMail(db),
    receipts: await retireOldReceipts(db),
    subscriptions: await forgetEndedSubscriptions(db),
    copyrightNotices: await forgetClosedCopyrightNotices(db),
    releasedUsernames: await forgetReleasedUsernames(db),
    auditTrail: await forgetOldAuditTrail(db),
    accessLog: await forgetOldAccessLog(db),
    homeSeen: await forgetOldHomeSeen(db),
  };
}
