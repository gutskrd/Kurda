import { PLUS_GIFT_CATEGORY, type GiftCatalogItem, type GiftConfirmDetails, type PlusGift, type PlusGiftOffer } from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import type { SentGift } from './api';
import { PLUS_GIFT_NAMES, plusRefusalText } from './plusGift';

/** The gift picker's plain rules and words, apart from the sheet so they can be read and tested alone. */

/** A friend a gift can go to. */
export interface GiftFriend {
  userId: string;
  name: string;
  avatarUrl?: string | null;
}

/** What is chosen: a gift from the bag, or one paid for in Zêr; Hevalo+ for a friend, in the bag or still to buy. */
export interface Choice {
  item: GiftCatalogItem;
  fromBag: boolean;
  plus?: PlusGift;
}

/** How many of a Hevalo+ gift the bag holds, by the server's offer. */
export function plusHeld(offer: PlusGiftOffer | null | undefined, gift: PlusGift): number {
  return offer?.bag.find((b) => b.sku === gift.sku)?.count ?? 0;
}

/** A Hevalo+ gift as the sheet's other gifts are held: its name and picture from the bag where it is there. */
export function plusItemOf(gift: PlusGift, offer: PlusGiftOffer | null | undefined): GiftCatalogItem {
  const held = offer?.bag.find((b) => b.sku === gift.sku);
  return {
    sku: gift.sku,
    name: held?.name ?? PLUS_GIFT_NAMES[gift.id],
    category: PLUS_GIFT_CATEGORY,
    assetUrl: held?.assetUrl ?? null,
    price: 0,
    tier: 'legendary',
    alreadyOwnedBy: [],
    freeGiftEligible: false,
  };
}

/** The second confirmation's details, checked before they are trusted. */
export function confirmDetails(details: unknown): GiftConfirmDetails | null {
  const d = details as Partial<GiftConfirmDetails> | null;
  return d && typeof d.confirmToken === 'string' && typeof d.total === 'number' ? (d as GiftConfirmDetails) : null;
}

const SKIP_KEY: Record<SentGift['skipped'][number]['reason'], TranslationKey> = {
  already_owned: 'gift.skipped.alreadyOwned',
  not_allowed: 'gift.skipped.notAllowed',
  daily_limit: 'gift.skipped.dailyLimit',
};

/** Why each friend was left out, one line each, by name. */
export function skippedText(skipped: SentGift['skipped'], recipients: GiftFriend[], t: Translate): string {
  return skipped
    .map((s) => t(SKIP_KEY[s.reason], { name: recipients.find((r) => r.userId === s.userId)?.name ?? '' }))
    .join('\n');
}

/** Refusals that are the gift rules rather than a failure: asking again would only be refused again. */
export const GIFT_RULES = new Set(['NOT_FRIENDS', 'GIFT_TO_SELF', 'POST_NOT_FOUND', 'BAD_RECIPIENTS']);

/** An item that can no longer be given: off sale, priceless, or gone from the shop. */
export const GONE = new Set(['ITEM_UNAVAILABLE', 'NOT_GIFTABLE', 'ITEM_NOT_FOUND']);

/**
 * A refusal from the gift routes in the reader's language: the routes answer in English for developers, and anything
 * unforeseen is "the gift didn't go". `name` is the friend a refusal of Hevalo+ is about.
 */
export function giftErrorText(error: ApiError, t: Translate, name = ''): string {
  const plus = plusRefusalText(error.code, name, t);
  if (plus) return plus;
  switch (error.code) {
    case 'NOT_FRIENDS':
      return t('gift.picker.onlyFriends');
    case 'POST_NOT_FOUND':
      return t('gift.post.gone');
    case 'INSUFFICIENT_FUNDS':
      return t('gift.picker.cantAfford');
    case 'ITEM_UNAVAILABLE':
    case 'NOT_GIFTABLE':
    case 'ITEM_NOT_FOUND':
      return t('gift.picker.unavailable');
    case 'BAG_EMPTY':
      return t('gift.error.bagEmpty');
    case 'GIFT_OVER_LIMIT': {
      const max = (error.details as { maxPrice?: number } | undefined)?.maxPrice ?? 0;
      return t('gift.error.overLimit', { zer: max });
    }
    case 'GIFT_SPEND_LIMIT': {
      const d = (error.details ?? {}) as { left?: number; by?: string };
      return t(d.by === 'minor_month' ? 'gift.error.monthLimit' : 'gift.error.ownLimit', { zer: d.left ?? 0 });
    }
    default:
      // Offline, the server down, too many tries: said as everywhere else.
      return error.kind === 'client' ? t('gift.picker.failed') : describeError(error, t);
  }
}
