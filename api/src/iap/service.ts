import type pg from 'pg';
import { plusGiftForProduct, plusPlanForProduct, type CheckoutRefusal, type PlusMembershipView, type PurchaseHistoryView, type RedeemAnswer, type ZerReceiptView } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import type { WalletService } from '../wallet/service.js';
import type { AppConfig } from '../config/env.js';
import type { FraudService } from '../fraud/service.js';
import type { PublicUrl } from '../cosmetics/access.js';
import { parentalAllows } from '../parental/supervision.js';
import { isKnownAdultAccount } from '../users/age.js';
import { redeemPlusGift, refundPlusGiftWithin } from '../plus/plus-gifts.js';
import { countPlusStart, type PlusFunnelFrom } from '../plus/funnel.js';
import { lockStoreTransaction, storeTransactionClosed } from './locks.js';
import { SubscriptionService } from './subscriptions.js';
import { bestEffort, type WarnLog } from '../observability/best-effort.js';
import { purchasesOff, type IapPlatform, type ReceiptVerifier, type StoreEvent, type VerifiedReceipt } from './verifier.js';

export interface RedeemResult {
  granted: boolean;
  /** True when this receipt was already processed (restore or retry). */
  duplicate: boolean;
  /** True when fraud rules held the purchase for review. */
  held: boolean;
  /** the Zêr the pack holds */
  zer: number;
  balance: number;
}

export interface ZerPackInput {
  platform: IapPlatform;
  productId: string;
  zer: number;
  active?: boolean;
}

interface ReceiptRow {
  id: string;
  user_id: string;
  product_id: string;
  zer: number;
  status: string;
}

/**
 * In-app purchase redemption, for the Zêr packs, Hevalo+ plans and Hevalo+ gifts the phone app sells through the stores.
 * Only a known adult whose parent has not switched buying off may start a purchase or redeem one. A receipt is validated
 * server to server, and what it bought is the store's word, never the app's; a pack's is stored (unique per store
 * transaction) with its Zêr granted in the same transaction, a plan's subscription is kept as the store last confirmed it
 * (subscriptions.ts), and a gift lands in the buyer's gift bag (plus/plus-gifts.ts). Duplicates are answered
 * idempotently, so restores and dropped responses reconcile; refunds claw back the Zêr still available, or a gift.
 */
export class IapService {
  readonly subscriptions: SubscriptionService;

  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly verifier: ReceiptVerifier,
    private readonly config: AppConfig,
    private readonly fraud: FraudService,
    publicUrl: PublicUrl = () => null,
    private readonly log?: WarnLog,
  ) {
    this.subscriptions = new SubscriptionService(pool, publicUrl, fraud);
  }

  /**
   * Why this account may not buy now, or null when it may: purchases off on this server, or for the store asked about
   * while that store's credentials are not set, so one store can open before the other; a parent's purchases switch
   * turned off (said first, since it is what the teen's parent chose); or an account not known to be an adult (under
   * 18, of unknown age, a guest or a child's profile).
   */
  async refusal(userId: string, platform?: IapPlatform): Promise<CheckoutRefusal | null> {
    if (purchasesOff(this.config) || (platform && this.verifier.sells?.(platform) === false)) return 'off';
    if (!(await parentalAllows(this.pool, userId, 'purchases'))) return 'parent';
    if (!(await isKnownAdultAccount(this.pool, userId))) return 'age';
    return null;
  }

  /** The token this account's store purchases carry (Apple's app account token, Play's obfuscated account id). */
  async accountToken(userId: string): Promise<string> {
    const r = await this.pool.query<{ token: string }>(
      `INSERT INTO iap_account_tokens (user_id) VALUES ($1)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING token`,
      [userId],
    );
    return r.rows[0]!.token;
  }

  /**
   * A purchase carrying another account's token was started from that account, which alone may redeem it. One known
   * only by its id must name the caller's own token, since anyone who learns an id could send it.
   */
  private async assertOwnPurchase(userId: string, verified: VerifiedReceipt): Promise<void> {
    const token = verified.accountToken;
    const r = token && /^[0-9a-f-]{36}$/i.test(token) ? await this.pool.query<{ user_id: string }>(`SELECT user_id FROM iap_account_tokens WHERE token = $1`, [token]) : null;
    const owner = r?.rows[0]?.user_id;
    if (owner && owner !== userId) throw new AppError('OTHER_ACCOUNT', 409, 'this purchase was made from another Hevalo account');
    if (verified.tokenOnly && owner !== userId) throw new AppError('INVALID_RECEIPT', 400, 'receipt failed validation');
  }

  /**
   * A test purchase on the live server is accepted only for the accounts named in IAP_SANDBOX_ACCOUNTS: a store's
   * reviewers buy with test money on the live app, and nobody else may.
   */
  private async assertEnvironment(userId: string, verified: VerifiedReceipt): Promise<void> {
    if (this.config.NODE_ENV !== 'production' || verified.environment === 'production') return;
    const allowed = (this.config.IAP_SANDBOX_ACCOUNTS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (allowed.length > 0) {
      const r = await this.pool.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [userId]);
      if (allowed.includes((r.rows[0]?.username ?? '').toLowerCase())) return;
    }
    throw new AppError('WRONG_ENVIRONMENT', 400, 'sandbox receipt rejected in production');
  }

  /** Admin: upsert a Zêr pack (store product → Zêr amount). */
  async createPack(input: ZerPackInput): Promise<void> {
    if (input.zer <= 0) throw new AppError('BAD_PACK', 400, 'a pack must hold some Zêr');
    await this.pool.query(
      `INSERT INTO zer_packs (platform, product_id, zer, active)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (platform, product_id)
       DO UPDATE SET zer = EXCLUDED.zer, active = EXCLUDED.active`,
      [input.platform, input.productId, input.zer, input.active ?? true],
    );
  }

  /**
   * Redeems a store purchase for the account: a pack's Zêr, or a plan's membership. Refused before the store is asked
   * for anyone who may not buy, so a purchase can only land on an account that could have started it.
   */
  async redeem(userId: string, platform: IapPlatform, token: string, productId: string, from: PlusFunnelFrom = 'page'): Promise<RedeemAnswer> {
    const refusal = await this.refusal(userId, platform);
    if (refusal === 'off') throw new AppError('IAP_UNAVAILABLE', 503, 'purchases are not available on this deployment yet');
    if (refusal) throw new AppError('PURCHASE_NOT_ALLOWED', 403, 'this account cannot buy in Hevalo', { reason: refusal });
    const verified = await this.verifier.verify(platform, token, productId);
    if (!verified.valid || !verified.transactionId || verified.revoked) {
      throw new AppError('INVALID_RECEIPT', 400, 'receipt failed validation');
    }
    // the store has not been paid yet: the app keeps the purchase and tries again once it has
    if (verified.pending) throw new AppError('PURCHASE_PENDING', 409, 'the store is still waiting for this payment');
    await this.assertEnvironment(userId, verified);
    await this.assertOwnPurchase(userId, verified);
    const gift = verified.subscription ? null : plusGiftForProduct(verified.productId);
    if (gift) return redeemPlusGift(this.pool, this.fraud, userId, platform, verified, gift);
    if (plusPlanForProduct(verified.productId) || verified.subscription) return this.redeemPlan(userId, platform, verified, from);
    return { kind: 'zer', ...(await this.redeemPack(userId, platform, verified)) };
  }

  /** A plan's subscription, kept for the account, and where its membership stands now; a new one counts in the members' funnel. */
  private async redeemPlan(userId: string, platform: IapPlatform, verified: VerifiedReceipt, from: PlusFunnelFrom): Promise<RedeemAnswer> {
    if (!verified.subscription) throw new AppError('INVALID_RECEIPT', 400, 'receipt failed validation');
    // the store's own family sharing stays off for plans (docs/app-store/children-and-selling.md), as Hevalo's family
    // plan covers a family; one shared anyway belongs to its buyer, never to whoever it reached
    if (verified.ownershipType === 'family_shared') throw new AppError('SHARED_PLAN', 409, 'a plan shared by the store belongs to the person who bought it');
    const kept = (await this.subscriptions.keep(platform, verified, userId))!;
    if (kept.started) await countPlusStart(this.pool, from, kept.trial).catch(bestEffort(this.log, 'could not count a plan start', { from }));
    return { kind: 'plus', plan: kept.plan, duplicate: kept.duplicate, membership: await this.subscriptions.membership(userId) };
  }

  /** A pack's Zêr, granted once per store transaction. */
  private async redeemPack(userId: string, platform: IapPlatform, verified: VerifiedReceipt): Promise<RedeemResult> {
    const pack = await this.pool.query<{ zer: number }>(
      `SELECT zer FROM zer_packs WHERE platform = $1 AND product_id = $2 AND active = true`,
      [platform, verified.productId],
    );
    const each = pack.rows[0]?.zer;
    if (!each) throw new AppError('UNKNOWN_PRODUCT', 400, 'no active pack for that product');
    // a store that sold several at once was paid for each
    const zer = each * Math.min(10, Math.max(1, Math.floor(verified.quantity ?? 1)));

    const familyShared = verified.ownershipType === 'family_shared';
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockStoreTransaction(client, platform, verified.transactionId);
      // refunded by the store before it was ever redeemed, or redeemed before its receipt's years ran out: it pays nothing
      if (await storeTransactionClosed(client, platform, verified.transactionId)) throw new AppError('INVALID_RECEIPT', 400, 'receipt failed validation');
      // one grant per store transaction, ever
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO iap_receipts (user_id, platform, transaction_id, product_id, environment, zer)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (platform, transaction_id) DO NOTHING
         RETURNING id`,
        [userId, platform, verified.transactionId, verified.productId, verified.environment, zer],
      );

      if ((inserted.rowCount ?? 0) === 0) {
        const existing = await client.query<{ user_id: string; status: string; zer: number }>(
          `SELECT user_id, status, zer FROM iap_receipts WHERE platform = $1 AND transaction_id = $2`,
          [platform, verified.transactionId],
        );
        const prior = existing.rows[0];
        const otherAccount = prior != null && prior.user_id !== userId;

        // a DIFFERENT account submitting this same transaction is receipt reuse
        if (otherAccount && !familyShared) {
          const { verdict, signals } = await this.fraud.assess(client, userId, {
            receiptReusedAcrossAccounts: true,
            familyShared,
          });
          await this.fraud.hold(client, {
            userId,
            receiptId: null,
            flags: verdict.flags,
            evidence: { ...signals, transactionId: verified.transactionId, reusedFrom: prior!.user_id },
          });
          await client.query('COMMIT');
          return { granted: false, duplicate: true, held: true, zer, balance: (await this.wallet.balances(userId, client)).zer };
        }
        await client.query('COMMIT');
        // A family member replaying a shared purchase is legitimate but granted nothing, since the original account owns
        // it; a same-account retry or restore reconciles to the receipt's real state.
        return {
          granted: otherAccount ? false : prior?.status === 'granted',
          duplicate: true,
          held: otherAccount ? false : prior?.status === 'held',
          zer: prior?.zer ?? zer,
          balance: (await this.wallet.balances(userId, client)).zer,
        };
      }

      // fresh transaction: run fraud rules (and honour an existing account hold)
      const receiptId = inserted.rows[0]!.id;
      const { verdict, signals } = await this.fraud.assess(client, userId, {
        receiptReusedAcrossAccounts: false,
        familyShared,
      });
      const alreadyHeld = await this.fraud.isHeld(client, userId);
      if (verdict.hold || alreadyHeld) {
        await client.query(`UPDATE iap_receipts SET status = 'held' WHERE id = $1`, [receiptId]);
        await this.fraud.hold(client, {
          userId,
          receiptId,
          flags: verdict.flags,
          evidence: { ...signals, transactionId: verified.transactionId, priorHold: alreadyHeld },
        });
        await client.query('COMMIT');
        return { granted: false, duplicate: false, held: true, zer, balance: (await this.wallet.balances(userId, client)).zer };
      }

      const credit = await this.wallet.creditWithin(client, {
        userId,
        currency: 'zer',
        amount: zer,
        reason: 'iap_purchase',
        idempotencyKey: `iap:${platform}:${verified.transactionId}`,
      });
      await client.query('COMMIT');
      return { granted: true, duplicate: false, held: false, zer, balance: credit.balance };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Refund clawback from the webhook: marks the receipt refunded and debits the Zêr still in the wallet, capped at the
   * balance (the shortfall is recorded in `clawed_back`, and the account is held for a fraud review); a Hevalo+ gift's
   * refund takes the gift back instead, and never Zêr. Idempotent per receipt. A refund of a purchase not redeemed yet
   * is kept, so it is refused when it comes.
   */
  async refund(platform: IapPlatform, transactionId: string, now: Date = new Date()): Promise<{ found: boolean; clawedBack: number }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockStoreTransaction(client, platform, transactionId);
      const res = await client.query<ReceiptRow>(
        `SELECT id, user_id, product_id, zer, status FROM iap_receipts
           WHERE platform = $1 AND transaction_id = $2 FOR UPDATE`,
        [platform, transactionId],
      );
      const receipt = res.rows[0];
      if (!receipt) {
        // not redeemed yet: kept, so the purchase is refused if it ever comes
        await client.query(`INSERT INTO iap_unredeemed_refunds (platform, transaction_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
          platform,
          transactionId,
        ]);
        await client.query('COMMIT');
        return { found: false, clawedBack: 0 };
      }
      if (receipt.status === 'refunded') {
        await client.query('COMMIT');
        return { found: true, clawedBack: 0 };
      }

      if (plusGiftForProduct(receipt.product_id)) {
        const was = await refundPlusGiftWithin(client, this.wallet, platform, transactionId, now);
        await client.query(`UPDATE iap_receipts SET status = 'refunded', refunded_at = $2, clawed_back = 0 WHERE id = $1`, [receipt.id, now]);
        // refunded after it was given: the membership time and the recipient's boxes are taken back, but what the time
        // opened meanwhile is not, so the buyer's account pauses for a review as a pack's does
        if (was?.state === 'given') {
          await this.fraud.hold(client, {
            userId: receipt.user_id,
            receiptId: receipt.id,
            flags: ['REFUNDED_AFTER_SPEND'],
            evidence: { platform, transactionId, plusGift: receipt.product_id, boxZerOwed: was.owed },
          });
        }
        await client.query('COMMIT');
        return { found: true, clawedBack: 0 };
      }

      // A held receipt never paid out, so it is marked refunded and nothing is taken back.
      if (receipt.status !== 'granted') {
        await client.query(`UPDATE iap_receipts SET status = 'refunded', refunded_at = now(), clawed_back = 0 WHERE id = $1`, [receipt.id]);
        await client.query('COMMIT');
        return { found: true, clawedBack: 0 };
      }

      // claw back what's still there (never drive the balance negative)
      await client.query(
        `INSERT INTO wallet_balances (user_id, currency) VALUES ($1, 'zer')
         ON CONFLICT (user_id, currency) DO NOTHING`,
        [receipt.user_id],
      );
      const bal = await client.query<{ balance: number }>(
        `SELECT balance FROM wallet_balances WHERE user_id = $1 AND currency = 'zer' FOR UPDATE`,
        [receipt.user_id],
      );
      const available = bal.rows[0]?.balance ?? 0;
      const clawback = Math.min(available, receipt.zer);
      if (clawback > 0) {
        await this.wallet.debitWithin(client, {
          userId: receipt.user_id,
          currency: 'zer',
          amount: clawback,
          reason: 'iap_refund',
          idempotencyKey: `iap-refund:${platform}:${transactionId}`,
        });
      }
      await client.query(
        `UPDATE iap_receipts SET status = 'refunded', refunded_at = now(), clawed_back = $2 WHERE id = $1`,
        [receipt.id, clawback],
      );
      // Zêr refunded after it was spent or given away: the account's gifts, rewards and purchases pause until someone looks
      if (clawback < receipt.zer) {
        await this.fraud.hold(client, {
          userId: receipt.user_id,
          receiptId: receipt.id,
          flags: ['REFUNDED_AFTER_SPEND'],
          evidence: { platform, transactionId, refunded: receipt.zer, clawedBack: clawback, shortfall: receipt.zer - clawback },
        });
      }
      await client.query('COMMIT');
      return { found: true, clawedBack: clawback };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Where the account's Hevalo+ stands (GET /me/plus). */
  membership(userId: string): Promise<PlusMembershipView> {
    return this.subscriptions.membership(userId);
  }

  /**
   * Carries out what store notifications asked, each already confirmed with its store, and returns how many it did. A
   * notice the server can never act on (a product that is no Hevalo+ plan) is passed over, since a store sends again
   * whatever is not answered 2xx; trouble that may pass, such as the database, still fails the call for a retry.
   */
  async apply(events: StoreEvent[]): Promise<number> {
    let applied = 0;
    for (const event of events) {
      try {
        if (event.kind === 'refund') await this.refund(event.platform, event.transactionId);
        else await this.subscriptions.keep(event.platform, event.receipt, null);
        applied++;
      } catch (err) {
        if (!(err instanceof AppError) || err.statusCode >= 500) throw err;
      }
    }
    return applied;
  }

  /**
   * Asks the stores again about subscriptions at their end, and every few days about the rest still giving access, so a
   * renewal, lapse or refund whose notice was lost still counts.
   * One that fails, whether the store does not answer or its answer cannot be kept, never holds up the rest and is tried
   * on a later sweep; the count of subscriptions moved is returned.
   */
  async refreshDue(now: Date = new Date()): Promise<number> {
    if (!this.verifier.refreshSubscription) return 0;
    let moved = 0;
    for (const { platform, key } of await this.subscriptions.due(now)) {
      const asked = this.verifier.refreshSubscription(platform, key);
      const receipt = await asked.catch(bestEffort(this.log, 'store did not answer about a subscription', { platform }));
      if (receipt === undefined) continue;
      const settled = receipt?.subscription ? this.subscriptions.keep(platform, receipt, null, now) : this.subscriptions.lapse(platform, key, now);
      const done = await settled.then(() => true).catch(bestEffort(this.log, 'could not keep what a store said of a subscription', { platform }));
      if (done) moved++;
    }
    return moved;
  }

  /** The caller's Zêr packs bought through the stores, newest first. */
  async receipts(userId: string): Promise<ZerReceiptView[]> {
    const rows = await this.pool.query<{
      transaction_id: string;
      product_id: string;
      platform: IapPlatform;
      zer: number;
      status: ZerReceiptView['status'];
      created_at: Date;
    }>(
      `SELECT transaction_id, product_id, platform, zer, status, created_at
         FROM iap_receipts WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId],
    );
    return rows.rows.map((r) => ({
      transactionId: r.transaction_id,
      productId: r.product_id,
      platform: r.platform,
      zer: r.zer,
      status: r.status,
      createdAt: r.created_at.toISOString(),
    }));
  }

  /** The caller's purchase history: their packs and their own subscriptions to Hevalo+ (GET /me/iap/receipts). */
  async history(userId: string): Promise<PurchaseHistoryView> {
    const [receipts, subscriptions] = await Promise.all([this.receipts(userId), this.subscriptions.history(userId)]);
    return { receipts, subscriptions };
  }
}
