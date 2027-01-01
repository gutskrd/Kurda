import type pg from 'pg';
import { gewherPriceOf, isGiftOnly, isPlusOnly } from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { WalletService, type Currency } from '../wallet/service.js';
import type { Cache } from '../cache/cache.js';
import { isBuiltInArtKey, isUploadedArtKey } from '../cosmetics/access.js';
import { claimArt, releaseArt } from './art.js';
import { notBlockedSql } from '../friends/blocked.js';
import { assertParentalAllowed } from '../parental/supervision.js';

export interface ShopItem {
  sku: string;
  name: string;
  description: string | null;
  category: string;
  currency: Currency;
  price: number;
  isUnique: boolean;
  active: boolean;
  inStock: boolean;
  availableFrom: Date | null;
  availableTo: Date | null;
  /** storage/static key the app resolves to a URL (cosmetics); null for non-media items */
  assetKey: string | null;
  /** accessible while premium is active (still permanently purchasable) */
  premiumOnly: boolean;
  /** catalog display ordering within a category */
  displayOrder: number;
}

export interface CreateItemInput {
  sku: string;
  name: string;
  description?: string;
  category?: string;
  currency: Currency;
  price: number;
  isUnique?: boolean;
  active?: boolean;
  inStock?: boolean;
  availableFrom?: Date | null;
  availableTo?: Date | null;
  assetKey?: string | null;
  premiumOnly?: boolean;
  displayOrder?: number;
}

export interface PurchaseResult {
  purchased: boolean;
  /** True when this exact purchase (idempotency key) was already processed. */
  duplicate: boolean;
  sku: string;
  balance: number;
}

/** A gift the caller received: what it was, and who sent it. */
export interface ReceivedGift {
  id: string;
  sku: string;
  name: string;
  category: string;
  assetKey: string | null;
  /** how many of it the one gift gave */
  quantity: number;
  /** null for "a Hevalo learner": a closed account, or one with a block either way */
  from: { id: string; username: string; displayName: string | null } | null;
  createdAt: Date;
  seenAt: Date | null;
}

/** A `shop_items` row as Postgres returns it. */
export interface ItemRow {
  sku: string;
  name: string;
  description: string | null;
  category: string;
  currency: Currency;
  price: number;
  is_unique: boolean;
  active: boolean;
  in_stock: boolean;
  available_from: Date | null;
  available_to: Date | null;
  asset_key: string | null;
  premium_only: boolean;
  display_order: number;
  /** An admin deleted it while people owned it: kept for them, gone from the shop (migration 1751000180000). */
  retired_at: Date | null;
}

/** A catalogue row as the admin sees it: when it was retired, and how many people own it. */
export interface AdminShopItem extends ShopItem {
  retiredAt: Date | null;
  owners: number;
}

/**
 * A cache-friendly item with its availability window as epoch milliseconds, so a Redis round trip keeps exact
 * comparisons and a limited-time item expires to the second.
 */
interface CachedItem {
  sku: string;
  name: string;
  description: string | null;
  category: string;
  currency: Currency;
  price: number;
  isUnique: boolean;
  inStock: boolean;
  availableFromMs: number | null;
  availableToMs: number | null;
  assetKey: string | null;
  premiumOnly: boolean;
  displayOrder: number;
}

const CATALOG_TTL_SECONDS = 300;
const CATALOG_KEY = 'catalog';

/** Whether the item can be bought now: active, in stock and inside its window. */
export function isPurchasable(item: ItemRow, now: Date): boolean {
  // the royal set is never sold or given, whatever the catalogue row says (shared plus.ts)
  if (isPlusOnly(item.sku)) return false;
  if (!item.active || !item.in_stock) return false;
  if (item.available_from && item.available_from > now) return false;
  if (item.available_to && item.available_to < now) return false;
  return true;
}

/**
 * Holds, until the transaction ends, the right to give `userId` a copy of `sku`; everything that hands out a unique
 * item takes it before checking ownership. Otherwise two friends gifting the same background at once would both find
 * it unowned and both pay for a single-copy item. A row lock cannot guard a row that does not exist yet; this is
 * transaction-scoped, so never left held. A multi-friend gift takes it for every item in one order, so two cannot
 * deadlock (gifts/service.ts).
 */
export async function lockEntitlement(client: pg.PoolClient, userId: string, sku: string): Promise<void> {
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`entitlement:${userId}:${sku}`]);
}

/** SQL: how many gifts the user `userExpr` (a literal uuid column or placeholder) has not opened, for the gift badge and the social rail. */
export function unseenGiftsSql(userExpr: string): string {
  return `(SELECT count(*) FROM gifts WHERE to_user_id = ${userExpr} AND seen_at IS NULL)`;
}

/**
 * Shop catalogue and purchases. The active catalogue is cached for 5 minutes and cleared on any admin edit; the
 * availability window is applied after the cache read, so limited-time items vanish exactly on time. `GET /shop` is
 * also filtered per user, hiding out-of-window, out-of-stock and already-owned unique items. Purchases are atomic:
 * validate, debit, grant, or nothing.
 */
export class ShopService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly cache?: Cache,
  ) {}

  /** Drop the cached catalogue, after any change an admin makes to it. */
  async invalidate(): Promise<void> {
    await this.cache?.del('shop', CATALOG_KEY);
  }

  /** Run `fn` in a transaction on one client. */
  private async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Hold the art an item is being saved with (shop/art.ts), or refuse the save. New art for a background, an icon or a
   * gift must be uploaded art or a file the site ships, as an edit requires (shop/catalogue.ts); a key kept from before
   * is left as it is.
   */
  private async claim(client: pg.PoolClient, assetKey: string | null, category: string, before: string | null = null): Promise<void> {
    if (assetKey && assetKey !== before && (category === 'background' || category === 'icon' || category === 'gift')) {
      if (!isUploadedArtKey(assetKey) && !isBuiltInArtKey(category === 'background' ? 'background' : 'icon', assetKey)) {
        throw new AppError('BAD_ART_KEY', 400, `that is not ${category === 'background' ? 'a background' : 'a square'} picture`);
      }
    }
    const claimed = await claimArt(client, assetKey, category);
    if (!claimed.ok) throw new AppError(claimed.code, 409, claimed.message);
  }

  /**
   * Admin: upserts a catalogue item and clears the cache. Uploaded art is claimed for the item and its previous art
   * released if unused (shop/art.ts); listing an item (`active`) un-retires it.
   */
  async createItem(input: CreateItemInput): Promise<ShopItem> {
    if (input.price < 0) throw new AppError('BAD_PRICE', 400, 'price must be ≥ 0');
    const category = input.category ?? 'misc';
    const row = await this.tx(async (client) => {
      const was = await client.query<{ asset_key: string | null }>(
        `SELECT asset_key FROM shop_items WHERE sku = $1 FOR UPDATE`,
        [input.sku],
      );
      await this.claim(client, input.assetKey ?? null, category, was.rows[0]?.asset_key ?? null);
      const saved = await client.query<ItemRow>(
        `INSERT INTO shop_items
           (sku, name, description, category, currency, price, is_unique, active, in_stock, available_from, available_to,
            asset_key, premium_only, display_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (sku) DO UPDATE SET
           name = EXCLUDED.name, description = EXCLUDED.description, category = EXCLUDED.category,
           currency = EXCLUDED.currency, price = EXCLUDED.price, is_unique = EXCLUDED.is_unique,
           active = EXCLUDED.active, in_stock = EXCLUDED.in_stock,
           available_from = EXCLUDED.available_from, available_to = EXCLUDED.available_to,
           asset_key = EXCLUDED.asset_key, premium_only = EXCLUDED.premium_only, display_order = EXCLUDED.display_order,
           retired_at = CASE WHEN EXCLUDED.active THEN NULL ELSE shop_items.retired_at END
         RETURNING *`,
        this.params(input, category),
      );
      const before = was.rows[0]?.asset_key ?? null;
      if (before !== (input.assetKey ?? null)) await releaseArt(client, before);
      return saved.rows[0]!;
    });
    await this.invalidate();
    return this.toItem(row);
  }

  /** Admin: adds a new item, never touching an existing one; null when the SKU is taken, so a reused SKU cannot replace an owned item. */
  async addItem(input: CreateItemInput): Promise<ShopItem | null> {
    if (input.price < 0) throw new AppError('BAD_PRICE', 400, 'price must be ≥ 0');
    const category = input.category ?? 'misc';
    const row = await this.tx(async (client) => {
      const saved = await client.query<ItemRow>(
        `INSERT INTO shop_items
           (sku, name, description, category, currency, price, is_unique, active, in_stock, available_from, available_to,
            asset_key, premium_only, display_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (sku) DO NOTHING
         RETURNING *`,
        this.params(input, category),
      );
      if (!saved.rows[0]) return null;
      await this.claim(client, input.assetKey ?? null, category);
      return saved.rows[0];
    });
    if (!row) return null;
    await this.invalidate();
    return this.toItem(row);
  }

  private params(input: CreateItemInput, category: string): unknown[] {
    return [
      input.sku,
      input.name,
      input.description ?? null,
      category,
      input.currency,
      input.price,
      input.isUnique ?? true,
      input.active ?? true,
      input.inStock ?? true,
      input.availableFrom ?? null,
      input.availableTo ?? null,
      input.assetKey ?? null,
      input.premiumOnly ?? false,
      input.displayOrder ?? 0,
    ];
  }

  /** Admin: flip an item in/out of stock (invalidates the cache). */
  async setStock(sku: string, inStock: boolean): Promise<void> {
    const res = await this.pool.query(`UPDATE shop_items SET in_stock = $2 WHERE sku = $1`, [sku, inStock]);
    if ((res.rowCount ?? 0) === 0) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
    await this.invalidate();
  }

  /**
   * Admin: every catalogue row, inactive and out of stock included, read uncached so edits show at once. Retired items
   * are left out unless asked for. Each row has its owner count, which decides whether deleting it deletes it.
   */
  async allItems(opts: { retired?: 'exclude' | 'include' } = {}): Promise<AdminShopItem[]> {
    const [rows, owners] = await Promise.all([
      this.pool.query<ItemRow>(
        `SELECT * FROM shop_items
          ${opts.retired === 'include' ? '' : 'WHERE retired_at IS NULL'}
          ORDER BY category, display_order, price`,
      ),
      this.pool.query<{ sku: string; n: number }>(`SELECT sku, count(*)::int AS n FROM user_entitlements GROUP BY sku`),
    ]);
    const owned = new Map(owners.rows.map((r) => [r.sku, r.n]));
    return rows.rows.map((r) => ({ ...this.toItem(r), retiredAt: r.retired_at, owners: owned.get(r.sku) ?? 0 }));
  }

  /** All active items (window applied by callers), cached 5 min. */
  private async activeItems(): Promise<CachedItem[]> {
    const load = async (): Promise<CachedItem[]> => {
      const rows = await this.pool.query<ItemRow>(
        `SELECT * FROM shop_items WHERE active = true ORDER BY category, display_order, price`,
      );
      return rows.rows.map((r) => ({
        sku: r.sku,
        name: r.name,
        description: r.description,
        category: r.category,
        currency: r.currency,
        price: r.price,
        isUnique: r.is_unique,
        inStock: r.in_stock,
        availableFromMs: r.available_from ? new Date(r.available_from).getTime() : null,
        availableToMs: r.available_to ? new Date(r.available_to).getTime() : null,
        assetKey: r.asset_key,
        premiumOnly: r.premium_only,
        displayOrder: r.display_order,
      }));
    };
    return this.cache
      ? this.cache.withCache('shop', CATALOG_KEY, CATALOG_TTL_SECONDS, load)
      : load();
  }

  /** Everything anyone can buy now (active, in stock, in its window), from the cached catalogue. */
  async liveItems(now: Date = new Date()): Promise<ShopItem[]> {
    const items = await this.activeItems();
    const t = now.getTime();
    return items
      .filter(
        (i) =>
          i.inStock &&
          (i.availableFromMs == null || i.availableFromMs <= t) &&
          (i.availableToMs == null || i.availableToMs >= t),
      )
      .map((i) => ({
        sku: i.sku,
        name: i.name,
        description: i.description,
        category: i.category,
        currency: i.currency,
        price: i.price,
        isUnique: i.isUnique,
        active: true,
        inStock: i.inStock,
        availableFrom: i.availableFromMs == null ? null : new Date(i.availableFromMs),
        availableTo: i.availableToMs == null ? null : new Date(i.availableToMs),
        assetKey: i.assetKey,
        premiumOnly: i.premiumOnly,
        displayOrder: i.displayOrder,
      }));
  }

  /**
   * The royal set, never on sale: what the customizer offers members to wear (shared plus.ts). An item switched off in
   * the admin console is left out, as it can no longer be worn.
   */
  async membersItems(): Promise<ShopItem[]> {
    const items = await this.activeItems();
    return items
      .filter((i) => isPlusOnly(i.sku))
      .map((i) => ({
        sku: i.sku,
        name: i.name,
        description: i.description,
        category: i.category,
        currency: i.currency,
        price: i.price,
        isUnique: i.isUnique,
        active: true,
        inStock: false,
        availableFrom: null,
        availableTo: null,
        assetKey: i.assetKey,
        premiumOnly: true,
        displayOrder: i.displayOrder,
      }));
  }

  /** The catalogue this user can see and buy: in window, in stock, without unique items they own or gifts, which are only given. */
  async catalog(userId: string, now: Date = new Date()): Promise<ShopItem[]> {
    const live = await this.liveItems(now);
    const ownedRes = await this.pool.query<{ sku: string }>(
      `SELECT sku FROM user_entitlements WHERE user_id = $1`,
      [userId],
    );
    const owned = new Set(ownedRes.rows.map((r) => r.sku));
    return live.filter((i) => !(i.isUnique && owned.has(i.sku)) && !isGiftOnly(i.category) && !isPlusOnly(i.sku));
  }

  /**
   * Atomic purchase: validate, debit, grant, or nothing. Throws ITEM_NOT_FOUND, ITEM_UNAVAILABLE, NOT_FOR_GEWHER,
   * ALREADY_OWNED or PARENTAL_BLOCKED (Zêr, with purchases switched off) before any debit, and InsufficientFundsError
   * when the wallet cannot cover it. `currency` 'gewher' pays in gems at the item's gem price (shared shop-prices.ts),
   * and the answer's balance is then the gems left. The same request key answers the first paid purchase again, and
   * IDEMPOTENCY_REUSED when it was spent on another item.
   */
  async purchase(
    userId: string,
    sku: string,
    idempotencyKey: string,
    now: Date = new Date(),
    expectedPrice?: number,
    currency: Currency = 'zer',
  ): Promise<PurchaseResult> {
    // Filed under the buyer: ledger keys are unique across everyone and the server pays under its own keys, so a raw
    // request key could claim one of those, or another member's, and make that payment be skipped.
    const ledgerKey = `purchase:${userId}:${idempotencyKey}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const itemRes = await client.query<ItemRow>(`SELECT * FROM shop_items WHERE sku = $1`, [sku]);
      const item = itemRes.rows[0];
      // Taken before the key is looked up, so a retry racing its original waits for it and then finds the key.
      if (item?.is_unique) await lockEntitlement(client, userId, sku);

      // A retry is answered before the item is asked again: what it bought is owned now, and its window or price may have moved.
      const prior = await client.query<{ ref_id: string | null; currency: Currency }>(
        `SELECT ref_id, currency FROM wallet_ledger WHERE idempotency_key = $1`,
        [ledgerKey],
      );
      if (prior.rows[0]) {
        if (prior.rows[0].ref_id !== sku) throw new AppError('IDEMPOTENCY_REUSED', 409, 'that request key was already used');
        const held = await client.query<{ balance: number }>(
          `SELECT balance FROM wallet_balances WHERE user_id = $1 AND currency = $2`,
          [userId, prior.rows[0].currency],
        );
        await client.query('COMMIT');
        return { purchased: true, duplicate: true, sku, balance: held.rows[0]?.balance ?? 0 };
      }

      if (!item) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
      if (!isPurchasable(item, now)) throw new AppError('ITEM_UNAVAILABLE', 409, 'item is not available');
      if (isGiftOnly(item.category)) throw new AppError('GIFT_ONLY', 409, 'a gift is given to someone, not bought for yourself');
      const pay: Currency = currency === 'gewher' ? 'gewher' : item.currency;
      const price = pay === 'gewher' ? gewherPriceOf(item) : item.price;
      if (price === null) throw new AppError('NOT_FOR_GEWHER', 409, 'this item is sold for Zêr only');
      // The price the client saw must still hold, so the UI can reconfirm rather than charge a changed price.
      if (expectedPrice != null && price !== expectedPrice) {
        throw new AppError('PRICE_CHANGED', 409, 'the price changed; please review and try again');
      }

      // Unique items: refuse a second copy before any money moves, under the lock a gift of the same item also takes.
      if (item.is_unique) {
        const owned = await client.query(
          `SELECT 1 FROM user_entitlements WHERE user_id = $1 AND sku = $2`,
          [userId, sku],
        );
        if ((owned.rowCount ?? 0) > 0) {
          throw new AppError('ALREADY_OWNED', 409, 'you already own this item');
        }
      }
      // A parent who switched purchases off stops a teen spending Zêr; gems are only ever earned, so they still pay.
      if (pay === 'zer' && price > 0) await assertParentalAllowed(client, userId, 'purchases');

      let balance = 0;
      if (price > 0) {
        const debit = await this.wallet.debitWithin(client, {
          userId,
          currency: pay,
          amount: price,
          reason: 'shop_purchase',
          refId: sku,
          idempotencyKey: ledgerKey,
        });
        balance = debit.balance;
        if (debit.duplicate) {
          // exact retry — the original transaction already granted the item
          await client.query('COMMIT');
          return { purchased: true, duplicate: true, sku, balance };
        }
      } else {
        // a free item moves no money, but the answer still says what they have
        balance = (await this.wallet.balances(userId, client))[pay];
      }

      await client.query(
        `INSERT INTO user_entitlements (user_id, sku, source)
         VALUES ($1, $2, 'purchase')
         ON CONFLICT (user_id, sku) DO UPDATE SET quantity = user_entitlements.quantity + 1`,
        [userId, sku],
      );

      await client.query('COMMIT');
      return { purchased: true, duplicate: false, sku, balance };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Gifts the caller has been given and still holds, newest first: units sold back in the gift vault are gone. */
  async giftsReceived(userId: string, limit = 50): Promise<ReceivedGift[]> {
    const rows = await this.pool.query<{
      id: string; sku: string; name: string; category: string; asset_key: string | null; quantity: number;
      from_id: string | null; from_username: string | null; from_display_name: string | null; created_at: Date; seen_at: Date | null;
    }>(
      `SELECT g.id, g.sku, i.name, i.category, i.asset_key, g.quantity - g.sold AS quantity,
              u.id AS from_id, u.username AS from_username, u.display_name AS from_display_name, g.created_at, g.seen_at
         FROM gifts g
         JOIN shop_items i ON i.sku = g.sku
         -- a deleted account's name is "deleted_…", which is no one's name, and a block hides who either is: such a
         -- gift is from "a Hevalo learner"
         LEFT JOIN users u ON u.id = g.from_user_id AND u.deleted_at IS NULL AND ${notBlockedSql('u.id', '$1::uuid')}
        WHERE g.to_user_id = $1 AND g.sold < g.quantity
        ORDER BY g.created_at DESC
        LIMIT $2`,
      [userId, limit],
    );
    return rows.rows.map((r) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      category: r.category,
      assetKey: r.asset_key,
      quantity: r.quantity,
      // the sender's row can be gone; the gift is still theirs
      from: r.from_id && r.from_username ? { id: r.from_id, username: r.from_username, displayName: r.from_display_name } : null,
      createdAt: r.created_at,
      seenAt: r.seen_at,
    }));
  }

  /** How many gifts the caller has not opened yet. */
  async unseenGiftCount(userId: string): Promise<number> {
    const res = await askOften<{ n: string }>(this.pool, `SELECT ${unseenGiftsSql('$1::uuid')}::text n`, [userId]);
    return Number(res.rows[0]?.n ?? 0);
  }

  /** Mark every unopened gift as seen; returns how many changed. */
  async markGiftsSeen(userId: string): Promise<number> {
    const res = await this.pool.query(
      `UPDATE gifts SET seen_at = now() WHERE to_user_id = $1 AND seen_at IS NULL`,
      [userId],
    );
    return res.rowCount ?? 0;
  }

  /** Items the user owns, with catalog detail (incl. cosmetic asset key). */
  async inventory(
    userId: string,
  ): Promise<Array<{ sku: string; name: string; category: string; quantity: number; acquiredAt: Date; assetKey: string | null; premiumOnly: boolean }>> {
    const rows = await askOften<{
      sku: string;
      name: string;
      category: string;
      quantity: number;
      acquired_at: Date;
      asset_key: string | null;
      premium_only: boolean;
    }>(
      this.pool,
      `SELECT e.sku, i.name, i.category, e.quantity, e.acquired_at, i.asset_key, i.premium_only
         FROM user_entitlements e JOIN shop_items i ON i.sku = e.sku
        WHERE e.user_id = $1 ORDER BY e.acquired_at DESC`,
      [userId],
    );
    return rows.rows.map((r) => ({
      sku: r.sku,
      name: r.name,
      category: r.category,
      quantity: r.quantity,
      acquiredAt: r.acquired_at,
      assetKey: r.asset_key,
      premiumOnly: r.premium_only,
    }));
  }

  private toItem(r: ItemRow): ShopItem {
    return toShopItem(r);
  }
}

/** A `shop_items` row in the shape the API answers with. */
export function toShopItem(r: ItemRow): ShopItem {
  return {
    sku: r.sku,
    name: r.name,
    description: r.description,
    category: r.category,
    currency: r.currency,
    price: r.price,
    isUnique: r.is_unique,
    active: r.active,
    inStock: r.in_stock,
    availableFrom: r.available_from,
    availableTo: r.available_to,
    assetKey: r.asset_key,
    premiumOnly: r.premium_only,
    displayOrder: r.display_order,
  };
}
