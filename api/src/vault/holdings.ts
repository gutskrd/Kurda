/**
 * What a person's received gifts are worth to the vault, worked out from their gift rows alone so the vault's view and
 * a sale decide alike: which units can ever be sold and why not, when each can, what each brings, and which units a
 * sale takes (always the oldest that can go now).
 */
import {
  GIFT_CATEGORY,
  GIFT_STICKER_CATEGORY,
  PLUS_GIFT_CATEGORY,
  VAULT_KEEP,
  VAULT_MONTHLY_ZER,
  giftTierFor,
  isLimitedItem,
  plusGiftForSku,
  vaultSellableFrom,
  vaultSellableNow,
  vaultUnitZer,
  type VaultItem,
  type VaultKeep,
  type VaultLot,
} from '@kurda/shared';
import { cosmeticAssetUrl, type PublicUrl } from '../cosmetics/access.js';

/** One gift row the person still holds units of, as read for the vault. */
export interface HeldRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  asset_key: string | null;
  /** the item's price in the shop now, and whether it is sold for a season */
  shop_price: number;
  limited: boolean;
  /** what the giver paid for one unit */
  price: number;
  /** units not sold yet */
  left: number;
  paid_with: string;
  /** paid in the retired Gewher, before Zêr was the only money */
  gewher: boolean;
  /** the giver's account is held from moving value while it is reviewed (economy/standing.ts) */
  giver_held: boolean;
  created_at: Date;
}

/** The categories the vault buys back: the gifts, and the retired gift stickers. Items to wear stay with the person. */
const BOUGHT_BACK: ReadonlySet<string> = new Set([GIFT_CATEGORY, GIFT_STICKER_CATEGORY]);

type Standing = { keep: VaultKeep } | { keep: null; zerEach: number; sellableAt: Date; onHold: boolean };

/** Whether a row's units can ever be sold and, if so, for how much each, from when, and whether a check holds them. */
export function rowStanding(row: HeldRow, cap: number = VAULT_MONTHLY_ZER): Standing {
  if (row.category === PLUS_GIFT_CATEGORY) return { keep: 'plus' };
  if (!BOUGHT_BACK.has(row.category)) return { keep: 'wearable' };
  if (row.paid_with === 'bag') return { keep: 'from_bag' };
  if (row.paid_with === 'free_gift') return { keep: 'free_gift' };
  if (row.paid_with !== 'zer' || row.price <= 0 || row.gewher) return { keep: 'not_zer' };
  const zerEach = vaultUnitZer(row.price);
  if (zerEach < 1) return { keep: 'too_small' };
  // a sale past the month's allowance is refused whole, so a unit worth more than all of it never sells
  if (zerEach > cap) return { keep: 'over_allowance' };
  return { keep: null, zerEach, sellableAt: vaultSellableFrom(row.created_at), onHold: row.giver_held };
}

/** One kind's place in the vault, from its rows oldest first. */
export function vaultItem(rows: readonly HeldRow[], now: Date, publicUrl: PublicUrl, cap: number = VAULT_MONTHLY_ZER): VaultItem {
  const first = rows[0]!;
  const plus = plusGiftForSku(first.sku);
  const lots: VaultLot[] = [];
  const kept = new Set<VaultKeep>();
  let onHold = 0;
  let heldEach: number | null = null;
  for (const row of rows) {
    const standing = rowStanding(row, cap);
    if (standing.keep !== null) {
      kept.add(standing.keep);
      continue;
    }
    if (standing.onHold) {
      onHold += row.left;
      heldEach ??= standing.zerEach;
      continue;
    }
    const at = standing.sellableAt;
    const last = lots[lots.length - 1];
    const ready = at.getTime() <= now.getTime();
    // Units sellable now at the same Zêr each sell alike, so they read as one lot; units still in their hold keep their own time.
    if (last && last.zerEach === standing.zerEach && (ready ? Date.parse(last.sellableAt) <= now.getTime() : Date.parse(last.sellableAt) === at.getTime())) {
      last.units += row.left;
      if (Date.parse(last.sellableAt) < at.getTime()) last.sellableAt = at.toISOString();
    } else {
      lots.push({ units: row.left, zerEach: standing.zerEach, sellableAt: at.toISOString() });
    }
  }
  const waiting = lots.reduce((soonest, lot) => {
    const at = Date.parse(lot.sellableAt);
    return at > now.getTime() && (soonest === null || at < soonest) ? at : soonest;
  }, null as number | null);
  const next = lots.find((lot) => Date.parse(lot.sellableAt) <= now.getTime()) ?? lots[0];
  const sellable = lots.length > 0 || onHold > 0;
  return {
    sku: first.sku,
    name: first.name,
    category: first.category,
    assetUrl: cosmeticAssetUrl(first.category, first.asset_key, publicUrl, first.sku),
    // Hevalo+ has no Zêr price and is shown as the moment it is, as its card is
    tier: plus ? 'legendary' : giftTierFor({ price: first.shop_price, limited: first.limited || isLimitedItem(first.sku, null) }),
    ...(plus ? { plus: plus.id } : {}),
    price: plus ? null : first.shop_price,
    units: rows.reduce((n, row) => n + row.left, 0),
    sellableNow: vaultSellableNow(lots, now),
    nextSellableAt: waiting === null ? null : new Date(waiting).toISOString(),
    zerEach: next?.zerEach ?? heldEach,
    lots,
    onHold,
    sellable,
    keep: sellable ? null : (VAULT_KEEP.find((reason) => kept.has(reason)) ?? null),
    lastAt: new Date(rows.reduce((newest, row) => Math.max(newest, row.created_at.getTime()), 0)).toISOString(),
  };
}

/** Every kind the rows hold, each from its own rows in the order read (oldest first). */
export function vaultItems(rows: readonly HeldRow[], now: Date, publicUrl: PublicUrl, cap: number = VAULT_MONTHLY_ZER): VaultItem[] {
  const bySku = new Map<string, HeldRow[]>();
  for (const row of rows) {
    const kind = bySku.get(row.sku);
    if (kind) kind.push(row);
    else bySku.set(row.sku, [row]);
  }
  return [...bySku.values()].map((kind) => vaultItem(kind, now, publicUrl, cap));
}

/** The units one gift row gives to a sale, and what they bring. */
export interface SalePart {
  giftId: string;
  units: number;
  unitPrice: number;
  zer: number;
}

/**
 * Which units a sale of `units` takes from one kind's rows (oldest first): the oldest that can be sold now, never one
 * still in its hold or held on a check of its giver. Null when fewer than that can go now.
 */
export function planSale(rows: readonly HeldRow[], units: number, now: Date, cap: number = VAULT_MONTHLY_ZER): SalePart[] | null {
  const parts: SalePart[] = [];
  let left = units;
  for (const row of rows) {
    if (left === 0) break;
    const standing = rowStanding(row, cap);
    if (standing.keep !== null || standing.onHold || standing.sellableAt.getTime() > now.getTime()) continue;
    const take = Math.min(left, row.left);
    parts.push({ giftId: row.id, units: take, unitPrice: row.price, zer: take * standing.zerEach });
    left -= take;
  }
  return left === 0 ? parts : null;
}

