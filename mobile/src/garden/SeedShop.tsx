import { useRef, useState } from 'react';
import { Image, StyleSheet, View, type ScrollView } from 'react-native';
import type { GardenKey, GardenPay, GardenPictureName, MyGarden } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { formatCompact } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { SeedCard } from './SeedCard';
import { useSeedSection } from './seedSection';
import { SEED_STALLS, pickStall, stallShelf, type SeedStall } from './stalls';

/**
 * Hamo's seed shop in a sheet: three stalls, each a painted picture with its word, and under them large pictures two to a
 * row with one price each (SeedCard.tsx). What the gems cover comes first, then what they reach next. A press takes the
 * thing to the hill, where its square is chosen and it is paid for. The stall chosen last on this phone opens first.
 */

const LABEL: Record<SeedStall, TranslationKey> = { flowers: 'garden.family.flower', food: 'garden.stall.food', things: 'garden.stall.things' };
const PICTURE: Record<SeedStall, GardenPictureName> = { flowers: 'tulips', food: 'apple-fruit', things: 'bench' };

export function SeedShopSheet({
  garden,
  at = null,
  number,
  noRoom,
  onChoose,
  onClose,
}: {
  garden: MyGarden;
  /** The stall it was opened for, rather than the one chosen last. */
  at?: SeedStall | null;
  number: (n: number) => string;
  /** Why nothing can be set down, while no open square is free. */
  noRoom: string | null;
  onChoose: (kind: GardenKey, pay: GardenPay) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const memory = useSeedSection();
  const [chosen, setChosen] = useState<SeedStall | null>(at);
  const stall = pickStall(chosen ?? memory.remembered);
  const shelf = stallShelf(stall, garden);
  const scroller = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const card = width > 0 ? Math.floor((width - COLUMN_GAP) / 2) : UNMEASURED;

  const choose = (next: SeedStall): void => {
    if (next !== stall) haptic('select');
    setChosen(next);
    memory.remember(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('garden.shop.title')}
      // What you hold sits by the title, short to see and whole to hear, so the head stays one line.
      titleEnd={
        <View style={[styles.purse, { flexDirection: dir.row }]} testID="garden-shop-purse">
          <Balance icon="gem" count={garden.gewher} words={t('garden.gems', { count: number(garden.gewher) })} />
          {garden.zerBuys ? <Balance icon="coin" count={garden.zer} words={t('garden.zer', { count: number(garden.zer) })} /> : null}
        </View>
      }
      detents={['large']}
      contentStyle={styles.sheet}
    >
      <SheetScrollView ref={scroller} stickyHeaderIndices={[0]} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} testID="garden-seed-shop">
        {/* The stalls stay in sight on the sheet's own fill, so the pictures pass under them. */}
        <View style={{ backgroundColor: colors.panel }}>
          <View style={[styles.stalls, { flexDirection: dir.row }]} accessibilityRole="tablist" accessibilityLabel={t('garden.shop.sections')} testID="garden-seed-sections">
            {SEED_STALLS.map((s) => {
              const on = memory.ready && s === stall;
              return (
                <Pressable
                  key={s}
                  onPress={() => choose(s)}
                  // The stalls meet edge to edge, so each answers over its own width and no further.
                  reach="none"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  accessibilityLabel={t(LABEL[s])}
                  style={({ pressed }) => [styles.stall, { backgroundColor: on ? colors.chosenFill : 'transparent', opacity: pressed && !on ? pressedDim : 1 }]}
                  testID={`garden-seed-sections-${s}`}
                >
                  <Image source={pictureOf(PICTURE[s])} style={styles.stallPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
                  <Text style={[styles.stallName, { color: on ? colors.chosenInk : colors.textSecondary }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                    {t(LABEL[s])}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.shelf} testID={memory.ready ? `garden-seed-${stall}` : undefined}>
          <View style={[styles.grid, { flexDirection: dir.row }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {memory.ready
              ? [
                  ...shelf.kinds.map((key) => <SeedCard key={key} kind={key} garden={garden} number={number} width={card} next={key === shelf.next} noRoom={noRoom} onChoose={onChoose} />),
                  ...shelf.soon.map((key) => <SeedCard key={key} kind={key} garden={garden} number={number} width={card} soon noRoom={noRoom} onChoose={onChoose} />),
                ]
              : null}
          </View>
        </View>
      </SheetScrollView>
    </BottomSheet>
  );
}

/** One balance by the sheet's title: the gem or coin and a short count to see, the whole sentence to hear. */
function Balance({ icon, count, words }: { icon: 'gem' | 'coin'; count: number; words: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.balance, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]} accessible accessibilityLabel={words}>
      <Icon name={icon} size={16} />
      <Text style={[styles.balanceText, { color: colors.textPrimary }]} numberOfLines={1}>
        {formatCompact(count, locale)}
      </Text>
    </View>
  );
}

const GUTTER = layout.gutter;
const COLUMN_GAP = spacing.md;
const STALL_PICTURE = 56;
/** A card's width for the first frame, before the shelf is measured. */
const UNMEASURED = 160;

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 0, gap: 0 },
  body: { paddingBottom: spacing.xl },
  stalls: { paddingHorizontal: GUTTER, paddingBottom: spacing.sm },
  stall: { flex: 1, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radii.lg },
  stallPicture: { width: STALL_PICTURE, height: STALL_PICTURE },
  stallName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  shelf: { paddingHorizontal: GUTTER, paddingTop: spacing.md },
  grid: { flexWrap: 'wrap', columnGap: COLUMN_GAP, rowGap: spacing.lg },
  purse: { alignItems: 'center', gap: spacing.xs },
  balance: { alignItems: 'center', gap: spacing.xs, minHeight: 28, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  balanceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
