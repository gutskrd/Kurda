/** Locks shared by the store purchase paths. */
import type pg from 'pg';
import type { IapPlatform } from './verifier.js';

/** One store transaction's redeem and refund, one after the other, so a refund cannot pass a redeem that is committing. */
export async function lockStoreTransaction(client: pg.PoolClient, platform: IapPlatform, transactionId: string): Promise<void> {
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`iap-transaction:${platform}:${transactionId}`]);
}
