import { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { applyItemFilter, type ItemCategory, type ItemSort } from '@kurda/shared';
import { EmptyState } from '../theme/EmptyState';
import { SearchField } from '../theme/SearchField';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { OptionRow, ResultsLine, SEARCH_MAX, SortChip, ToggleChip } from './ItemFilters';
import { CARD_HEIGHT, ShopCard, ShopCardSkeleton } from './ShopCard';
import { cardGrid, useCardGrid } from './cardGrid';
import { canAfford, type Balances, type ShopItem } from './format';

/**
 * One kind of item as a section of the Shop, under its name and what it is for (SectionHead): a search of that kind
 * alone, the order and "What I can afford", how many there are, and the cards, three to a row.
 */

/** What the search of each kind says it searches. */
const SEARCH_LABEL: Record<ItemCategory, TranslationKey> = {
  background: 'shop.search.background',
  icon: 'shop.search.icon',
  frame: 'shop.search.frame',
  tag: 'shop.search.tag',
  sticker: 'shop.search.sticker',
  other: 'shop.search.other',
};

const GUTTER = layout.gutter;

export function KindSection({
  kind,
  items,
  balances,
  query,
  sort,
  affordableOnly,
  fresh,
  onQuery,
  onSort,
  onAffordable,
  onClear,
  onOpen,
  onTryOn,
}: {
  kind: ItemCategory;
  /** The whole catalogue; the section shows its own kind. */
  items: readonly ShopItem[];
  balances: Balances;
  query: string;
  sort: ItemSort;
  affordableOnly: boolean;
  /** Items new to this phone on this visit, marked on their cards. */
  fresh: ReadonlySet<string>;
  onQuery: (query: string) => void;
  onSort: (sort: ItemSort) => void;
  onAffordable: (on: boolean) => void;
  /** Clears the search, the order and the switch. */
  onClear: () => void;
  onOpen: (item: ShopItem) => void;
  /** Opens the item's sheet showing it on your profile; null for an item not worn there. */
  onTryOn: (item: ShopItem) => (() => void) | undefined;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const grid = useCardGrid();
  const dir = useDirection();
  const shown = useMemo(
    () => applyItemFilter(items, { category: kind, query, sort }, (item) => !affordableOnly || canAfford(item, balances), locale),
    [items, kind, query, sort, affordableOnly, balances, locale],
  );
  const filtered = query.trim() !== '' || sort !== 'featured' || affordableOnly;
  return (
    <View style={styles.section} testID={`shop-kind-${kind}`}>
      <SearchField value={query} onChangeText={onQuery} label={t(SEARCH_LABEL[kind])} maxLength={SEARCH_MAX} style={styles.gutter} />
      <OptionRow inset={GUTTER}>
        <SortChip value={sort} onChange={onSort} />
        <ToggleChip label={t('shop.filter.withinZer')} value={affordableOnly} onChange={onAffordable} />
      </OptionRow>
      <View style={styles.gutter}>
        {/* With nothing to show, the empty state below carries the one Clear filters. */}
        <ResultsLine count={shown.length} onClear={filtered && shown.length > 0 ? onClear : undefined} />
      </View>
      {shown.length === 0 ? (
        <EmptyState title={t('shop.noMatches.title')} body={t('shop.noMatches.body')} action={{ label: t('shop.filter.clear'), onPress: onClear }} />
      ) : (
        <View style={[cardGrid, styles.gutter, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
          {shown.map((item) => (
            <ShopCard
              key={item.sku}
              item={item}
              balances={balances}
              fresh={fresh.has(item.sku)}
              width={grid.card}
              onOpen={() => onOpen(item)}
              onTryOn={onTryOn(item)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** A section while the catalogue loads: the search, the options, the count, then cards to the foot of the screen. */
export function SectionSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const { height } = useWindowDimensions();
  const grid = useCardGrid();
  // Cards enough to reach the foot of the screen, three to a row.
  const cards = Math.max(6, Math.ceil((height - 360) / CARD_HEIGHT) * 3);
  return (
    <View style={styles.section} accessibilityLabel={t('common.loading')}>
      <View style={styles.gutter}>
        <Skeleton height={MIN_TOUCH_TARGET} radius={radii.md} />
      </View>
      <View style={[styles.skeletonChips, { flexDirection: dir.row }]}>
        {[136, 180].map((w) => (
          <Skeleton key={w} width={w} height={MIN_TOUCH_TARGET} radius={radii.pill} />
        ))}
      </View>
      <View style={[styles.gutter, styles.skeletonLine]}>
        <SkeletonText size={typography.sizes.text} width={64} />
      </View>
      <View style={[cardGrid, styles.gutter, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
        {Array.from({ length: cards }, (_, i) => (
          <ShopCardSkeleton key={i} width={grid.card} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, paddingTop: spacing.sm },
  gutter: { marginHorizontal: GUTTER },
  skeletonLine: { minHeight: 22, justifyContent: 'center' },
  skeletonChips: { gap: spacing.sm, paddingHorizontal: GUTTER, overflow: 'hidden' },
});
