import type pg from 'pg';
import {
  FAMILY_MONTHLY_STORE_ID,
  PLUS_PLANS,
  plusPlanForProduct,
  SUBSCRIPTION_ACCESS_STATES,
  type PlusMembershipView,
  type PlusPlanId,
  type SubscriptionReceiptView,
  type SubscriptionState,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import type { FraudService } from '../fraud/service.js';
import { AppError } from '../plugins/errors.js';
import { premiumUntilSql, type PublicUrl } from '../cosmetics/access.js';
import { createFamilyIfNone, membershipOf } from '../family/common.js';
import { lockPersonFor } from '../limits/limits.js';
import type { Executor } from '../moderation/tx.js';
import { mayBeParent, parentalAccount } from '../parental/service.js';
import { settleAfterSubscription } from '../plus/gift-time.js';
import { takeBackBoxes } from '../plus/members-box.js';
import { plusGiftTime } from '../plus/plus-gifts.js';
import { WalletService } from '../wallet/service.js';
import { ACCESS_STATES_SQL, familyPlanUntilSql } from './plan-sql.js';
import type { IapPlatform, VerifiedReceipt } from './verifier.js';

/**
 * Hevalo+ from the stores: each subscription as its store last confirmed it, and the membership that follows. A plan
 * makes its buyer a member; a family plan also covers the family its buyer owns, and answers its children's asks for
 * Hevalo+. Every change works both out again from the rows, so a purchase, a renewal, a refund and a lapse are the same
 * step, and repeating one changes nothing.
 * Gifted Hevalo+ (plus/gift-time.ts) waits while a plan renews and runs once it stops, so it is laid out again with them.
 */

interface SubscriptionRow {
  user_id: string;
  platform: IapPlatform;
  product_id: string;
  plan: PlusPlanId;
  state: SubscriptionState;
  auto_renews: boolean;
  expires_at: Date | null;
  latest_transaction_id: string | null;
  trial?: boolean;
  created_at?: Date;
}

/**
 * Where a refunded subscription's last paid period began: one renewal back from its end, never before it was first kept.
 * A family plan is sold by the month or the year; every other plan renews as its listing says.
 */
function refundedSince(prior: SubscriptionRow, end: Date): Date {
  const months =
    prior.product_id === FAMILY_MONTHLY_STORE_ID
      ? 1
      : (PLUS_PLANS.find((p) => p.storeId === prior.product_id)?.months ?? PLUS_PLANS.find((p) => p.id === prior.plan)?.months ?? 12);
  const since = new Date(prior.expires_at ?? end);
  since.setUTCMonth(since.getUTCMonth() - months);
  return prior.created_at && prior.created_at > since ? prior.created_at : since;
}

export interface KeptSubscription {
  userId: string;
  plan: PlusPlanId;
  /** the store said nothing new: a retry, or a restore of what was already kept */
  duplicate: boolean;
  /** redeemed for the first time, with access, and not a store's change of plan from an earlier one */
  started: boolean;
  /** the store is giving it free for now */
  trial: boolean;
}

export class SubscriptionService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly publicUrl: PublicUrl = () => null,
    private readonly fraud?: FraudService,
  ) {}

  /**
   * Keeps a subscription as its store confirmed it. With `buyer`, the app redeemed it for that account: one already
   * tied to another account is refused, and a family plan's buyer who is in no family starts one. Without, a store
   * notice or the sweep moves a subscription already kept; one never redeemed is left for the app to redeem.
   */
  async keep(platform: IapPlatform, receipt: VerifiedReceipt, buyer: string | null, now: Date = new Date()): Promise<KeptSubscription | null> {
    const sub = receipt.subscription;
    const plan = sub ? (plusPlanForProduct(sub.productId) ?? plusPlanForProduct(receipt.productId)) : null;
    if (!sub || !plan) throw new AppError('UNKNOWN_PRODUCT', 400, 'no Hevalo+ plan for that product');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<SubscriptionRow>(
        `SELECT user_id, platform, product_id, plan, state, auto_renews, expires_at, latest_transaction_id, trial, created_at
           FROM plus_subscriptions WHERE platform = $1 AND subscription_key = $2 FOR UPDATE`,
        [platform, sub.key],
      );
      const prior = found.rows[0];
      if (prior && buyer && prior.user_id !== buyer) {
        throw new AppError('OTHER_ACCOUNT', 409, 'this subscription belongs to another Hevalo account');
      }
      const owner = prior?.user_id ?? buyer;
      if (!owner) {
        await client.query('COMMIT');
        return null;
      }
      // a family plan's buyer holds their family lock, as starting a family does
      if (plan === 'family') await lockPersonFor(client, 'family', owner);
      const duplicate =
        prior !== undefined &&
        prior.latest_transaction_id === receipt.transactionId &&
        prior.state === sub.state &&
        prior.auto_renews === sub.autoRenews &&
        prior.trial === (sub.trial === true) &&
        (prior.expires_at?.getTime() ?? null) === (sub.expiresAt?.getTime() ?? null);
      await client.query(
        `INSERT INTO plus_subscriptions (user_id, platform, subscription_key, product_id, plan, environment, state, auto_renews, expires_at, latest_transaction_id, trial, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
         ON CONFLICT (platform, subscription_key) DO UPDATE SET
           product_id = EXCLUDED.product_id, plan = EXCLUDED.plan, environment = EXCLUDED.environment, state = EXCLUDED.state,
           auto_renews = EXCLUDED.auto_renews, expires_at = EXCLUDED.expires_at, latest_transaction_id = EXCLUDED.latest_transaction_id,
           trial = EXCLUDED.trial, updated_at = EXCLUDED.updated_at`,
        [owner, platform, sub.key, sub.productId, plan, receipt.environment, sub.state, sub.autoRenews, sub.expiresAt, receipt.transactionId, sub.trial === true, now],
      );
      // a resubscription or plan change on Play takes over from the token before it, which ends then
      if (sub.replaces && sub.replaces !== sub.key) {
        await client.query(
          `UPDATE plus_subscriptions SET state = 'expired', expires_at = LEAST(expires_at, $4), updated_at = $4
            WHERE platform = $1 AND subscription_key = $2 AND user_id = $3 AND state <> 'revoked'`,
          [platform, sub.replaces, owner, now],
        );
      }
      if (plan === 'family' && buyer && SUBSCRIPTION_ACCESS_STATES.includes(sub.state)) await this.startFamily(client, owner, now);
      await this.settle(client, owner, now);
      // refunded: the members' boxes of the period paid back go back too, as a refunded pack's Zêr does
      if (prior && prior.state !== 'revoked' && sub.state === 'revoked') await this.takeBack(client, platform, sub.key, owner, plan, refundedSince(prior, sub.expiresAt ?? now), now);
      await client.query('COMMIT');
      const started = prior === undefined && buyer !== null && !sub.replaces && SUBSCRIPTION_ACCESS_STATES.includes(sub.state);
      return { userId: owner, plan, duplicate, started, trial: sub.trial === true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * A refunded plan's boxes come back from everyone it covered, the whole family for a family plan. Zêr already spent
   * pauses the buyer's account for a review, as a pack refunded after it was spent does.
   */
  private async takeBack(client: pg.PoolClient, platform: IapPlatform, key: string, owner: string, plan: PlusPlanId, since: Date, now: Date): Promise<void> {
    const members =
      plan === 'family'
        ? (await client.query<{ user_id: string }>(`SELECT fm.user_id FROM family_members fm JOIN families f ON f.id = fm.family_id WHERE f.owner_id = $1`, [owner])).rows.map(
            (r) => r.user_id,
          )
        : [];
    const wallet = new WalletService(this.pool);
    const owed: Record<string, number> = {};
    for (const person of new Set([owner, ...members])) {
      const back = await takeBackBoxes(client, wallet, person, since, now);
      if (back.owed > 0) owed[person] = back.owed;
    }
    if (this.fraud && Object.keys(owed).length > 0) {
      await this.fraud.hold(client, { userId: owner, receiptId: null, flags: ['REFUNDED_AFTER_SPEND'], evidence: { platform, subscription: key, plan, owed } });
    }
  }

  /** A family plan's buyer in no family starts one, so whoever they bring in is covered; an owner keeps theirs. */
  private async startFamily(db: Executor, owner: string, now: Date): Promise<void> {
    if (await membershipOf(db, owner)) return;
    const account = await parentalAccount(db, owner);
    if (account && mayBeParent(account, now)) await createFamilyIfNone(db, owner, now);
  }

  /**
   * The account's own access and its family's, worked out again from every subscription it holds, then the gifted time
   * of everyone those cover. A family plan in force answers yes to every Hevalo+ ask still waiting from the family's
   * children, since it is what gives it to them.
   */
  private async settle(db: Executor, userId: string, now: Date = new Date()): Promise<void> {
    await db.query(
      `UPDATE users SET plus_store_until = (
         SELECT max(s.expires_at) FROM plus_subscriptions s WHERE s.user_id = $1 AND s.state IN (${ACCESS_STATES_SQL})
       ) WHERE id = $1`,
      [userId],
    );
    await db.query(`UPDATE families SET plus_until = ${familyPlanUntilSql('$1::uuid')} WHERE owner_id = $1`, [userId]);
    // an ask went to the child's own parent, who may be another adult in the family, so the family is what decides
    await db.query(
      `UPDATE child_purchase_requests SET status = 'approved', decided_at = $2::timestamptz
        WHERE kind = 'plus' AND status = 'pending'
          AND child_id IN (SELECT fm.user_id FROM family_members fm JOIN families f ON f.id = fm.family_id
                            WHERE f.owner_id = $1 AND fm.role = 'child' AND f.plus_until > $2::timestamptz)`,
      [userId, now],
    );
    await settleAfterSubscription(db, userId, now);
  }

  /**
   * Where the account's membership stands, its own store subscription that matters most (one in use, else the latest),
   * and the gifted time it has still to come.
   */
  async membership(userId: string, now: Date = new Date()): Promise<PlusMembershipView> {
    const [account, subs, gifts] = await Promise.all([
      askOften<{ premium_until: Date | null; plus_store_until: Date | null; until: Date | null }>(
        this.pool,
        `SELECT u.premium_until, u.plus_store_until, ${premiumUntilSql('u')} AS until FROM users u WHERE u.id = $1`,
        [userId],
      ),
      askOften<SubscriptionRow>(
        this.pool,
        `SELECT user_id, platform, product_id, plan, state, auto_renews, expires_at, latest_transaction_id
           FROM plus_subscriptions WHERE user_id = $1
          ORDER BY state IN (${ACCESS_STATES_SQL}) DESC, expires_at DESC NULLS LAST LIMIT 1`,
        [userId],
      ),
      plusGiftTime(this.pool, userId, this.publicUrl, now),
    ]);
    const row = account.rows[0];
    const until = row?.until ?? null;
    const member = until !== null && until.getTime() > now.getTime();
    const same = (a: Date | null | undefined) => a != null && until != null && a.getTime() === until.getTime();
    // premium_until holds a grant and gifted time alike; it is the gift's when the gifted time laid on it ends there
    const gifted = gifts.runningUntil !== null && same(new Date(gifts.runningUntil));
    const via = !member ? null : same(row?.plus_store_until) ? 'store' : same(row?.premium_until) ? (gifted ? 'gift' : 'grant') : 'family';
    const sub = subs.rows[0];
    return {
      member,
      until: until ? until.toISOString() : null,
      via,
      subscription: sub
        ? {
            plan: sub.plan,
            productId: sub.product_id,
            platform: sub.platform,
            state: sub.state,
            autoRenews: sub.auto_renews,
            expiresAt: sub.expires_at ? sub.expires_at.toISOString() : null,
          }
        : null,
      gifts,
    };
  }

  /** The account's own subscriptions, newest first, for its purchase history. */
  async history(userId: string): Promise<SubscriptionReceiptView[]> {
    const r = await this.pool.query<SubscriptionRow & { created_at: Date }>(
      `SELECT user_id, platform, product_id, plan, state, auto_renews, expires_at, latest_transaction_id, created_at
         FROM plus_subscriptions WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId],
    );
    return r.rows.map((sub) => ({
      plan: sub.plan,
      productId: sub.product_id,
      platform: sub.platform,
      state: sub.state,
      autoRenews: sub.auto_renews,
      expiresAt: sub.expires_at ? sub.expires_at.toISOString() : null,
      startedAt: sub.created_at.toISOString(),
    }));
  }

  /**
   * Subscriptions for the sweep to ask the store about again, those at or past their end first: a renewal whose notice
   * never arrived still lands, and a lapse still ends. Every other one still giving access is asked about every few
   * days as well, so a refund or revocation whose notice was lost still ends what it paid for.
   */
  async due(now: Date = new Date(), limit = 100): Promise<Array<{ platform: IapPlatform; key: string }>> {
    const r = await this.pool.query<{ platform: IapPlatform; subscription_key: string }>(
      `SELECT platform, subscription_key FROM plus_subscriptions
        WHERE state IN ('active', 'grace', 'canceled', 'on_hold', 'pending')
          AND ((expires_at IS NULL OR expires_at < $1::timestamptz + interval '1 hour') AND updated_at < $1::timestamptz - interval '6 hours'
               OR updated_at < $1::timestamptz - interval '3 days')
        ORDER BY expires_at NULLS FIRST LIMIT $2`,
      [now, limit],
    );
    return r.rows.map((row) => ({ platform: row.platform, key: row.subscription_key }));
  }

  /** A subscription the store no longer knows has ended. */
  async lapse(platform: IapPlatform, key: string, now: Date = new Date()): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const r = await client.query<{ user_id: string }>(
        `UPDATE plus_subscriptions SET state = 'expired', expires_at = LEAST(expires_at, $3), updated_at = $3
          WHERE platform = $1 AND subscription_key = $2 RETURNING user_id`,
        [platform, key, now],
      );
      if (r.rows[0]) await this.settle(client, r.rows[0].user_id, now);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
