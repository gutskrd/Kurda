/**
 * The gift vault: a Hevalo+ member who is a known adult sells gifts they were given back to Hevalo, never to another
 * person and never for money. Only gifts their giver paid for in Zêr qualify, once held `VAULT_HOLD_DAYS`, at
 * `VAULT_SELL_RATE` of what the giver paid, and at most `VAULT_MONTHLY_ZER` a UTC month. Shared so the API and both
 * apps agree on the numbers, the shapes, the quote and the order a vault is shown in.
 */
import type { PlusGiftTerm } from './art/plus-gift.js';
import { giftWallOrder } from './gift-wall.js';
import type { GiftTier } from './gifts.js';
import { DAY_MS } from './time.js';

/** The share of what the giver paid that a sold unit brings, rounded down to whole Zêr. */
export const VAULT_SELL_RATE = 0.7;

/** Days a gift is held before it can be sold, so it is a gift first and a refund of what paid for it can show before it sells. */
export const VAULT_HOLD_DAYS = 7;

/** The most Zêr the vault pays one person in a UTC calendar month. */
export const VAULT_MONTHLY_ZER = 3000;

/** Sales one page of the history holds unless asked for fewer. */
export const VAULT_SALES_PAGE = 20;
export const VAULT_SALES_PAGE_MAX = 50;

/**
 * Why the vault does not open for someone. `not_allowed` is the one answer for a child's profile, someone under 18 and
 * someone whose age is not known, so it never says which; `paused` is an account held from moving value while it is
 * reviewed; `members_only` is anyone else without Hevalo+ now.
 */
export const VAULT_CLOSED = ['not_allowed', 'paused', 'members_only'] as const;
export type VaultClosed = (typeof VAULT_CLOSED)[number];

/**
 * Why a kind of gift can never be sold: Hevalo+ given as a gift (`plus`), an item to wear (`wearable`), given from the
 * giver's gift bag (`from_bag`) or with a free gift from their members' box (`free_gift`), not paid for in Zêr when it
 * was sent (`not_zer`), worth less than one Zêr at the rate (`too_small`), or worth more a unit than a month's
 * allowance (`over_allowance`).
 */
export const VAULT_KEEP = ['plus', 'wearable', 'from_bag', 'free_gift', 'not_zer', 'too_small', 'over_allowance'] as const;
export type VaultKeep = (typeof VAULT_KEEP)[number];

/** The API's refusal codes for the vault, so the apps can word each one. */
export const VAULT_REFUSALS = [
  'VAULT_NOT_ALLOWED',
  'VAULT_PAUSED',
  'VAULT_MEMBERS_ONLY',
  'VAULT_NOT_HELD',
  'VAULT_NOT_SELLABLE',
  'VAULT_NOT_READY',
  'VAULT_OVER_ALLOWANCE',
] as const;
export type VaultRefusal = (typeof VAULT_REFUSALS)[number];

/** The refusal a sale gets while the vault is closed for that reason. */
export const VAULT_CLOSED_CODE: Readonly<Record<VaultClosed, VaultRefusal>> = {
  not_allowed: 'VAULT_NOT_ALLOWED',
  paused: 'VAULT_PAUSED',
  members_only: 'VAULT_MEMBERS_ONLY',
};

/** This month's allowance, for the meter: the cap, what the vault has paid this month, what is left, and when it starts again. */
export interface VaultAllowance {
  cap: number;
  paid: number;
  left: number;
  /** ISO time of the next UTC month's first moment */
  resetsAt: string;
}

/** Units of one kind that sell alike: the same Zêr each, sellable from the same time. Oldest first. */
export interface VaultLot {
  units: number;
  zerEach: number;
  /** ISO time these units may first be sold */
  sellableAt: string;
}

/** One kind of gift the person was given and still holds. */
export interface VaultItem {
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  tier: GiftTier;
  /** a Hevalo+ gift, and for how long; absent for any other */
  plus?: PlusGiftTerm | null;
  /** its price in the shop now, which orders gifts of one tier */
  price: number | null;
  /** units held, sold ones not counted */
  units: number;
  /** units that can be sold right now */
  sellableNow: number;
  /** when the next units become sellable, if any are still in their hold */
  nextSellableAt: string | null;
  /** Zêr the next unit sold brings (the oldest that can go), null when none ever can */
  zerEach: number | null;
  /** the units that can be sold now or once held long enough, oldest first; what a quote is worked from */
  lots: VaultLot[];
  /** units that could be sold but wait, with no date, on a check of the account they came from */
  onHold: number;
  /** some unit of it can be sold, now or later */
  sellable: boolean;
  /** why none can ever be, when `sellable` is false */
  keep: VaultKeep | null;
  /** the newest time one came */
  lastAt: string;
}

/** GET /me/vault. A vault that does not open for `not_allowed` lists nothing and shows no allowance. */
export interface VaultView {
  open: boolean;
  closed: VaultClosed | null;
  rate: number;
  holdDays: number;
  allowance: VaultAllowance | null;
  /** rarest first (`vaultOrder`) */
  items: VaultItem[];
}

/** POST /me/vault/sell: the oldest sellable units of one kind. */
export interface VaultSellRequest {
  sku: string;
  units: number;
  /** one per tap on Sell, so a retry or a double tap pays once */
  idempotencyKey: string;
}

export interface VaultSellResult {
  saleId: string;
  sku: string;
  units: number;
  /** Zêr this sale paid */
  zer: number;
  /** the same request was answered before; nothing was paid this time */
  duplicate: boolean;
  balance: { zer: number };
  allowance: VaultAllowance;
}

/** One sale in the history. */
export interface VaultSale {
  id: string;
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  units: number;
  zer: number;
  rate: number;
  at: string;
}

/** GET /me/vault/sales: newest first; `next` is passed back as `?before=` for the page after, null at the end. */
export interface VaultSalesPage {
  sales: VaultSale[];
  next: string | null;
}

/**
 * Zêr one unit brings for what its giver paid, the rate's share rounded down. Worked in whole hundredths of a percent,
 * so 0.7 of 10 is 7 and never 6 from a float's 6.999….
 */
export function vaultUnitZer(price: number, rate: number = VAULT_SELL_RATE): number {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;
  const basis = Math.round(rate * 10_000);
  return Math.floor((Math.floor(price) * basis) / 10_000);
}

/** The UTC month a moment falls in, as its first day ('2026-12-01'), which a sale is counted toward. */
export function vaultMonth(at: Date): string {
  return `${at.toISOString().slice(0, 7)}-01`;
}

/** The first moment of the UTC month after `at`, when the allowance starts again. */
export function vaultResetsAt(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
}

/** When a gift received at `receivedAt` may first be sold. */
export function vaultSellableFrom(receivedAt: Date | string, holdDays: number = VAULT_HOLD_DAYS): Date {
  return new Date(new Date(receivedAt).getTime() + holdDays * DAY_MS);
}

/** The month's allowance after `paid` Zêr this month. */
export function vaultAllowance(paid: number, at: Date, cap: number = VAULT_MONTHLY_ZER): VaultAllowance {
  const spent = Math.max(0, paid);
  return { cap, paid: spent, left: Math.max(0, cap - spent), resetsAt: vaultResetsAt(at).toISOString() };
}

/** How full the month's allowance is, 0 to 1, for the meter. */
export function vaultAllowanceShare(allowance: Pick<VaultAllowance, 'cap' | 'paid'>): number {
  if (allowance.cap <= 0) return 1;
  return Math.min(1, Math.max(0, allowance.paid / allowance.cap));
}

/** Units of these lots that can be sold at `now`. */
export function vaultSellableNow(lots: readonly VaultLot[], now: Date): number {
  return lots.reduce((n, lot) => n + (Date.parse(lot.sellableAt) <= now.getTime() ? lot.units : 0), 0);
}

/**
 * Zêr a sale of `units` brings, taking the oldest units that can be sold at `now`; null when fewer than that can be
 * sold now.
 */
export function vaultQuote(lots: readonly VaultLot[], units: number, now: Date): number | null {
  if (!Number.isInteger(units) || units < 1) return null;
  let left = units;
  let zer = 0;
  for (const lot of lots) {
    if (left === 0) break;
    if (Date.parse(lot.sellableAt) > now.getTime()) continue;
    const take = Math.min(left, lot.units);
    zer += take * lot.zerEach;
    left -= take;
  }
  return left === 0 ? zer : null;
}

/** The most units of a kind one sale can take now: what is sellable, as far as this month's allowance stretches. */
export function vaultSellMax(lots: readonly VaultLot[], allowance: Pick<VaultAllowance, 'left'>, now: Date): number {
  let units = 0;
  let zer = 0;
  for (const lot of lots) {
    if (Date.parse(lot.sellableAt) > now.getTime()) continue;
    if (lot.zerEach <= 0) continue;
    const fits = Math.min(lot.units, Math.floor((allowance.left - zer) / lot.zerEach));
    units += fits;
    zer += fits * lot.zerEach;
    if (fits < lot.units) break;
  }
  return units;
}

/** The vault's order: the gift wall's (`giftWallOrder`), so the rarest and dearest come first on every screen. */
export function vaultOrder(items: readonly VaultItem[]): VaultItem[] {
  const bySku = new Map(items.map((item) => [item.sku, item]));
  const shelf = giftWallOrder(
    items.map((item) => ({
      sku: item.sku,
      name: item.name,
      category: item.category,
      assetUrl: item.assetUrl,
      count: item.units,
      lastAt: item.lastAt,
      tier: item.tier,
      plus: item.plus ?? null,
      price: item.price,
      people: [],
    })),
  );
  return shelf.map((wall) => bySku.get(wall.sku)!);
}

/** What an app holds of the signed-in account: enough to know whether to show the vault at all. */
export interface VaultAccount {
  kind?: 'person' | 'child' | null;
  guest?: boolean | null;
  knownAdult?: boolean | null;
  /** the end of Hevalo+ membership, as /me gives it */
  premiumUntil?: string | null;
}

/** How the apps show the way into the vault: open for a member, locked for an adult who could join. */
export type VaultEntry = 'open' | 'locked';

/**
 * Whether the apps show a way into the vault, and how: `open` for a Hevalo+ member known to be an adult, `locked` for a
 * known adult who could join (`canJoin`: Hevalo+ is offered to them where they are), and nothing for a child's profile, a
 * guest, anyone under 18 or of unknown age, or anyone else, so nobody who may not sell is ever told of selling. The
 * server has the last word (`VaultView.closed`), which also knows an account that is paused.
 */
export function vaultEntry(account: VaultAccount | null | undefined, canJoin: boolean, now: number = Date.now()): VaultEntry | null {
  if (!account || account.kind === 'child' || account.guest === true || account.knownAdult !== true) return null;
  const until = account.premiumUntil ? Date.parse(account.premiumUntil) : NaN;
  if (Number.isFinite(until) && until > now) return 'open';
  return canJoin ? 'locked' : null;
}
