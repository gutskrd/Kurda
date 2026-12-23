import type pg from 'pg';
import {
  VAULT_CLOSED_CODE,
  VAULT_HOLD_DAYS,
  VAULT_MONTHLY_ZER,
  VAULT_SALES_PAGE,
  VAULT_SALES_PAGE_MAX,
  VAULT_SELL_RATE,
  vaultAllowance,
  vaultMonth,
  vaultOrder,
  type VaultClosed,
  type VaultSalesPage,
  type VaultSellResult,
  type VaultView,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { cosmeticAssetUrl, isPremiumActive, premiumUntilSql, type PublicUrl } from '../cosmetics/access.js';
import { economyBlockedSql, economyHeldSql } from '../economy/standing.js';
import { lockZerRow } from '../gifts/bag.js';
import { notKnownAdultSql } from '../users/age.js';
import type { WalletService } from '../wallet/service.js';
import { planSale, vaultItem, vaultItems, type HeldRow } from './holdings.js';

type Executor = Pick<pg.Pool, 'query'>;

/** The wallet ledger's reason for what the vault pays; a credit like any other, so the economy counts it as Zêr created. */
export const VAULT_LEDGER_REASON = 'vault_sale';

export interface SellInput {
  userId: string;
  sku: string;
  units: number;
  idempotencyKey: string;
}

/**
 * The person's gift rows that still hold units, oldest first, with what the vault needs to know of each: the item, what
 * the giver paid and how, whether it was paid in the retired Gewher, and whether the giver is held from moving value.
 * `$1` is the person; `extra` narrows it (to one kind for a sale).
 */
const heldRowsSql = (extra = ''): string => `
  SELECT g.id, g.sku, i.name, i.category, i.asset_key, i.price AS shop_price, i.available_to IS NOT NULL AS limited,
         g.price, g.quantity - g.sold AS left, g.paid_with, g.created_at,
         EXISTS (SELECT 1 FROM gewher_retirement r WHERE r.kind = 'gift' AND r.ref = g.id::text) AS gewher,
         COALESCE(${economyHeldSql('gv')}, false) AS giver_held
    FROM gifts g
    JOIN shop_items i ON i.sku = g.sku
    LEFT JOIN users gv ON gv.id = g.from_user_id
   WHERE g.to_user_id = $1 AND g.sold < g.quantity ${extra}
   ORDER BY g.created_at, g.id`;

/**
 * The gift vault: a Hevalo+ member who is a known adult sells gifts they were given back to Hevalo, for Zêr only, never
 * to another person. A gift qualifies only when its giver paid for it in Zêr (never from a gift bag, a members' box or
 * as Hevalo+), once held `VAULT_HOLD_DAYS` and while its giver is not held from moving value; each unit brings
 * `VAULT_SELL_RATE` of what was paid, rounded down, and the vault pays at most `VAULT_MONTHLY_ZER` a UTC month, refusing
 * whole a sale that would pass it.
 *
 * A sale is one transaction under the seller's Zêr row lock, the first lock of every path that moves their Zêr: the
 * gift rows it takes from are locked, their units marked sold, the sale recorded append-only and the Zêr credited
 * through the wallet. Its request key makes it once, so a retry or a second tap answers the first sale and pays nothing.
 * A sold unit leaves the person's collection and gift wall; the gift row stays as the record that it was given.
 */
export class VaultService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly publicUrl: PublicUrl = () => null,
  ) {}

  /** Whether the vault opens for this person, this month's allowance, and what they hold, rarest first. */
  async view(userId: string, now: Date = new Date()): Promise<VaultView> {
    const closed = await closedFor(this.pool, userId, now);
    const base = { open: closed === null, closed, rate: VAULT_SELL_RATE, holdDays: VAULT_HOLD_DAYS };
    // Someone the vault is never for is shown nothing it would pay, as nobody under 18 is shown a price.
    if (closed === 'not_allowed') return { ...base, allowance: null, items: [] };
    const [rows, paid] = await Promise.all([this.pool.query<HeldRow>(heldRowsSql(), [userId]), monthPaid(this.pool, userId, now)]);
    return { ...base, allowance: vaultAllowance(paid, now), items: vaultOrder(vaultItems(rows.rows, now, this.publicUrl)) };
  }

  /** Sells the oldest sellable units of one kind (see the class). */
  async sell(input: SellInput, now: Date = new Date()): Promise<VaultSellResult> {
    const { userId, sku, units, idempotencyKey } = input;
    if (!Number.isInteger(units) || units < 1 || units > VAULT_MONTHLY_ZER) {
      throw new AppError('BAD_UNITS', 400, `a sale is 1–${VAULT_MONTHLY_ZER} units`);
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Every sale and every other move of their Zêr waits here, so a retry finds the first attempt's sale and two sales
      // cannot both fit under the month's allowance.
      await lockZerRow(client, userId);

      const prior = await client.query<{ id: string; sku: string; units: number; zer: number }>(
        `SELECT id, sku, units, zer FROM vault_sales WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, idempotencyKey],
      );
      const was = prior.rows[0];
      if (was) {
        if (was.sku !== sku || was.units !== units) throw new AppError('IDEMPOTENCY_REUSED', 409, 'that request key was already used');
        const paid = await monthPaid(client, userId, now);
        await client.query('COMMIT');
        return { saleId: was.id, sku, units, zer: was.zer, duplicate: true, balance: { zer: (await this.wallet.balances(userId, client)).zer }, allowance: vaultAllowance(paid, now) };
      }

      const closed = await closedFor(client, userId, now);
      if (closed) throw closedError(closed);

      // Only this person's own gifts are ever read, so nobody can sell what was given to someone else.
      const rows = (await client.query<HeldRow>(`${heldRowsSql('AND g.sku = $2')} FOR UPDATE OF g`, [userId, sku])).rows;
      if (rows.length === 0) throw new AppError('VAULT_NOT_HELD', 404, 'you hold none of that gift');
      const item = vaultItem(rows, now, this.publicUrl);
      if (!item.sellable) throw new AppError('VAULT_NOT_SELLABLE', 409, 'that gift cannot be sold', { keep: item.keep });
      const parts = planSale(rows, units, now);
      if (!parts) {
        throw new AppError('VAULT_NOT_READY', 409, 'not that many of that gift can be sold yet', {
          sellableNow: item.sellableNow,
          nextSellableAt: item.nextSellableAt,
          onHold: item.onHold,
        });
      }
      const zer = parts.reduce((sum, part) => sum + part.zer, 0);
      const paid = await monthPaid(client, userId, now);
      const allowance = vaultAllowance(paid, now);
      if (zer > allowance.left) {
        throw new AppError('VAULT_OVER_ALLOWANCE', 409, 'that sale would pass this month’s allowance', { ...allowance, zer });
      }

      const sale = await client.query<{ id: string }>(
        `INSERT INTO vault_sales (user_id, sku, units, zer, rate, month, idempotency_key) VALUES ($1, $2, $3, $4, $5, $6::date, $7) RETURNING id`,
        [userId, sku, units, zer, VAULT_SELL_RATE, vaultMonth(now), idempotencyKey],
      );
      const saleId = sale.rows[0]!.id;
      for (const part of parts) {
        // the rows are locked, so this can fail only if the read above disagreed with them
        const marked = await client.query(`UPDATE gifts SET sold = sold + $2 WHERE id = $1 AND sold + $2 <= quantity`, [part.giftId, part.units]);
        if ((marked.rowCount ?? 0) !== 1) throw new Error(`gift ${part.giftId} has fewer units left than a locked read said`);
        await client.query(`INSERT INTO vault_sale_items (sale_id, gift_id, units, unit_price, zer) VALUES ($1, $2, $3, $4, $5)`, [
          saleId,
          part.giftId,
          part.units,
          part.unitPrice,
          part.zer,
        ]);
      }
      // The inventory counts a gift's units as the gifts do, so what was sold leaves it too.
      const owned = [userId, sku, units];
      const fewer = await client.query(`UPDATE user_entitlements SET quantity = quantity - $3 WHERE user_id = $1 AND sku = $2 AND quantity > $3`, owned);
      if ((fewer.rowCount ?? 0) === 0) await client.query(`DELETE FROM user_entitlements WHERE user_id = $1 AND sku = $2 AND quantity <= $3`, owned);

      const credit = await this.wallet.creditWithin(client, {
        userId,
        currency: 'zer',
        amount: zer,
        reason: VAULT_LEDGER_REASON,
        refId: saleId,
        idempotencyKey: `vault:${userId}:${idempotencyKey}`,
      });
      if (credit.duplicate) throw new AppError('IDEMPOTENCY_REUSED', 409, 'that request key was already used');
      await client.query('COMMIT');
      return { saleId, sku, units, zer, duplicate: false, balance: { zer: credit.balance }, allowance: vaultAllowance(paid + zer, now) };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** The person's sales, newest first, a page at a time: `before` is the last sale of the page already shown. */
  async sales(userId: string, opts: { before?: string; limit?: number } = {}): Promise<VaultSalesPage> {
    const limit = Math.min(Math.max(opts.limit ?? VAULT_SALES_PAGE, 1), VAULT_SALES_PAGE_MAX);
    const rows = await this.pool.query<{
      id: string;
      sku: string;
      name: string;
      category: string;
      asset_key: string | null;
      units: number;
      zer: number;
      rate: string;
      created_at: Date;
    }>(
      `SELECT s.id, s.sku, i.name, i.category, i.asset_key, s.units, s.zer, s.rate, s.created_at
         FROM vault_sales s JOIN shop_items i ON i.sku = s.sku
        WHERE s.user_id = $1
          AND ($2::uuid IS NULL OR (s.created_at, s.id) < (SELECT b.created_at, b.id FROM vault_sales b WHERE b.id = $2 AND b.user_id = $1))
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT $3`,
      [userId, opts.before ?? null, limit + 1],
    );
    const page = rows.rows.slice(0, limit);
    return {
      sales: page.map((r) => ({
        id: r.id,
        sku: r.sku,
        name: r.name,
        category: r.category,
        assetUrl: cosmeticAssetUrl(r.category, r.asset_key, this.publicUrl, r.sku),
        units: r.units,
        zer: r.zer,
        rate: Number(r.rate),
        at: r.created_at.toISOString(),
      })),
      next: rows.rows.length > limit ? page[page.length - 1]!.id : null,
    };
  }
}

/**
 * Why the vault does not open for this person now, or null when it does. A child's profile, a guest, anyone under 18 and
 * anyone whose age is not known get the one `not_allowed`, asked first so none of them is ever pointed at buying
 * Hevalo+; an account held or blocked from the economy is `paused`; anyone else without Hevalo+ now `members_only`.
 */
export async function closedFor(db: Executor, userId: string, now: Date): Promise<VaultClosed | null> {
  const res = await db.query<{ not_allowed: boolean; blocked: boolean; premium_until: Date | null }>(
    `SELECT u.kind = 'child' OR u.guest OR ${notKnownAdultSql('u')} AS not_allowed,
            ${economyBlockedSql('u')} AS blocked,
            ${premiumUntilSql('u')} AS premium_until
       FROM users u WHERE u.id = $1`,
    [userId],
  );
  const who = res.rows[0];
  if (!who || who.not_allowed) return 'not_allowed';
  if (who.blocked) return 'paused';
  if (!isPremiumActive(who.premium_until, now)) return 'members_only';
  return null;
}

function closedError(closed: VaultClosed): AppError {
  const code = VAULT_CLOSED_CODE[closed];
  if (closed === 'not_allowed') return new AppError(code, 403, 'the vault is not available on this account');
  if (closed === 'paused') return new AppError(code, 403, 'the vault is paused on this account while it is reviewed');
  return new AppError(code, 403, 'the vault is for Hevalo+ members');
}

/** Zêr the vault has paid this person in the UTC month of `now`. */
async function monthPaid(db: Executor, userId: string, now: Date): Promise<number> {
  const res = await db.query<{ paid: number }>(`SELECT COALESCE(sum(zer), 0)::int AS paid FROM vault_sales WHERE user_id = $1 AND month = $2::date`, [
    userId,
    vaultMonth(now),
  ]);
  return res.rows[0]?.paid ?? 0;
}
