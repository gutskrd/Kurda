import { StyleSheet, View } from 'react-native';
import { giftMeaning, giftShelves, type BagEntry, type GiftCatalogItem, type GiftGroup, type GiftLock, type PlusGift } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ItemArt } from '../shop/ItemFilters';
import { ZerValue } from '../shop/value';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography, wash } from '../theme/tokens';
import type { GiftCatalog } from './api';
import { PLUS_LENGTH, PlusGiftArt } from './plusGift';
import { plusHeld, plusItemOf, type Choice } from './pickerRules';
import { pickerStyles } from './pickerStyles';
import { EmptyNote } from '../theme/EmptyState';

/**
 * What the gift picker offers: Hevalo+ first, to whoever may give it; then the gift bag, the small gifts everyone earns,
 * with how many of each; then the gifts by shelf, cheapest first, each with a lock and its reason where a safeguard
 * rules it out for these recipients.
 */
export function GiftShelves({
  catalog,
  recipients,
  picked,
  plusShown,
  plusLockWords,
  plusPrice,
  lockOf,
  owned,
  priceWords,
  onChoose,
}: {
  catalog: GiftCatalog;
  /** how many the gift is for */
  recipients: number;
  picked: Choice | null;
  /** the Hevalo+ gifts this person holds or may buy now */
  plusShown: PlusGift[];
  /** why a Hevalo+ gift cannot go now, in words, or null when it can */
  plusLockWords: (gift: PlusGift) => string | null;
  /** the app store's price, for someone who may buy one now */
  plusPrice: (gift: PlusGift) => string | null;
  lockOf: (item: GiftCatalogItem) => GiftLock | null;
  /** how many of the recipients have it already */
  owned: (item: GiftCatalogItem) => number;
  priceWords: (item: GiftCatalogItem) => string;
  onChoose: (choice: Choice) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const items = catalog.items;
  const bag = (catalog.bag ?? []).filter((b) => b.count > 0 && items.some((i) => i.sku === b.sku));
  const plusOffer = catalog.plus ?? null;
  const pickedPlus = picked?.plus ?? null;
  return (
    <>
      {plusShown.length > 0 ? (
        <View style={styles.plusRow} testID="gift-plus">
          <Text style={[styles.heading, styles.gutter, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('profile.premium')}
          </Text>
          <View style={[styles.grid, { flexDirection: dir.row }]}>
            {plusShown.map((gift) => {
              const item = plusItemOf(gift, plusOffer);
              return (
                <PlusTile
                  key={gift.id}
                  gift={gift}
                  item={item}
                  held={plusHeld(plusOffer, gift)}
                  price={plusPrice(gift)}
                  lock={plusLockWords(gift)}
                  selected={pickedPlus?.id === gift.id}
                  onPress={() => onChoose({ item, fromBag: true, plus: gift })}
                />
              );
            })}
          </View>
        </View>
      ) : null}
      {items.length === 0 ? (
        <EmptyNote scene="hen" style={styles.gutter}>{t('gift.picker.empty')}</EmptyNote>
      ) : (
        <>
          {catalog.limits?.left != null ? (
            <Text style={[pickerStyles.note, styles.gutter, dir.text, { color: colors.textSecondary }]}>
              {t('gift.limit.leftLine', { zer: formatNumber(catalog.limits.left, locale) })}
            </Text>
          ) : null}
          <View style={[styles.bag, { borderColor: colors.separator, backgroundColor: colors.controlTrack }]} testID="gift-bag">
            <Text style={[styles.heading, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('gift.bag.title')}
            </Text>
            {bag.length === 0 ? (
              <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.bag.empty')}</Text>
            ) : (
              <View style={[styles.grid, styles.gridInset, { flexDirection: dir.row }]}>
                {bag.map((entry) => {
                  const item = items.find((i) => i.sku === entry.sku)!;
                  return (
                    <BagTile
                      key={entry.sku}
                      entry={entry}
                      meaning={giftMeaning(entry.sku, locale)}
                      selected={picked?.fromBag === true && picked.item.sku === entry.sku}
                      onPress={() => onChoose({ item, fromBag: true })}
                    />
                  );
                })}
              </View>
            )}
          </View>
          {giftShelves(items).map((shelf) => (
            <View key={shelf.group} style={styles.group}>
              <Text style={[styles.heading, styles.gutter, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                {t(GROUP_LABEL[shelf.group])}
              </Text>
              <View style={[styles.grid, { flexDirection: dir.row }]}>
                {shelf.items.map((item) => (
                  <GiftTile
                    key={item.sku}
                    item={item}
                    meaning={giftMeaning(item.sku, locale)}
                    lock={lockOf(item)}
                    maxPrice={catalog.limits?.maxPrice ?? null}
                    owned={owned(item)}
                    recipients={recipients}
                    selected={picked?.fromBag === false && picked.item.sku === item.sku}
                    priceWords={priceWords(item)}
                    onPress={() => onChoose({ item, fromBag: false })}
                  />
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </>
  );
}

const GROUP_LABEL: Record<GiftGroup, TranslationKey> = {
  warm: 'gift.group.warm',
  flowers: 'gift.group.flowers',
  animals: 'gift.group.animals',
  music: 'gift.group.music',
  sky: 'gift.group.sky',
  boats: 'gift.group.boats',
  houses: 'gift.group.houses',
  legends: 'gift.group.legends',
};

const TIER_LABEL: Record<'rare' | 'legendary' | 'grand', TranslationKey> = {
  rare: 'gift.tier.rare',
  legendary: 'gift.tier.legendary',
  grand: 'gift.tier.grand',
};

/** One kind of gift in the bag: free to give, with how many are left; Send says when there are too few for everyone. */
function BagTile({
  entry,
  meaning,
  selected,
  onPress,
}: {
  entry: BagEntry;
  meaning: string | null;
  selected: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // Said whole; the tile writes it short ("3.4K in your bag").
  const count = t('gift.bag.count', { count: formatNumber(entry.count, locale) });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      aria-checked={selected}
      accessibilityLabel={[entry.name, meaning, count, t('gift.bag.free')].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.item,
        styles.bagItem,
        { backgroundColor: colors.background, borderColor: selected ? colors.gold : 'transparent', opacity: pressed ? pressedDim : 1 },
      ]}
    >
      <View style={[styles.itemArt, styles.itemArtSquare]}>
        <ItemArt category="gift" path={entry.assetUrl} width={64} />
      </View>
      <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
        {entry.name}
      </Text>
      {meaning ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
      <Text style={[pickerStyles.price, dir.text, { color: colors.textPrimary }]}>{t('gift.bag.count', { count: formatCompact(entry.count, locale) })}</Text>
    </Pressable>
  );
}

/**
 * Hevalo+ for a month or a year, in gold: its Kurmancî name and its length in the reader's words, then how many the bag
 * holds or, for whoever may buy one, the app store's own price; where it cannot go now, why, and it cannot be chosen.
 */
function PlusTile({
  gift,
  item,
  held,
  price,
  lock,
  selected,
  onPress,
}: {
  gift: PlusGift;
  item: GiftCatalogItem;
  held: number;
  /** the app store's price, set only for someone who may buy one now */
  price: string | null;
  /** why it cannot go now, in words */
  lock: string | null;
  selected: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const length = t(PLUS_LENGTH[gift.id]);
  const count = held > 0 ? t('gift.bag.count', { count: formatNumber(held, locale) }) : null;
  return (
    <View style={styles.cell}>
      <Pressable
        onPress={onPress}
        disabled={lock !== null}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: lock !== null }}
        aria-checked={selected}
        aria-disabled={lock !== null}
        accessibilityLabel={[item.name, length, count ?? price, lock].filter(Boolean).join(', ')}
        testID={`gift-plus-${gift.id}`}
        style={({ pressed }) => [
          styles.item,
          { backgroundColor: wash(colors.gold), borderColor: selected ? colors.gold : 'transparent', opacity: lock ? 0.45 : pressed ? pressedDim : 1 },
        ]}
      >
        <View style={[styles.itemArt, styles.itemArtSquare]}>
          <PlusGiftArt term={gift.id} path={item.assetUrl} size={68} play={selected} />
        </View>
        <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
          {item.name}
        </Text>
        <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{length}</Text>
        {count ? (
          <Text style={[pickerStyles.price, dir.text, { color: colors.textPrimary }]}>{t('gift.bag.count', { count: formatCompact(held, locale) })}</Text>
        ) : price ? (
          <Text style={[pickerStyles.price, dir.text, { color: colors.goldText }]} testID={`gift-plus-${gift.id}-price`}>
            {price}
          </Text>
        ) : null}
        {lock ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{lock}</Text> : null}
      </Pressable>
    </View>
  );
}

/**
 * A gift on a shelf: its Kurmancî name and meaning, its price and worth, and a lock with the reason where a safeguard
 * rules it out. One beyond the purse looks like the rest; Send says what to do about it.
 */
function GiftTile({
  item,
  meaning,
  lock,
  maxPrice,
  owned,
  recipients,
  selected,
  priceWords,
  onPress,
}: {
  item: GiftCatalogItem;
  meaning: string | null;
  lock: GiftLock | null;
  maxPrice: number | null;
  owned: number;
  recipients: number;
  selected: boolean;
  priceWords: string;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const everyone = owned >= recipients;
  const ruled = everyone || lock !== null;
  const why = lock === 'over_limit' ? t('gift.lock.overLimit', { zer: formatNumber(maxPrice ?? 0, locale) }) : lock === 'spend_limit' ? t('gift.lock.spendLimit') : null;
  const ownedLine = everyone ? (recipients > 1 ? t('gift.picker.allHaveIt') : t('gift.picker.hasIt')) : owned > 0 ? t('gift.picker.someHaveIt', { count: owned }) : null;
  return (
    <View style={styles.cell}>
      <Pressable
        onPress={onPress}
        disabled={ruled}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: ruled }}
        aria-checked={selected}
        aria-disabled={ruled}
        accessibilityLabel={[item.name, meaning, priceWords, why, ownedLine].filter(Boolean).join(', ')}
        style={({ pressed }) => [
          styles.item,
          { backgroundColor: colors.controlTrack, borderColor: selected ? colors.gold : 'transparent', opacity: ruled ? 0.45 : pressed ? pressedDim : 1 },
        ]}
      >
        <View style={[styles.itemArt, styles.itemArtSquare]}>
          <ItemArt category={item.category} path={item.assetUrl} width={64} loop={selected} />
          {item.tier !== 'common' ? (
            <View style={[styles.tier, dir.row === 'row-reverse' ? styles.tierLeft : styles.tierRight, { backgroundColor: colors.gold }]}>
              <Text style={[styles.tierText, { color: colors.textOnGold }]}>{t(TIER_LABEL[item.tier])}</Text>
            </View>
          ) : null}
        </View>
        {/* A Kurmancî name, read in its own direction whatever the app language. */}
        <Text style={[styles.itemName, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLanguage="ku">
          {item.name}
        </Text>
        {meaning ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        <View style={[pickerStyles.priceRow, { flexDirection: dir.row }]}>
          <Icon name={lock ? 'lock' : 'coin'} size={14} color={lock ? colors.textSecondary : colors.gold} />
          <Text style={[pickerStyles.price, { color: colors.textPrimary }]} accessibilityLabel={formatNumber(item.price, locale)}>
            {formatCompact(item.price, locale)}
          </Text>
        </View>
        <ZerValue zer={item.price} style={dir.text} />
        {why ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{why}</Text> : null}
        {ownedLine ? <Text style={[styles.owned, dir.text, { color: colors.textSecondary }]}>{ownedLine}</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  gutter: { marginHorizontal: layout.gutter },
  group: { gap: spacing.sm, marginTop: spacing.sm },
  // Hevalo+ before the bag, the first thing in the sheet.
  plusRow: { gap: spacing.sm, marginBottom: spacing.sm },
  // Two columns edge to edge with the leftover width as the gap, so both line up with the header.
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm, paddingHorizontal: layout.gutter },
  gridInset: { paddingHorizontal: 0 },
  cell: { width: '48.5%', gap: 4 },
  item: { width: '100%', borderRadius: radii.md, borderWidth: 2, padding: spacing.sm, gap: 4, minHeight: 150 },
  bag: { marginHorizontal: layout.gutter, padding: spacing.sm, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', gap: spacing.sm },
  // The bag's corner, less its edge and padding, as its tiles reach into that corner.
  bagItem: { borderRadius: radii.lg - 9 },
  heading: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  itemArt: { alignItems: 'center', justifyContent: 'center' },
  itemArtSquare: { height: 72 },
  tier: { position: 'absolute', top: 0, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radii.pill },
  tierRight: { right: 0 },
  tierLeft: { left: 0 },
  tierText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  itemName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  owned: { fontSize: typography.sizes.text },
});
