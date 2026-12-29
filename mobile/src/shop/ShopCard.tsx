import { useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import { isWordTag, itemCategory, itemRarity } from '@kurda/shared';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { Icon } from '../theme/Icon';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber, sideBySide } from '../i18n/format';
import type { Locale } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { FrameArt } from './FrameArt';
import { ItemArt } from './ItemFilters';
import { RarityText } from './Bundles';
import { PricePill } from './PricePill';
import { RisesForBubble } from '../theme/WhyBubble';
import { CardWell, TagArt, artBox, frame, useCardFrame, wellOf } from './CardFrame';
import { ZerValue, useZerValue } from './value';
import { ZER, type Balances, type ShopItem } from './format';

/**
 * One item on sale as a card in the Shop's grid (CardFrame.tsx), led by its picture: "New" or a dear step's name on
 * the card's top edge, the try-on eye in the picture's corner, and the Zêr price on the picture's bottom edge, which is
 * the way to buy it. Under it the name, the meaning, the price's money value, and the price in gems where it is sold
 * for them too, as a line of its own, since a narrow card has room for one pill. The card opens the item's sheet,
 * where every purchase is final and dear ones ask again, so both prices open it too.
 */

/** The price as it is read: "Free", or the number, Zêr (a name, never translated) and what it is worth. */
export function priceWords(item: ShopItem, t: (key: 'shop.free') => string, locale: Locale, value: (zer: number) => string): string {
  if (item.price === 0) return t('shop.free');
  return sideBySide([`${formatNumber(item.price, locale)} ${ZER}`, value(item.price)], locale);
}

/** An item's price in gems where it is sold for them too, or null. */
export const gemPriceOf = (item: ShopItem): number | null => (typeof item.gewherPrice === 'number' && item.gewherPrice > 0 ? item.gewherPrice : null);

/** How far a one-word name may shrink to fit the card's width. */
const NAME_SHRINK = 0.75;
/** A name of several words is set a little smaller when one of them would break on a narrow card. */
const LONG_WORD_FIT = 0.86;
/** How wide a bold letter runs for its size, which decides whether a word fits. */
const LETTER_WIDTH = 0.6;

/** Whether the longest word of a name runs past the card's inner width. */
export function breaksAWord(name: string, room: number | null): boolean {
  if (room === null) return false;
  return Math.max(...name.trim().split(/\s+/).map((word) => word.length)) * typography.sizes.text * LETTER_WIDTH > room;
}

/** Whether an item sits on a dear step of the price ladder, the only ones a card marks. */
function notable(item: ShopItem): boolean {
  const rarity = itemRarity(item);
  return rarity === 'rare' || rarity === 'masterwork';
}

export function ShopCard({
  item,
  balances,
  fresh = false,
  width,
  onOpen,
  onTryOn,
}: {
  item: ShopItem;
  balances: Balances;
  fresh?: boolean;
  width: DimensionValue;
  onOpen: () => void;
  /** Lays it over your own profile, where it is something worn. */
  onTryOn?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const value = useZerValue();
  const card = useCardFrame(width);
  const well = wellOf(width);
  const gemPrice = gemPriceOf(item);
  const gems = balances.gewher ?? 0;
  const [pressed, setPressed] = useState(false);
  const oneWord = !/\s/.test(item.name.trim());
  // The label on the card's edge sits on the reading side, the eye in the picture's other corner.
  const mirrored = dir.row === 'row-reverse';
  // The words on the card are one label on the card itself; its prices and eye are their own buttons beside it.
  const label = [
    item.name,
    item.description,
    priceWords(item, t, locale, value),
    gemPrice ? t('gems.or', { price: formatNumber(gemPrice, locale) }) : null,
    fresh ? t('shop.new') : null,
  ]
    .filter(Boolean)
    .join(', ');
  const eye = onTryOn ? (
    <Pressable
      onPress={onTryOn}
      accessibilityRole="button"
      accessibilityLabel={t('shop.previewNamed', { name: item.name })}
      testID="shop-card-try"
      style={({ pressed: down }) => [styles.eye, mirrored ? styles.eyeLeft : styles.eyeRight, { backgroundColor: colors.panel, opacity: down ? pressedDim : 1 }]}
    >
      <Icon name="eye" size={16} color={colors.textPrimary} />
    </Pressable>
  ) : null;
  return (
    <RisesForBubble style={[card, { opacity: pressed ? pressedDim : 1 }]} testID="shop-card">
      <Pressable
        onPress={onOpen}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        reach="none"
        accessibilityRole="button"
        accessibilityLabel={label}
        style={StyleSheet.absoluteFill}
      />
      <CardWell well={well} over={eye} testID="shop-card-picture">
        <ShopArt item={item} well={well} />
      </CardWell>
      <View style={frame.pills} pointerEvents="box-none">
        {item.price === 0 ? (
          // A price like any other: green is for a right answer.
          <PricePill icon={null} amount={t('shop.free')} ready accessibilityLabel={t('shop.getFreeNamed', { name: item.name })} onPress={onOpen} testID="shop-card-price" />
        ) : (
          <PricePill
            icon="coin"
            amount={formatCompact(item.price, locale)}
            ready={balances.zer >= item.price}
            whyNot={t('shop.shortZer', { count: formatNumber(item.price - balances.zer, locale) })}
            accessibilityLabel={t('shop.buyNamedZer', { name: item.name, price: formatNumber(item.price, locale) })}
            onPress={onOpen}
            testID="shop-card-price"
          />
        )}
      </View>
      {/* The names are Kurmancî and the meanings English whatever the app language, so they read in their own
         direction (`free`). The item's sheet says them in full. */}
      <View style={frame.words} pointerEvents="box-none">
        <View style={styles.said} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {/* A one-word name may shrink a little to stay whole: broken mid-word, it no longer reads as the word. */}
          <Text
            style={[styles.name, !oneWord && breaksAWord(item.name, well) ? styles.nameLong : null, dir.free, { color: colors.textPrimary }]}
            numberOfLines={oneWord ? 1 : 2}
            maxFontSizeMultiplier={fontScaleCap.heading}
            adjustsFontSizeToFit={oneWord}
            minimumFontScale={NAME_SHRINK}
          >
            {item.name}
          </Text>
          {item.description ? (
            <Text style={[styles.line, dir.free, { color: colors.textSecondary }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.heading}>
              {item.description}
            </Text>
          ) : null}
        </View>
        <View style={frame.foot} pointerEvents="box-none">
          {/* What the price is worth in money stays in sight beside every price. */}
          {item.price > 0 ? (
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <ZerValue zer={item.price} style={dir.text} />
            </View>
          ) : null}
          {gemPrice ? (
            <PricePill
              look="line"
              icon="gem"
              amount={formatCompact(gemPrice, locale)}
              ready={gems >= gemPrice}
              whyNot={t('gems.short', { count: formatNumber(gemPrice - gems, locale) })}
              accessibilityLabel={t('gems.buyNamed', { name: item.name, price: formatNumber(gemPrice, locale) })}
              onPress={onOpen}
              testID="shop-card-gems"
            />
          ) : null}
        </View>
      </View>
      {/* One label on the card's top edge, as on the website: new since this phone last looked, else a dear step. */}
      {fresh || notable(item) ? (
        <View
          style={[styles.mark, mirrored ? styles.markRight : styles.markLeft, { backgroundColor: colors.panel, borderColor: colors.separator }]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={fresh ? 'shop-card-new' : undefined}
        >
          {fresh ? (
            // In the ink, as anything new is; gold is for what is earned.
            <Text style={[styles.markText, { color: colors.primary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {t('shop.new')}
            </Text>
          ) : (
            <RarityText item={item} style={styles.markText} />
          )}
        </View>
      ) : null}
    </RisesForBubble>
  );
}

/** What an item looks like on its card's well: a frame round your face, a word tag, a background across it, an icon. */
function ShopArt({ item, well }: { item: ShopItem; well: number | null }): React.JSX.Element {
  const kind = itemCategory(item.category);
  const room = artBox(well);
  const side = Math.min(room.width, room.height);
  // The well is the art's ground, so the art draws none of its own.
  if (kind === 'frame' && item.assetUrl) return <FrameArt path={item.assetUrl} width={side} style={styles.bare} />;
  if (isWordTag(item)) return <TagArt label={item.name} room={room} />;
  if (kind === 'background') return <ItemArt category={item.category} path={item.assetUrl} style={[styles.bare, styles.scene, { width: room.width, height: room.height }]} />;
  return <ItemArt category={item.category} path={item.assetUrl} width={side} style={styles.bare} />;
}

/** A card while the catalogue loads, the same shape as one that has. */
export function ShopCardSkeleton({ width }: { width: DimensionValue }): React.JSX.Element {
  const card = useCardFrame(width);
  const well = wellOf(width);
  return (
    <View style={[card, styles.skeleton]}>
      {well === null ? <Skeleton height={PLACEHOLDER_WELL} radius={radii.sm} /> : <Skeleton height={well} radius={radii.sm} />}
      <SkeletonText size={typography.sizes.text} width="70%" />
      <SkeletonText size={typography.sizes.text} width="85%" />
    </View>
  );
}

/** A card's height, for the placeholder's count: the well, the pill's lower half, three lines and the room round them. */
export const CARD_HEIGHT = 250;
const PLACEHOLDER_WELL = 88;
const EYE = 28;
/** The label on the card's edge, one of the two sizes shrunk to fit a box that cannot grow (tokens.ts `fitted`). */
const MARK_FIT = 0.76;
const MARK_HEIGHT = 20;

const styles = StyleSheet.create({
  skeleton: { gap: spacing.sm },
  bare: { backgroundColor: 'transparent' },
  scene: { borderRadius: radii.xs, aspectRatio: undefined },
  said: { gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  nameLong: { fontSize: fitted(typography.sizes.text, LONG_WORD_FIT) },
  line: { fontSize: typography.sizes.text },
  // Half over the card's top edge, as a sticker on a tile; at most the card's width less its corners.
  mark: {
    position: 'absolute',
    top: -MARK_HEIGHT / 2,
    maxWidth: '84%',
    minHeight: MARK_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  markLeft: { left: spacing.sm },
  markRight: { right: spacing.sm },
  markText: { fontSize: fitted(typography.sizes.text, MARK_FIT), fontWeight: typography.weights.semibold },
  eye: { position: 'absolute', top: spacing.xs, width: EYE, height: EYE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  eyeRight: { right: spacing.xs },
  eyeLeft: { left: spacing.xs },
});
