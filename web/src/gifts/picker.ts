/** The gift sheet's parts that need no screen: what its refusals and the day's caps say, and its Hevalo+ row. */
import {
  PLUS_GIFTS,
  PLUS_GIFT_CATEGORY,
  PLUS_GIFTS_PER_DAY,
  giftDayLine,
  type BagEntry,
  type GiftCatalog,
  type GiftCatalogItem,
  type GiftConfirmDetails,
  type GiftDayLeft,
  type PlusGift,
  type PlusGiftHold,
  type PlusGiftId,
  type PlusGiftOffer,
  type SendGiftResult,
  dateTag,
} from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import type { ApiError } from '../lib/types';
import { plusGiftArtUrl } from './GiftArt';

/** The shelf as GET /gifts/catalog sends it; an older server leaves out the bag, the hold and the limits. */
export type Shelf = Omit<GiftCatalog, 'bag' | 'hold' | 'freeGifts' | 'limits' | 'dayLeft' | 'nudges'> &
  Partial<Pick<GiftCatalog, 'bag' | 'hold' | 'freeGifts' | 'limits' | 'dayLeft' | 'nudges'>>;

/**
 * What is chosen: a gift from the bag, one paid for in Zêr, or a bouquet of roses from a member's box (`free`); Hevalo+
 * (`plus`) is always given from the bag.
 */
export interface Choice {
  item: GiftCatalogItem;
  fromBag: boolean;
  plus?: PlusGiftId;
  free?: boolean;
}

/** Refusals of the shelf that are the gift rules rather than a failure: one calm line, nothing to retry. */
export const RULES: Partial<Record<string, MessageKey>> = {
  NOT_FRIENDS: 'gift.error.friendsOnly',
  GIFT_TO_SELF: 'gift.error.friendsOnly',
  BAD_RECIPIENTS: 'gift.error.friendsOnly',
  POST_NOT_FOUND: 'gift.error.postGone',
};

export const SKIP_REASON: Record<SendGiftResult['skipped'][number]['reason'], MessageKey> = {
  already_owned: 'gift.skipped.owned',
  daily_limit: 'gift.skipped.limit',
  not_allowed: 'gift.skipped.notYet',
};

/** Each Hevalo+ gift's length, as the reader's language says it. */
export const PLUS_LENGTH: Readonly<Record<PlusGiftId, MessageKey>> = { month: 'giftWall.plus.month', year: 'giftWall.plus.year' };

/**
 * Why a Hevalo+ gift cannot go to this send, said before anything is chosen, never blaming and never saying how old a
 * friend is: a friend it may not go to hears the same as any other reason it may not.
 */
export const PLUS_HOLD: Readonly<Record<PlusGiftHold, MessageKey>> = {
  one_person: 'gift.plus.hold.onePerson',
  not_allowed: 'gift.plus.hold.notAllowed',
  full: 'gift.plus.hold.full',
  day_limit: 'gift.plus.hold.dayLimit',
};

/** A Hevalo+ gift's refusals at Send, in plain words that say the gift is still in the bag; null for any other refusal. */
export function plusError(error: ApiError, t: Translate, name: string): string | null {
  const details = (error.details ?? {}) as { max?: number };
  switch (error.code) {
    case 'PLUS_GIFT_NOT_ALLOWED':
      return t('gift.plus.error.notAllowed', { name });
    case 'PLUS_GIFT_DAY_LIMIT':
      return t('gift.plus.error.dayLimit', { count: String(details.max ?? PLUS_GIFTS_PER_DAY) });
    case 'PLUS_GIFT_FULL':
      return t('gift.plus.error.full', { name });
    case 'PLUS_GIFT_FROM_BAG':
    case 'BAG_EMPTY':
      return t('gift.plus.error.bagEmpty');
    case 'BAD_RECIPIENTS':
      return t('gift.plus.hold.onePerson');
    default:
      return null;
  }
}

/** Refusals of the send itself, in plain words; anything else is said by SendError. */
export function pickerError(error: ApiError, t: Translate, fmt: (n: number) => string): string | null {
  const details = (error.details ?? {}) as { maxPrice?: number; left?: number; by?: string };
  switch (error.code) {
    case 'INSUFFICIENT_FUNDS':
      return t('gift.error.funds');
    case 'PRICE_CHANGED':
      return t('gift.error.price');
    case 'ITEM_UNAVAILABLE':
    case 'ITEM_NOT_FOUND':
    case 'NOT_GIFTABLE':
      return t('gift.error.unavailable');
    case 'NOT_FRIENDS':
      return t('gift.error.friendsOnly');
    case 'BAG_EMPTY':
      return t('gift.error.bagEmpty');
    case 'NO_FREE_GIFTS':
      return t('gift.error.noFree');
    case 'GIFT_OVER_LIMIT':
      return t('gift.error.overLimit', { zer: fmt(details.maxPrice ?? 0) });
    case 'GIFT_SPEND_LIMIT':
      return t(details.by === 'minor_month' ? 'gift.error.monthLimit' : 'gift.error.ownLimit', { zer: fmt(details.left ?? 0) });
    default:
      return null;
  }
}

/** The second confirmation's details, checked before they are trusted. */
export function confirmDetails(details: unknown): GiftConfirmDetails | null {
  const d = details as Partial<GiftConfirmDetails> | null;
  return d && typeof d.confirmToken === 'string' && typeof d.total === 'number' ? (d as GiftConfirmDetails) : null;
}

/** A Hevalo+ gift as the sheet shows and sends it: from its bag entry where there is one, from its own row where not. */
export function plusItem(gift: PlusGift, entry: BagEntry | undefined): GiftCatalogItem {
  return {
    sku: gift.sku,
    name: entry?.name ?? gift.name,
    category: PLUS_GIFT_CATEGORY,
    assetUrl: entry?.assetUrl ?? plusGiftArtUrl(gift.id),
    price: 0,
    tier: 'legendary',
    alreadyOwnedBy: [],
    freeGiftEligible: false,
  };
}

/**
 * The Hevalo+ gifts the sheet shows for this send, first in a row of their own: each length in the bag, and for a
 * known adult while Hevalo+ is on sale (`buyable`) the rest too, when one bought could go here. Never on a post, and
 * nothing at all for anyone else with none in the bag, who is never shown anything that suggests buying.
 */
export function plusShelf(offer: PlusGiftOffer | undefined, buyable: boolean, onPost: boolean): Array<{ gift: PlusGift; entry: BagEntry | undefined }> {
  if (!offer || onPost) return [];
  return PLUS_GIFTS.map((gift) => ({ gift, entry: offer.bag.find((b) => b.sku === gift.sku && b.count > 0) })).filter(
    ({ gift, entry }) => entry !== undefined || (buyable && offer.hold === null && offer.fits.includes(gift.id)),
  );
}

/** Whether a Hevalo+ gift of this length may go to this send now, as the offer last read says. */
export function plusFits(offer: PlusGiftOffer | undefined, id: PlusGiftId): boolean {
  return offer?.hold === null && offer.fits.includes(id);
}

/** When more gifts may go: the time alone today, with the weekday when it is another day. */
function whenMore(iso: string, locale: string): string {
  const at = new Date(iso);
  const today = at.toDateString() === new Date().toDateString();
  return at.toLocaleString(dateTag(locale), today ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'long', hour: '2-digit', minute: '2-digit' });
}

/** The day's caps in one line before anything is sent (shared `giftDayLine`), or null when nothing needs saying. */
export function dayLeftNote(
  days: readonly GiftDayLeft[],
  nameOf: (userId: string) => string,
  t: Translate,
  fmt: (n: number) => string,
  locale: string,
): string | null {
  const line = giftDayLine(days);
  if (!line) return null;
  if (line.kind === 'few') return t('gift.day.few', { name: nameOf(line.userId), count: fmt(line.left) });
  if (line.kind === 'someFull') return t('gift.day.someFull', { names: line.userIds.map(nameOf).filter(Boolean).join(', ') });
  if (!line.moreAt) return t('gift.day.noneNoTime', { name: nameOf(line.userId) });
  return t('gift.day.none', { name: nameOf(line.userId), time: whenMore(line.moreAt, locale) });
}
