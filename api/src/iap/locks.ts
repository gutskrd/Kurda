/** Locks and checks shared by the store purchase paths. */
import type pg from 'pg';
import type { IapPlatform } from './verifier.js';

/** One store transaction's redeem and refund, one after the other, so a refund cannot pass a redeem that is committing. */
export async function lockStoreTransaction(client: pg.PoolClient, platform: IapPlatform, transactionId: string): Promise<void> {
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`iap-transaction:${platform}:${transactionId}`]);
}

/** SQL for how a retired store transaction is kept: the hex SHA-256 of its id, with nothing to say whose it was. */
export function transactionHashSql(expr: string): string {
  return `encode(sha256(convert_to(${expr}, 'UTF8')), 'hex')`;
}

/**
 * Whether a store transaction can never be redeemed: refunded by the store before it was, or redeemed so long ago that
 * its receipt was deleted (gdpr/retention.ts) and only its hash is left.
 */
export async function storeTransactionClosed(client: pg.PoolClient, platform: IapPlatform, transactionId: string): Promise<boolean> {
  const closed = await client.query(
    `SELECT 1 FROM iap_unredeemed_refunds WHERE platform = $1 AND transaction_id = $2::text
     UNION ALL
     SELECT 1 FROM iap_retired_transactions WHERE platform = $1 AND transaction_hash = ${transactionHashSql('$2::text')}`,
    [platform, transactionId],
  );
  return (closed.rowCount ?? 0) > 0;
}
