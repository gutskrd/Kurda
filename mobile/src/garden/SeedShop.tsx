import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { GardenKey, GardenPay, GardenPictureName, MyGarden } from '@kurda/shared';
import { formatCompact } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { type ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { PictureTabs } from './PictureTabs';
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
  const dir = useDirection();
  const memory = useSeedSection();
  const [chosen, setChosen] = useState<SeedStall | null>(at);
  const stall = pickStall(chosen ?? memory.remembered);
  const shelf = stallShelf(stall, garden);
  const scroller = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const card = width > 0 ? Math.floor((width - COLUMN_GAP) / 2) : UNMEASURED;

  const choose = (next: SeedStall): void => {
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
      toEdge
      contentStyle={styles.sheet}
    >
      <SheetScrollView ref={scroller} stickyHeaderIndices={[0]} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} testID="garden-seed-shop">
        <PictureTabs
          name={t('garden.shop.sections')}
          tabs={SEED_STALLS.map((key) => ({ key, label: t(LABEL[key]), picture: PICTURE[key] }))}
          value={memory.ready ? stall : null}
          onChange={choose}
          testID="garden-seed-sections"
        />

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
      <Icon name={icon} size={16} grows />
      <Text style={[styles.balanceText, { color: colors.textPrimary }]} numberOfLines={1}>
        {formatCompact(count, locale)}
      </Text>
    </View>
  );
}

const GUTTER = layout.gutter;
const COLUMN_GAP = spacing.md;
/** A card's width for the first frame, before the shelf is measured. */
const UNMEASURED = 160;

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 0, gap: 0 },
  body: { paddingBottom: spacing.xl },
  shelf: { paddingHorizontal: GUTTER, paddingTop: spacing.md },
  grid: { flexWrap: 'wrap', columnGap: COLUMN_GAP, rowGap: spacing.lg },
  purse: { alignItems: 'center', gap: spacing.xs },
  balance: { alignItems: 'center', gap: spacing.xs, minHeight: 28, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  balanceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
