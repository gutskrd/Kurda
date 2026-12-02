import type pg from 'pg';
import { AppError } from '../plugins/errors.js';
import type { WalletService } from '../wallet/service.js';
import { evaluate, type FraudFlag, type FraudSignals, type FraudVerdict } from './rules.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/** The most of a giver's vault sales a review lists one by one; the totals count them all. */
const VAULT_EVIDENCE_SALES = 20;

export interface FraudReview {
  id: string;
  userId: string;
  /** who it is, for the admin's list; null once the account is gone */
  username: string | null;
  receiptId: string | null;
  flags: FraudFlag[];
  evidence: Record<string, unknown>;
  status: string;
  createdAt: Date;
}

/**
 * Payment-fraud pipeline: gathers per-account signals and runs the rules; when a purchase trips one, records a review
 * and holds the account's purchases, never banning it. Admins clear a hold, releasing held Zêr, or confirm it.
 */
export class FraudService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
  ) {}

  /** DB-derived signals for an account, read inside the caller's transaction. */
  async gatherSignals(
    client: Executor,
    userId: string,
  ): Promise<Pick<FraudSignals, 'purchasesLastHour' | 'refundsAfterSpend'>> {
    const velocity = await client.query<{ n: number }>(
      `SELECT count(*)::int n FROM iap_receipts
        WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
      [userId],
    );
    const refunds = await client.query<{ n: number }>(
      `SELECT count(*)::int n FROM iap_receipts
        WHERE user_id = $1 AND status = 'refunded' AND clawed_back < zer`,
      [userId],
    );
    return { purchasesLastHour: velocity.rows[0]!.n, refundsAfterSpend: refunds.rows[0]!.n };
  }

  /** Combine DB signals with per-receipt facts and run the rules. */
  async assess(
    client: Executor,
    userId: string,
    facts: { receiptReusedAcrossAccounts: boolean; familyShared: boolean },
  ): Promise<{ verdict: FraudVerdict; signals: FraudSignals }> {
    const base = await this.gatherSignals(client, userId);
    const signals: FraudSignals = { ...base, ...facts };
    return { verdict: evaluate(signals), signals };
  }

  async isHeld(client: Executor, userId: string): Promise<boolean> {
    const r = await client.query(`SELECT 1 FROM account_holds WHERE user_id = $1`, [userId]);
    return (r.rowCount ?? 0) > 0;
  }

  /** Put the account on hold and open a review (inside the caller's txn). */
  async hold(
    client: Executor,
    input: { userId: string; receiptId: string | null; flags: FraudFlag[]; evidence: Record<string, unknown> },
  ): Promise<void> {
    await client.query(
      `INSERT INTO account_holds (user_id, reason) VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [input.userId, input.flags.join(',') || 'manual'],
    );
    await client.query(
      `INSERT INTO fraud_reviews (user_id, receipt_id, flags, evidence)
       VALUES ($1, $2, $3, $4)`,
      [input.userId, input.receiptId, JSON.stringify(input.flags), JSON.stringify(input.evidence)],
    );
  }

  /** Open reviews, oldest first, for the admin queue. */
  async pendingReviews(): Promise<FraudReview[]> {
    const rows = await this.pool.query<{
      id: string;
      user_id: string;
      receipt_id: string | null;
      flags: FraudFlag[];
      evidence: Record<string, unknown>;
      status: string;
      created_at: Date;
      username: string | null;
    }>(
      `SELECT r.id, r.user_id, r.receipt_id, r.flags, r.evidence, r.status, r.created_at, u.username
         FROM fraud_reviews r LEFT JOIN users u ON u.id = r.user_id
        WHERE r.status = 'open' ORDER BY r.created_at`,
    );
    const sold = await this.vaultSalesOfGifts(rows.rows.map((r) => r.user_id));
    return rows.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      username: r.username,
      receiptId: r.receipt_id,
      flags: r.flags,
      // what the gift vault paid others for gifts this account gave, read as the review is looked at
      evidence: sold.has(r.user_id) ? { ...r.evidence, vaultSales: sold.get(r.user_id) } : r.evidence,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  /**
   * For each giver, gifts of theirs that recipients sold back in the gift vault: how many units and how much Zêr the vault
   * paid in all, and the newest sales with who sold and when. Zêr a refund later clawed back may have paid for them, so
   * whoever looks at the giver's review sees where it went; a sale already made is never undone.
   */
  private async vaultSalesOfGifts(giverIds: string[]): Promise<Map<string, { units: number; zer: number; recent: unknown[] }>> {
    const out = new Map<string, { units: number; zer: number; recent: unknown[] }>();
    if (giverIds.length === 0) return out;
    const rows = await this.pool.query<{ giver: string; units: number; zer: number; recent: unknown[] }>(
      `SELECT x.giver, sum(x.units)::int AS units, sum(x.zer)::int AS zer,
              (array_agg(json_build_object('saleId', x.sale_id, 'soldBy', x.seller, 'sku', x.sku, 'units', x.units, 'zer', x.zer, 'soldAt', x.at)
                         ORDER BY x.at DESC))[1:${VAULT_EVIDENCE_SALES}] AS recent
         FROM (SELECT g.from_user_id AS giver, s.id AS sale_id, u.username AS seller, s.sku, i.units, i.zer, s.created_at AS at
                 FROM vault_sale_items i
                 JOIN gifts g ON g.id = i.gift_id
                 JOIN vault_sales s ON s.id = i.sale_id
                 LEFT JOIN users u ON u.id = s.user_id
                WHERE g.from_user_id = ANY($1::uuid[])) x
        GROUP BY x.giver`,
      [[...new Set(giverIds)]],
    );
    for (const r of rows.rows) out.set(r.giver, { units: r.units, zer: r.zer, recent: r.recent });
    return out;
  }

  /**
   * Resolves a review: 'clear' releases the hold and grants any held Zêr; 'confirm' keeps the hold and grants nothing.
   * Never by the account under review.
   */
  async resolve(
    reviewId: string,
    decision: 'clear' | 'confirm',
    adminId: string,
  ): Promise<{ status: string; grantedZer: number }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ user_id: string; receipt_id: string | null; status: string }>(
        `SELECT user_id, receipt_id, status FROM fraud_reviews WHERE id = $1 FOR UPDATE`,
        [reviewId],
      );
      const review = res.rows[0];
      if (!review) throw new AppError('REVIEW_NOT_FOUND', 404, 'no such review');
      if (review.status !== 'open') throw new AppError('REVIEW_RESOLVED', 409, 'review already resolved');
      // clearing your own review would give you your own held Zêr; someone else decides it
      if (review.user_id === adminId) throw new AppError('OWN_REVIEW', 403, 'a review of your own account is decided by someone else');

      let grantedZer = 0;
      if (decision === 'clear') {
        grantedZer = await this.grantHeldReceipt(client, review.receipt_id);
        // release the hold only if this account has no other open reviews
        await client.query(
          `DELETE FROM account_holds a WHERE a.user_id = $1
             AND NOT EXISTS (
               SELECT 1 FROM fraud_reviews r
                WHERE r.user_id = $1 AND r.status = 'open' AND r.id <> $2
             )`,
          [review.user_id, reviewId],
        );
      }

      await client.query(
        `UPDATE fraud_reviews
            SET status = $2, resolved_at = now(), resolved_by = $3 WHERE id = $1`,
        [reviewId, decision === 'clear' ? 'cleared' : 'confirmed', adminId],
      );
      await client.query('COMMIT');
      return { status: decision === 'clear' ? 'cleared' : 'confirmed', grantedZer };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Grants a held receipt's Zêr, idempotently. */
  private async grantHeldReceipt(client: pg.PoolClient, receiptId: string | null): Promise<number> {
    if (!receiptId) return 0;
    const res = await client.query<{
      user_id: string;
      platform: string;
      transaction_id: string;
      zer: number;
      status: string;
    }>(`SELECT user_id, platform, transaction_id, zer, status FROM iap_receipts WHERE id = $1 FOR UPDATE`, [
      receiptId,
    ]);
    const receipt = res.rows[0];
    if (!receipt || receipt.status !== 'held') return 0;
    await this.wallet.creditWithin(client, {
      userId: receipt.user_id,
      currency: 'zer',
      amount: receipt.zer,
      reason: 'iap_purchase',
      idempotencyKey: `iap:${receipt.platform}:${receipt.transaction_id}`,
    });
    await client.query(`UPDATE iap_receipts SET status = 'granted' WHERE id = $1`, [receiptId]);
    return receipt.zer;
  }
}
