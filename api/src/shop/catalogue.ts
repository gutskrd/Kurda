/**
 * The admin's catalogue edits beyond the whole-row upsert: changing some fields, and deleting. A `shop_items` row is
 * referenced by owners' entitlements, gifts and refresh history (all cascading) and by what people wear (set to
 * null), so deleting an item someone has would take it, and what they paid for, from them. An item is therefore
 * deleted only when nothing references it; otherwise it is retired: off sale, out of the admin list, and kept and
 * wearable for its owners (`hasAccess`). Shipped items (api/content/cosmetics.json) and the gifts (shared GIFTS) are
 * always retired, since the seed would recreate a deleted row and a gift may wait in someone's gift bag.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { GIFTS, giftSku } from '@kurda/shared';
import { isBuiltInArtKey, isUploadedArtKey, type ArtKind } from '../cosmetics/access.js';
import { SENSITIVE_PRICE } from '../admin/config-service.js';
import type { AuditService } from '../admin/audit-service.js';
import { AppError } from '../plugins/errors.js';
import type { Currency } from '../wallet/service.js';
import { claimArt, releaseArt } from './art.js';
import { toShopItem, type ItemRow, type ShopItem, type ShopService } from './service.js';

/** The fields an edit may change; anything left out stays as it is. */
export interface ItemEdit {
  name?: string;
  description?: string | null;
  category?: string;
  currency?: Currency;
  price?: number;
  isUnique?: boolean;
  active?: boolean;
  inStock?: boolean;
  availableFrom?: Date | null;
  availableTo?: Date | null;
  assetKey?: string | null;
  premiumOnly?: boolean;
  displayOrder?: number;
}

/** Who points at an item, which is what decides whether deleting it deletes it. */
export interface ItemUsage {
  sku: string;
  /** people who own it */
  owners: number;
  /** people wearing it as their background, icon, frame or tag */
  equipped: number;
  /** gifts of it, opened or not */
  gifts: number;
  /** Records kept from when its art was replaced (the field keeps its old name for the admin console). */
  refunds: number;
  /** part of the art set the shop ships with */
  builtIn: boolean;
  /** bundles it is part of, which keep it (shop/bundles.ts) */
  bundles: number;
  /** what deleting it would do */
  outcome: 'delete' | 'retire';
}

export interface RemoveResult extends Omit<ItemUsage, 'outcome'> {
  outcome: 'deleted' | 'retired';
  /** People who wore it through Premium without owning it, and no longer do. */
  unequipped: number;
  /** Its uploaded art was released for the orphan sweep to delete a day later. */
  artReleased: boolean;
}

/** The SKUs of the backgrounds, icons, frames and word tags the shop ships with, the members' royal set among them. */
function loadBuiltInSkus(): ReadonlySet<string> {
  try {
    const p = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'content', 'cosmetics.json');
    const manifest = JSON.parse(readFileSync(p, 'utf8')) as Partial<Record<'icons' | 'backgrounds' | 'frames' | 'tags' | 'members', { sku: string }[]>>;
    const kinds = ['icons', 'backgrounds', 'frames', 'tags', 'members'] as const;
    const shipped = kinds.flatMap((kind) => manifest[kind] ?? []);
    return new Set([...shipped.map((i) => i.sku), ...GIFTS.map((g) => giftSku(g.id))]);
  } catch {
    return new Set(GIFTS.map((g) => giftSku(g.id)));
  }
}
const BUILT_IN = loadBuiltInSkus();

/** The art categories the art rules below apply to. */
const isArtCategory = (category: string): category is ArtKind => category === 'background' || category === 'icon';

/** The item fields an audit row records, in the API's names. */
function snapshot(item: ShopItem, keys: readonly (keyof ShopItem)[]): Record<string, unknown> {
  return Object.fromEntries(keys.map((k) => [k, item[k]]));
}

export class CatalogueEditor {
  constructor(
    private readonly pool: pg.Pool,
    private readonly shop: ShopService,
    private readonly audit: AuditService,
  ) {}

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
   * Changes only the fields sent; the upsert (`POST /shop/items`) writes the whole row and would clear the rest. A new
   * price (or currency) of SENSITIVE_PRICE or more goes through Approvals, as with the upsert.
   */
  async edit(adminId: string, requestId: string, sku: string, edit: ItemEdit): Promise<ShopItem & { retiredAt: Date | null }> {
    const out = await this.tx(async (client) => {
      const found = await client.query<ItemRow>(`SELECT * FROM shop_items WHERE sku = $1 FOR UPDATE`, [sku]);
      const row = found.rows[0];
      if (!row) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
      const before = toShopItem(row);
      const next: ShopItem = { ...before };
      for (const [k, v] of Object.entries(edit) as [keyof ItemEdit, unknown][]) {
        if (v !== undefined) (next as unknown as Record<string, unknown>)[k] = v;
      }

      if (next.availableFrom && next.availableTo && next.availableTo <= next.availableFrom) {
        throw new AppError('BAD_WINDOW', 400, 'the sale must end after it starts');
      }
      if (next.price >= SENSITIVE_PRICE && (next.price !== before.price || next.currency !== before.currency)) {
        throw new AppError(
          'PRICE_NEEDS_APPROVAL',
          409,
          `a price of ${SENSITIVE_PRICE.toLocaleString('en')} or more goes through Approvals, where a second admin signs off`,
        );
      }
      const artChanged = next.assetKey !== before.assetKey;
      if (artChanged || next.category !== before.category) {
        if (isArtCategory(next.category)) {
          if (!next.assetKey) throw new AppError('ART_REQUIRED', 400, `a ${next.category} needs its picture`);
          if (!isUploadedArtKey(next.assetKey) && !isBuiltInArtKey(next.category, next.assetKey)) {
            throw new AppError('BAD_ART_KEY', 400, `that is not ${next.category === 'icon' ? 'an icon' : 'a background'}'s picture`);
          }
        }
        // a gift is drawn by its sku, so it may have no picture of its own; one it is given must be square
        if (next.category === 'gift' && next.assetKey && !isUploadedArtKey(next.assetKey) && !isBuiltInArtKey('icon', next.assetKey)) {
          throw new AppError('BAD_ART_KEY', 400, 'that is not a square picture');
        }
        // new art is held for the item; art it keeps is held already
        const claimed = await claimArt(client, next.assetKey, next.category);
        if (!claimed.ok) throw new AppError(claimed.code, 409, claimed.message);
      }

      const saved = await client.query<ItemRow>(
        `UPDATE shop_items SET
           name = $2, description = $3, category = $4, currency = $5, price = $6, is_unique = $7,
           active = $8, in_stock = $9, available_from = $10, available_to = $11, asset_key = $12,
           premium_only = $13, display_order = $14,
           -- listed again is not retired any more (as the upsert does)
           retired_at = CASE WHEN $8 THEN NULL ELSE retired_at END
         WHERE sku = $1
         RETURNING *`,
        [
          sku,
          next.name,
          next.description,
          next.category,
          next.currency,
          next.price,
          next.isUnique,
          next.active,
          next.inStock,
          next.availableFrom,
          next.availableTo,
          next.assetKey,
          next.premiumOnly,
          next.displayOrder,
        ],
      );
      if (artChanged) await releaseArt(client, before.assetKey);

      const after = toShopItem(saved.rows[0]!);
      const changed = (Object.keys(edit) as (keyof ItemEdit)[]).filter(
        (k) => edit[k] !== undefined && JSON.stringify(before[k]) !== JSON.stringify(after[k]),
      );
      await this.audit.record(client, {
        adminId,
        action: 'shop.item.edit',
        targetType: 'shop_item',
        targetId: sku,
        before: snapshot(before, changed),
        after: snapshot(after, changed),
        requestId,
      });
      return { ...after, retiredAt: saved.rows[0]!.retired_at };
    });
    await this.shop.invalidate();
    return out;
  }

  /** Who points at an item: what deleting it would do, for the admin to read before choosing. */
  async usage(sku: string): Promise<ItemUsage> {
    const found = await this.pool.query(`SELECT 1 FROM shop_items WHERE sku = $1`, [sku]);
    if (!found.rowCount) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
    return this.count(this.pool, sku);
  }

  private async count(executor: Pick<pg.Pool, 'query'>, sku: string): Promise<ItemUsage> {
    const res = await executor.query<{ owners: number; equipped: number; gifts: number; refunds: number; bundles: number }>(
      `SELECT (SELECT count(*)::int FROM user_entitlements WHERE sku = $1) AS owners,
              (SELECT count(*)::int FROM users
                WHERE equipped_background_sku = $1 OR equipped_icon_sku = $1 OR equipped_frame_sku = $1
                   OR equipped_tag_sku = $1) AS equipped,
              (SELECT count(*)::int FROM gifts WHERE sku = $1) AS gifts,
              (SELECT count(*)::int FROM cosmetic_refreshes WHERE sku = $1)
                + (SELECT count(*)::int FROM cosmetic_replacements WHERE sku = $1) AS refunds,
              (SELECT count(*)::int FROM shop_bundle_parts WHERE sku = $1) AS bundles`,
      [sku],
    );
    const r = res.rows[0]!;
    const builtIn = BUILT_IN.has(sku);
    const kept = r.owners > 0 || r.equipped > 0 || r.gifts > 0 || r.refunds > 0 || r.bundles > 0 || builtIn;
    return { sku, ...r, builtIn, outcome: kept ? 'retire' : 'delete' };
  }

  /**
   * Deletes an item nobody has, or retires one someone does; retiring again answers the same. An item with a pending
   * Approval is left alone until it is settled, since approving would restore a deleted item or put a retired one on sale.
   */
  async remove(adminId: string, requestId: string, sku: string): Promise<RemoveResult> {
    const out = await this.tx(async (client) => {
      // Locked first, so a purchase or gift granting it now finishes before owners are counted, or waits and finds it gone.
      const found = await client.query<ItemRow>(`SELECT * FROM shop_items WHERE sku = $1 FOR UPDATE`, [sku]);
      const row = found.rows[0];
      if (!row) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
      const pending = await client.query(
        `SELECT 1 FROM admin_config_changes WHERE status = 'pending' AND target = 'shop_item' AND payload->>'sku' = $1 LIMIT 1`,
        [sku],
      );
      if (pending.rowCount) {
        throw new AppError('CHANGE_PENDING', 409, 'a change to this item is waiting in Approvals; approve or reject it first');
      }

      const usage = await this.count(client, sku);
      const before = toShopItem(row);
      if (usage.outcome === 'delete') {
        await client.query(`DELETE FROM shop_items WHERE sku = $1`, [sku]);
        const artReleased = await releaseArt(client, row.asset_key);
        await this.audit.record(client, {
          adminId,
          action: 'shop.item.delete',
          targetType: 'shop_item',
          targetId: sku,
          before,
          after: null,
          requestId,
        });
        return { ...usage, outcome: 'deleted' as const, unequipped: 0, artReleased };
      }

      const retired = await client.query<{ retired_at: Date }>(
        `UPDATE shop_items SET active = false, in_stock = false, retired_at = COALESCE(retired_at, now())
          WHERE sku = $1 RETURNING retired_at`,
        [sku],
      );
      // Premium lends only items on sale, so anyone borrowing this one takes it off now.
      const unequipped = await client.query(
        `UPDATE users u
            SET equipped_background_sku = NULLIF(u.equipped_background_sku, $1),
                equipped_icon_sku = NULLIF(u.equipped_icon_sku, $1),
                equipped_frame_sku = NULLIF(u.equipped_frame_sku, $1),
                equipped_tag_sku = NULLIF(u.equipped_tag_sku, $1)
          WHERE (u.equipped_background_sku = $1 OR u.equipped_icon_sku = $1 OR u.equipped_frame_sku = $1 OR u.equipped_tag_sku = $1)
            AND NOT EXISTS (SELECT 1 FROM user_entitlements e WHERE e.user_id = u.id AND e.sku = $1)`,
        [sku],
      );
      await this.audit.record(client, {
        adminId,
        action: 'shop.item.retire',
        targetType: 'shop_item',
        targetId: sku,
        before: { active: before.active, inStock: before.inStock, retiredAt: row.retired_at },
        after: {
          active: false,
          inStock: false,
          retiredAt: retired.rows[0]!.retired_at,
          owners: usage.owners,
          equipped: usage.equipped,
          gifts: usage.gifts,
          builtIn: usage.builtIn,
        },
        requestId,
      });
      return { ...usage, outcome: 'retired' as const, unequipped: unequipped.rowCount ?? 0, artReleased: false };
    });
    await this.shop.invalidate();
    return out;
  }
}
