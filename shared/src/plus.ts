/**
 * What a Hevalo+ member is given, as numbers the server pays by and the apps can say; membership itself is the server's
 * (an end date on the account). The streak benefits live with the streak rules: a free restore a month
 * (`PLUS_FREE_REPAIRS_PER_MONTH`, streak-repair.ts) and room for a second freeze (the server's streak logic).
 */
import { numberFormat } from './locale-text.js';
import { ZER_BASE_RATE } from './zer.js';

/**
 * Whether the apps may show Hevalo+ to people who are not members: the plans and their checkout in the phone app, and
 * where members earn Zêr, to a known adult only. Turning it off hides every pitch again; members still see what is theirs.
 */
export const PLUS_ON_SALE = true;

/**
 * What an earning source pays: its amount to a member, nothing to anyone else. Only members earn Zêr; anyone else keeps
 * what they have, spends it and can buy more, so nobody's balance is taken away.
 */
export function memberPay(amount: number, plus: boolean): number {
  return plus ? amount : 0;
}

/** How the apps offer Hevalo+: a month, a year or six months at a time, or for a family by the year. */
export type PlusPlanId = 'monthly' | 'yearly' | 'halfyear' | 'family';

export interface PlusPlan {
  id: PlusPlanId;
  /** The phone stores' product id. */
  storeId: string;
  /** What each renewal costs, in euro cents: the price the stores list until they give the phone a local one. */
  priceCents: number;
  /** How many months each renewal covers. */
  months: 1 | 6 | 12;
  /** Free days before the first payment; the store alone says whether an account may still have them. */
  trialDays?: number;
  /** How many people one plan makes members: the buyer alone, or a family's owner and up to five more. */
  people: number;
}

/** The free week a first plan starts with, where the store offers the account one. */
export const PLUS_TRIAL_DAYS = 7;

/**
 * The plans in the order the page lists them: the month, the popular year, the six months, then the family plan on a
 * line of its own (docs/money/hevalo-plus.md). The family plan never costs less a month than one person's month.
 */
export const PLUS_PLANS: readonly PlusPlan[] = [
  { id: 'monthly', storeId: 'app.hevalo.plus.monthly', priceCents: 1249, months: 1, trialDays: PLUS_TRIAL_DAYS, people: 1 },
  { id: 'yearly', storeId: 'app.hevalo.plus.yearly', priceCents: 7799, months: 12, trialDays: PLUS_TRIAL_DAYS, people: 1 },
  { id: 'halfyear', storeId: 'app.hevalo.plus.halfyear', priceCents: 4699, months: 6, trialDays: PLUS_TRIAL_DAYS, people: 1 },
  { id: 'family', storeId: 'app.hevalo.family.yearly', priceCents: 17999, months: 12, people: 6 },
];

/**
 * The plans the page offers, the year first: the six months stay renewing for those who have them but are no longer
 * offered, so the choice is a year, a month, or the family.
 */
export const PLUS_PAGE_PLANS: readonly PlusPlanId[] = ['yearly', 'monthly', 'family'];

/** The plan the page chooses first for someone learning on their own. */
export const POPULAR_PLAN: PlusPlanId = 'yearly';

/**
 * How the page opens, from who the learner said the road is for: learning with or for others leads with the family
 * plan, chosen first; learning for oneself leads with taking Kurdish along, the year chosen.
 */
export type PlusPitch = 'together' | 'own';

export function plusPitch(roadFor: string | null | undefined): PlusPitch {
  return roadFor === 'family' || roadFor === 'partner' || roadFor === 'children' ? 'together' : 'own';
}

/** The plan chosen first for a pitch. */
export function plusFirstPlan(pitch: PlusPitch): PlusPlanId {
  return pitch === 'together' ? 'family' : POPULAR_PLAN;
}

/** The reasons to join a page can name, each told as what it changes for the learner. */
export type PlusPerk = 'games' | 'family' | 'host' | 'offline' | 'box' | 'royal' | 'earn' | 'streak';

/**
 * Where the page was opened from, each a moment the membership answers: a game whose round for the day is played, a full
 * quiz room's host, a unit kept for a trip, a relative joining, the shop, the looks picker, a letter's bird, a long
 * post, the vault, Settings, or the one note after a learner's first week-long streak. The page counts its views by these, and a plan bought there is
 * credited to the same one.
 */
export const PLUS_FROM = ['games', 'host', 'offline', 'family', 'shop', 'looks', 'letters', 'composer', 'vault', 'settings', 'week'] as const;
export type PlusFrom = (typeof PLUS_FROM)[number];

export function plusFrom(value: string | null | undefined): PlusFrom | null {
  return (PLUS_FROM as readonly string[]).includes(value ?? '') ? (value as PlusFrom) : null;
}

/** The reason told first when the page opens from a moment that has its own. */
const LEAD_PERK: Partial<Record<PlusFrom, PlusPerk>> = {
  games: 'games',
  host: 'host',
  offline: 'offline',
  family: 'family',
  looks: 'royal',
  shop: 'box',
  week: 'streak',
};

/**
 * The reasons in the order they are told: what learning with others gains first for those learning with family, what
 * taking Kurdish along gains first for those on their own, and the reason that opened the page before both.
 */
export function plusPerkOrder(pitch: PlusPitch, from: PlusFrom | null): PlusPerk[] {
  const order: PlusPerk[] =
    pitch === 'together'
      ? ['family', 'games', 'host', 'offline', 'box', 'royal', 'earn', 'streak']
      : ['offline', 'games', 'host', 'box', 'royal', 'earn', 'streak', 'family'];
  const lead = from ? LEAD_PERK[from] : undefined;
  return lead ? [lead, ...order.filter((k) => k !== lead)] : order;
}

/** Where a plan page was seen, for counting its views: the phone apps, which sell, and the website, which only shows. */
export const PLUS_VIEW_PLATFORMS = ['ios', 'android', 'web'] as const;
export type PlusViewPlatform = (typeof PLUS_VIEW_PLATFORMS)[number];

/** One row of the members' funnel: an entry point's plan-page views by platform, and the plans started from it. */
export interface PlusFunnelRow {
  /** the entry point, or 'page' for the page reached plainly */
  from: PlusFrom | 'page';
  views: Record<PlusViewPlatform, number>;
  /** new subscriptions redeemed after opening the page from here, free weeks included */
  starts: number;
  /** of those, the ones that began with a free week */
  trials: number;
}

/** Days before a free week ends that the member is reminded, by email and in the app's notices. */
export const PLUS_TRIAL_REMIND_DAYS = 2;

/** Days before a yearly or six-month plan renews, and before a monthly plan's yearly note falls due, that the member is reminded the same way. */
export const PLUS_RENEW_REMIND_DAYS = 10;

/** The day a free week starting `from` will be reminded about, so the page can promise it. */
export function plusTrialReminderDay(from: Date, trialDays: number = PLUS_TRIAL_DAYS): Date {
  return new Date(from.getTime() + (trialDays - PLUS_TRIAL_REMIND_DAYS) * 86_400_000);
}

/** A plan's price spread over its months, in cents rounded to the nearest cent. */
export function planMonthlyCents(plan: PlusPlan): number {
  return Math.round(plan.priceCents / plan.months);
}

/** What a longer plan's months would cost at the monthly price: the figure crossed out beside its own price. */
export function planAtMonthlyCents(plan: PlusPlan, monthly: PlusPlan): number {
  return monthly.priceCents * plan.months;
}

/** How much a longer plan saves against paying the monthly price for as many months, as a whole percent rounded down. */
export function planSavingPercent(plan: PlusPlan, monthly: PlusPlan): number {
  if (plan.months <= monthly.months) return 0;
  return Math.max(0, Math.floor((1 - plan.priceCents / planAtMonthlyCents(plan, monthly)) * 100));
}

/** A price in euros for a locale ("€29.99", "29,99 €"); a locale the runtime does not know is written as English is. */
export function formatEuros(cents: number, locale: string): string {
  const options = { style: 'currency', currency: 'EUR' } as const;
  try {
    return numberFormat(locale, options).format(cents / 100);
  } catch {
    return numberFormat('en', options).format(cents / 100);
  }
}

/** The members' box, once each month a member is a member: Zêr, bouquets of roses to give, and that month's members-only item. */
export const MEMBERS_BOX_ZER = 1000;
export const MEMBERS_BOX_FREE_GIFTS = 3;

/** What the box's Zêr would cost to buy, in euro cents at the base rate (100 Zêr to the euro), so the page can say it. */
export const MEMBERS_BOX_ZER_CENTS = Math.round((MEMBERS_BOX_ZER * ZER_BASE_RATE.amountMinor) / ZER_BASE_RATE.zer);

/** The gift a free gift from the box pays for: one bouquet of roses (Desteya gulan) for a friend. */
export const FREE_GIFT_SKU = 'gift-deste-gul';

/** Whether a free gift from the box can pay for this gift. */
export function isFreeGiftSku(sku: string): boolean {
  return sku === FREE_GIFT_SKU;
}

/**
 * Each calendar month's members-only icon or background, January first, chosen from the items only members wear and
 * matched to the season: snow in winter, Newroz's fire in March, wheat at harvest.
 */
export const MEMBERS_BOX_ITEMS: readonly string[] = [
  'bg-made-berfa-ciyayan',
  'icon-made-kevok',
  'bg-made-agire-newroze',
  'icon-made-lale',
  'bg-made-bihar',
  'icon-made-roj',
  'bg-made-ezmane-sterkan',
  'icon-made-genim',
  'bg-made-evara-zerin',
  'icon-made-hinar',
  'bg-made-daristana-seve',
  'icon-made-heyv',
];

/** The gold name tag only members wear, reading "Hevalo+". */
export const PLUS_TAG_SKU = 'tag-plus';

/**
 * The royal set: a crown, an emerald ring, royal velvet and the gold Hevalo+ tag. They are worn only while the wearer is a
 * member and are never sold, given, boxed or kept, so wherever they are seen they mean "a member now".
 */
export const PLUS_ONLY_SKUS: readonly string[] = ['icon-plus-tac', 'frame-plus-tac', 'bg-plus-qedife', PLUS_TAG_SKU];

export function isPlusOnly(sku: string | null | undefined): boolean {
  return sku != null && PLUS_ONLY_SKUS.includes(sku);
}

/** The box month a day falls in, 'YYYY-MM', from a 'YYYY-MM-DD' day or an instant (UTC). */
export function membersBoxMonth(day: string | Date): string {
  return (typeof day === 'string' ? day : day.toISOString()).slice(0, 7);
}

/** The members-only item in a month's box ('YYYY-MM'). */
export function membersBoxItem(month: string): string {
  const index = Number(month.slice(5, 7)) - 1;
  return MEMBERS_BOX_ITEMS[Math.min(11, Math.max(0, Number.isFinite(index) ? index : 0))]!;
}

/** A month's box as the apps show it (GET /me/members-box). */
export interface MembersBox {
  /** 'YYYY-MM' */
  month: string;
  zer: number;
  freeGifts: number;
  /** the month's item, or null when the member owned it already */
  item: { sku: string; name: string; category: string; assetUrl: string | null } | null;
  grantedAt: string;
  /** the member has seen it opened */
  seen: boolean;
}

/** GET /me/members-box: this month's box for a member (null for anyone else), and the free gifts left from every box. */
export interface MembersBoxView {
  box: MembersBox | null;
  freeGifts: number;
}

// ─────────────────────────────────────────────────────────────── Hevalo+ as a gift

/** The lengths of Hevalo+ one person can buy for another. */
export type PlusGiftId = 'month' | 'year';

/**
 * Hevalo+ bought as a gift in the phone app: a store purchase of its own (a consumable, one gift a purchase), never paid
 * with Zêr. It lands in the buyer's gift bag and is given from there like any gift in the bag. Offered while
 * `PLUS_ON_SALE` allows, through the same checkout as the plans (GET /iap/checkout).
 */
export interface PlusGift {
  id: PlusGiftId;
  /** the phone stores' product id */
  storeId: string;
  /** its row in the shop's catalogue, which the gift bag and the gift records name */
  sku: string;
  /** its Kurmancî name, as its catalogue row carries it */
  name: string;
  /** euro cents: the price of the plan of the same length */
  priceCents: number;
  months: number;
  /** the membership it gives, in days of 24 hours */
  days: number;
}

const planPrice = (id: PlusPlanId): number => PLUS_PLANS.find((plan) => plan.id === id)!.priceCents;

/** The two gifts, the month first. */
export const PLUS_GIFTS: readonly PlusGift[] = [
  { id: 'month', storeId: 'app.hevalo.gift.plus.month', sku: 'plus-gift-month', name: 'Hevalo+ · Mehek', priceCents: planPrice('monthly'), months: 1, days: 30 },
  { id: 'year', storeId: 'app.hevalo.gift.plus.year', sku: 'plus-gift-year', name: 'Hevalo+ · Salek', priceCents: planPrice('yearly'), months: 12, days: 365 },
];

/** The shop category of the two gifts, which nothing sells for Zêr. */
export const PLUS_GIFT_CATEGORY = 'plus_gift';

/** At most this many Hevalo+ gifts given by one person in a UTC day. */
export const PLUS_GIFTS_PER_DAY = 5;

/** At most this much gifted time waits for one person, banked and still to run together: 24 months, two years of days. */
export const PLUS_GIFT_MAX_DAYS = 2 * 365;

/** The Hevalo+ gift a catalogue sku is, or null. */
export function plusGiftForSku(sku: string): PlusGift | null {
  return PLUS_GIFTS.find((gift) => gift.sku === sku) ?? null;
}

/**
 * Where a Hevalo+ gift stands on its recipient's membership: kept for them while a plan of theirs renews (`banked`),
 * laid after what covers them now and waiting its turn (`waiting`), or running now (`running`).
 */
export type PlusGiftTimeState = 'banked' | 'waiting' | 'running';

/** What a Hevalo+ gift did on arrival, for the recipient's notice and the unwrap. */
export interface PlusGiftLanding {
  gift: PlusGiftId;
  days: number;
  state: PlusGiftTimeState;
  /** when it starts or started; null while banked */
  startsAt: string | null;
  endsAt: string | null;
}
