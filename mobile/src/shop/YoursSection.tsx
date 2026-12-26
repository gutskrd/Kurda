import { useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { isWordTag, itemCategory, type ItemCategory } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { AsyncBoundary } from '../net/AsyncBoundary';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import type { InventoryItem } from '../profile/cosmetics';
import { SeasonFramed, framedAvatarSize, frameTierOf } from '../ranks/art';
import { TIER_NAME_KEY } from '../ranks/format';
import { countedName } from '../gifts/quantity';
import { EmptyState } from '../theme/EmptyState';
import { ClayButton } from '../theme/glass';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { VaultEntry } from '../vault/VaultEntry';
import { FrameArt } from './FrameArt';
import { ItemArt } from './ItemFilters';
import { ReceivedGifts } from './ReceivedGifts';
import { cardGrid, useCardGrid } from './cardGrid';
import { CardWell, TagArt, artBox, useCardFrame, wellOf } from './CardFrame';

/**
 * One kind's Yours side in the Shop, as the Shop side shows that kind on sale: the way to where things are worn, then
 * what you own of the kind, small, with how many where there are more than one. The Gifts tab's side opens with the
 * gifts people sent you and the way into the vault. Owning none of the kind, a way back to the Shop side.
 */

/** The kinds worn on your profile, whose side leads to where they are put on. */
const WORN: ReadonlySet<ItemCategory> = new Set(['background', 'icon', 'frame', 'tag']);

export function YoursSection({
  kind,
  items,
  error,
  royal,
  onRetry,
  onBrowse,
}: {
  kind: ItemCategory;
  /** Everything you own, or null while it is read. */
  items: readonly InventoryItem[] | null;
  error: ApiError | null;
  /** Hevalo+'s royal set, worn while a member and never owned, whatever a stray grant says. */
  royal: ReadonlySet<string>;
  onRetry: () => void;
  /** Back to the Shop side; left out where that side has nothing on sale. */
  onBrowse?: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const grid = useCardGrid();
  const dir = useDirection();
  const gifts = kind === 'sticker';
  // How many gifts were sent to you, so the side does not say it is empty above a list of them.
  const [received, setReceived] = useState<number | null>(null);
  const mine = (items ?? []).filter((item) => itemCategory(item.category) === kind && !royal.has(item.sku));
  const waiting = items === null || (gifts && mine.length === 0 && received === null);
  return (
    <View style={styles.wrap} testID={`shop-yours-${kind}`}>
      {gifts ? (
        <>
          <ReceivedGifts onRead={setReceived} />
          <VaultEntry />
        </>
      ) : null}
      <AsyncBoundary loading={waiting && !error} error={items === null ? error : null} onRetry={onRetry} skeleton={<OwnedSkeleton width={grid.card} />}>
        {() =>
          mine.length === 0 ? (
            gifts && (received ?? 0) > 0 ? null : (
              <EmptyState scene="hedgehog" title={t('profile.nothingHere')} action={onBrowse ? { label: t('shop.yours.browse'), onPress: onBrowse } : undefined} />
            )
          ) : (
            <>
              {WORN.has(kind) ? (
                <ClayButton label={t('shop.yours.wear')} icon="person" onPress={() => navigation.navigate('EditProfile')} testID="shop-yours-wear" />
              ) : null}
              <View style={[cardGrid, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
                {mine.map((item) => (
                  <OwnedCard key={item.sku} item={item} kind={kind} width={grid.card} />
                ))}
              </View>
            </>
          )
        }
      </AsyncBoundary>
    </View>
  );
}

/** One thing you own, as the Shop's cards are drawn: its picture and its name, with how many where there are more than one. */
function OwnedCard({ item, kind, width }: { item: InventoryItem; kind: ItemCategory; width: DimensionValue }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { user } = useAuth();
  const card = useCardFrame(width);
  const well = wellOf(width);
  const room = artBox(well, false);
  const side = Math.min(room.width, room.height);
  // A season frame is called by its tier, in the reader's language, as the wardrobe calls it.
  const tier = kind === 'frame' ? frameTierOf(item.sku) : null;
  const name = tier ? t('season.frameOf', { tier: t(TIER_NAME_KEY[tier]) }) : item.name;
  const label = item.quantity > 1 ? countedName(name, item.quantity, t, locale) : name;
  const face = <Avatar name={user?.displayName ?? user?.username ?? ''} size={framedAvatarSize(Math.round(side * 0.86))} photoUrl={ownAvatarUrl(user)} />;
  return (
    <View style={card} accessible accessibilityLabel={label} testID="shop-owned">
      <CardWell well={well} pill={false}>
        {tier ? (
          <SeasonFramed tier={tier} size={Math.round(side * 0.86)} label={name}>
            {face}
          </SeasonFramed>
        ) : kind === 'frame' && item.assetUrl ? (
          <FrameArt path={item.assetUrl} width={side} style={styles.bare} />
        ) : kind === 'tag' && isWordTag(item) ? (
          <TagArt label={item.name} sku={item.sku} room={room} />
        ) : itemCategory(item.category) === 'background' ? (
          <ItemArt category={item.category} path={item.assetUrl} style={[styles.bare, styles.scene, { width: room.width, height: room.height }]} />
        ) : (
          <ItemArt category={item.category} path={item.assetUrl} width={side} style={styles.bare} />
        )}
      </CardWell>
      <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

/** The side while it is read: the button's place, then a row of cards. */
function OwnedSkeleton({ width }: { width: DimensionValue }): React.JSX.Element {
  const dir = useDirection();
  const card = useCardFrame(width);
  return (
    <View style={styles.skeleton}>
      <Skeleton height={MIN_TOUCH_TARGET} radius={radii.md} />
      <View style={[cardGrid, { flexDirection: dir.row }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[card, styles.skeletonCard]}>
            <Skeleton height={wellOf(width) ?? PLACEHOLDER_WELL} radius={radii.sm} />
            <SkeletonText size={typography.sizes.text} width="70%" />
          </View>
        ))}
      </View>
    </View>
  );
}

const PLACEHOLDER_WELL = 88;

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.md },
  skeleton: { gap: spacing.md },
  skeletonCard: { gap: spacing.sm },
  // The well is the art's ground, so the art draws none of its own; a background spans the room it has.
  bare: { backgroundColor: 'transparent' },
  scene: { borderRadius: radii.xs, aspectRatio: undefined },
  name: { paddingTop: spacing.sm, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
