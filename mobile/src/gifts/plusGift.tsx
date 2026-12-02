import { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { plusGiftForSku, plusGiftSvg, type PlusGiftHold, type PlusGiftId, type PlusGiftReceived } from '@kurda/shared';
import { assetUrl } from '../api/env';
import type { Translate } from '../api/errors';
import { formatDay } from '../i18n/format';
import type { Locale, TranslationKey } from '../i18n/translations';
import { GiftArt } from './GiftLoop';

/**
 * Hevalo+ given as a gift, as the phone shows it: which length a gift is, its Kurmancî name where the server sends none,
 * its picture (the server's, or drawn here from the shared art until it sends one), and why one cannot go, in words
 * that never blame anyone and never say how old a friend is.
 */

/** The length a Hevalo+ gift is, by its sku; null for any other gift. */
export function plusTermOf(sku: string | null | undefined): PlusGiftId | null {
  return sku ? (plusGiftForSku(sku)?.id ?? null) : null;
}

/** The length in each gift's Kurmancî name in the shop's catalogue: "a month", "a year". */
const KURMANCI_LENGTH: Readonly<Record<PlusGiftId, string>> = { month: 'Mehek', year: 'Salek' };

/** Their names in the shop's catalogue, Kurmancî as every gift's is, for a gift the bag does not hold yet. */
export const PLUS_GIFT_NAMES: Readonly<Record<PlusGiftId, string>> = {
  month: `Hevalo+ · ${KURMANCI_LENGTH.month}`,
  year: `Hevalo+ · ${KURMANCI_LENGTH.year}`,
};

/** "Hevalo+ for a month", in the reader's language. */
export const PLUS_LENGTH: Readonly<Record<PlusGiftId, TranslationKey>> = { month: 'giftWall.plus.month', year: 'giftWall.plus.year' };

/** Why a Hevalo+ gift cannot go now, the server's reasons and the one the sheet adds: this length is more than fits. */
export type PlusLock = PlusGiftHold | 'too_long';

const LOCK_WORDS: Readonly<Record<PlusLock, TranslationKey>> = {
  not_allowed: 'gift.plus.hold.notAllowed',
  full: 'gift.plus.hold.full',
  day_limit: 'gift.plus.hold.dayLimit',
  one_person: 'gift.plus.hold.onePerson',
  too_long: 'gift.plus.hold.tooLong',
};

/** A lock in words, naming the friend where it is about them. */
export function plusLockText(lock: PlusLock, name: string, t: Translate): string {
  return t(LOCK_WORDS[lock], { name });
}

/** A refusal of a Hevalo+ send in words, or null for a code that is not one of its own. */
export function plusRefusalText(code: string | undefined, name: string, t: Translate): string | null {
  switch (code) {
    case 'PLUS_GIFT_NOT_ALLOWED':
      return plusLockText('not_allowed', name, t);
    case 'PLUS_GIFT_FULL':
      return plusLockText('full', name, t);
    case 'PLUS_GIFT_DAY_LIMIT':
      return plusLockText('day_limit', name, t);
    case 'PLUS_GIFT_FROM_BAG':
      return t('gift.plus.hold.fromBag');
    default:
      return null;
  }
}

/** When gifted Hevalo+ runs for its recipient: now until a day, once their current Hevalo+ ends, or once their plan stops. */
export function plusTimeLine(time: Pick<PlusGiftReceived, 'state' | 'endsAt'>, t: Translate, locale: Locale): string {
  if (time.state === 'banked') return t('gift.plus.state.banked');
  if (time.state === 'waiting') return t('gift.plus.state.waiting');
  return time.endsAt ? t('gift.plus.state.runningUntil', { date: formatDay(new Date(time.endsAt), locale) }) : t('gift.plus.state.running');
}

/**
 * A Hevalo+ gift's picture at `size` points square: the server's picture, alive like any gift's, once it sends one, and
 * until then the medallion drawn from the shared art. Decorative: the words beside it say what it is.
 */
export function PlusGiftArt({
  term,
  path,
  size,
  play = true,
  style,
  testID,
}: {
  term: PlusGiftId;
  /** the picture's address as the server sends it, null while it sends none */
  path?: string | null;
  size: number;
  play?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  const drawn = !assetUrl(path);
  const xml = useMemo(() => (drawn ? plusGiftSvg({ term, size: Math.max(16, Math.round(size)), title: '' }) : null), [drawn, term, size]);
  if (!xml) return <GiftArt path={path} size={size} play={play} style={style} testID={testID} />;
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
