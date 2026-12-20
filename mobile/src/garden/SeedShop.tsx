import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type DimensionValue, type ScrollView } from 'react-native';
import {
  GARDEN_WEEK,
  POTION_CAP,
  POTION_GEWHER,
  pickSeedSection,
  seedShelf,
  seedShopSections,
  type GardenKey,
  type GardenPay,
  type MyGarden,
  type SeedShopSection,
} from '@kurda/shared';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { PotionFlask } from '../hearts/art';
import { buyPotion, readPotions } from '../hearts/potions';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { formatCompact } from '../i18n/format';
import { CardWell, artBox, frame, useCardFrame, wellOf } from '../shop/CardFrame';
import { cardGrid, useCardGrid } from '../shop/cardGrid';
import { PricePill } from '../shop/PricePill';
import { SectionBar, SectionBarSkeleton, SectionHead, type TabGlyph } from '../shop/SectionBar';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, layout, radii, spacing, typography } from '../theme/tokens';
import { ProgressBar } from './GardenGoals';
import { Keeper } from './Keeper';
import { SeedCard } from './SeedCard';
import { useSeedSection } from './seedSection';

/**
 * Hamo's seed shop in a sheet, in sections as the Shop is (shared garden-shop.ts): crops that gather gems, flowers,
 * trees, things for the garden, keepsakes and potions, as folder tabs that stay at the top of the sheet once scrolled.
 * Things are bought with gems; an adult may pay for a decoration in Zêr instead, and only adults are offered the rare
 * trees, which cost Zêr alone. Keepsakes are earned, never sold. Through the first week the stall keeps a few cheap
 * kinds, and each section shows what opens after it under a header of its own, with the learning days so far. The
 * section chosen last on this phone opens first. Why a purchase did not go through is said here, in the sheet.
 */

/** What each section is called on its tab and under it. */
const LABEL: Record<SeedShopSection, TranslationKey> = {
  crops: 'garden.use.harvest',
  flowers: 'garden.family.flower',
  trees: 'garden.family.tree',
  decor: 'garden.family.thing',
  keepsakes: 'garden.family.keepsake',
  potions: 'garden.shop.section.potions',
};

/** The seed shop's tab glyphs, the same as the website's. */
const GLYPH: Record<SeedShopSection, TabGlyph> = {
  crops: { rest: 'basket', chosen: 'basket-fill' },
  flowers: { rest: 'flower', chosen: 'flower-fill' },
  trees: { rest: 'tree', chosen: 'tree-fill' },
  // There is no bench in the icon family; a park is a bench beside a tree.
  decor: { rest: 'park', chosen: 'park-fill' },
  keepsakes: { rest: 'medal', chosen: 'medal-fill' },
  potions: { rest: 'flask', chosen: 'flask-fill' },
};

/** What each section holds, in a line under its name. */
const ABOUT: Record<SeedShopSection, TranslationKey> = {
  crops: 'garden.shop.harvestSub',
  flowers: 'garden.shop.decorationSub',
  trees: 'garden.shop.decorationSub',
  decor: 'garden.shop.decorationSub',
  keepsakes: 'garden.shop.keepsakesSub',
  potions: 'potions.foundIn',
};

export function SeedShopSheet({
  garden,
  busy,
  number,
  failed,
  onBuy,
  onGems,
  onClose,
}: {
  garden: MyGarden;
  busy: string | null;
  number: (n: number) => string;
  failed?: string | null;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
  /** The gem balance after a potion was bought here. */
  onGems: (gewher: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const memory = useSeedSection();
  const [chosen, setChosen] = useState<SeedShopSection | null>(null);
  const { isChild } = useAuth();
  const who = { days: garden.days, today: garden.today, zerBuys: garden.zerBuys, child: isChild };
  const sections = seedShopSections(who);
  const section = pickSeedSection(chosen ?? memory.remembered, sections);
  const shelf = seedShelf(section, who);
  const grid = useCardGrid();
  const scroller = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const [headHeight, setHeadHeight] = useState(0);

  const choose = (next: SeedShopSection): void => {
    setChosen(next);
    memory.remember(next);
    // The section starts at its top, under the tabs where they are pinned.
    if (scrollY.current > headHeight) scroller.current?.scrollTo({ y: headHeight, animated: false });
  };

  // A potion's card has no room to say what it does, so its section says it first.
  const about = section === 'potions' ? `${t('potions.does')}. ${t(ABOUT.potions)}` : t(ABOUT[section]);
  const orZer = garden.zerBuys && (section === 'flowers' || section === 'trees' || section === 'decor');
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
      <SheetScrollView
        ref={scroller}
        stickyHeaderIndices={[1]}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        testID="garden-seed-shop"
      >
        {/* What opens after the first week is said by the header over those kinds, so Hamo says only how things are paid for. */}
        <View style={styles.head} onLayout={(e) => setHeadHeight(e.nativeEvent.layout.height)}>
          <Keeper who="hamo">
            <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t(isChild ? 'garden.shop.paidWithChild' : 'garden.shop.paidWith')}</Text>
          </Keeper>
          {failed ? (
            <Text style={[styles.text, dir.text, { color: colors.danger }]} accessibilityRole="alert" testID="garden-shop-failed">
              {failed}
            </Text>
          ) : null}
        </View>

        {/* Pinned once the head has scrolled away, on the sheet's own fill so the cards pass under it. */}
        <View style={{ backgroundColor: colors.panel }}>
          {memory.ready ? (
            <SectionBar
              name={t('garden.shop.sections')}
              sections={sections}
              value={section}
              surface={colors.panel}
              labelOf={(s) => t(LABEL[s])}
              glyphOf={(s) => GLYPH[s]}
              onChange={choose}
              style={styles.tabs}
              testID="garden-seed-sections"
            />
          ) : (
            <SectionBarSkeleton count={sections.length} style={styles.tabs} />
          )}
        </View>

        {memory.ready ? (
          <View style={styles.section} testID={`garden-seed-${section}`}>
            <SectionHead title={t(LABEL[section])} about={orZer ? `${about} ${t('garden.shop.orZer')}` : about} />
            {section === 'potions' ? (
              <View style={[cardGrid, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
                <PotionCard gewher={garden.gewher} number={number} width={grid.card} onGems={onGems} />
              </View>
            ) : shelf.open.length > 0 ? (
              <View style={[cardGrid, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
                {shelf.open.map((key) => (
                  <SeedCard key={key} kind={key} garden={garden} busy={busy} number={number} width={grid.card} onBuy={onBuy} />
                ))}
              </View>
            ) : null}
            {shelf.locked.length > 0 ? (
              <View style={styles.locked} testID="garden-shop-locked">
                <View style={styles.lockedHeadBox}>
                  <View style={[styles.lockedHead, { backgroundColor: colors.controlTrack, flexDirection: dir.row }]}>
                    <Icon name="lock" size={16} color={colors.textSecondary} />
                    <Text style={[styles.lockedTitle, { color: colors.textPrimary }]} accessibilityRole="header">
                      {t('garden.shop.lockedTitle')}
                    </Text>
                  </View>
                  <ProgressBar
                    done={garden.days ?? 0}
                    of={GARDEN_WEEK.shop}
                    label={t('garden.shop.weekProgress', { days: number(Math.min(garden.days ?? 0, GARDEN_WEEK.shop)), total: number(GARDEN_WEEK.shop) })}
                    centred
                    testID="garden-shop-week"
                  />
                </View>
                <View style={[cardGrid, { flexDirection: dir.row }]} onLayout={grid.onLayout}>
                  {shelf.locked.map((key) => (
                    <SeedCard key={key} kind={key} garden={garden} busy={busy} number={number} width={grid.card} locked onBuy={onBuy} />
                  ))}
                </View>
              </View>
            ) : null}
            {/* Rules that hold whatever is bought, so nobody wonders whether something can die. */}
            <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.note')}</Text>
          </View>
        ) : null}
      </SheetScrollView>
    </BottomSheet>
  );
}

/** Potions for lessons as a card, bought with gems up to a full shelf; the count is the server's, read when the shop opens. */
function PotionCard({ gewher, number, width, onGems }: { gewher: number; number: (n: number) => string; width: DimensionValue; onGems: (gewher: number) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { client } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const card = useCardFrame(width);
  const [potions, setPotions] = useState<number | null>(null);
  const [buying, setBuying] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    void readPotions(client).then((n) => {
      if (live.current && n !== null) setPotions(n);
    });
    return () => {
      live.current = false;
    };
  }, [client]);

  const buy = async (): Promise<void> => {
    setBuying(true);
    setSaid(null);
    const res = await buyPotion(client);
    if (!live.current) return;
    setBuying(false);
    if (!res.ok) {
      setSaid(describeError(res.error, t));
      return;
    }
    haptic('correct');
    playSound('reward');
    setPotions(res.potions);
    onGems(res.gewher);
    setSaid(t('garden.shop.potionBought'));
  };

  const full = potions !== null && potions >= POTION_CAP;
  const short = Math.max(0, POTION_GEWHER - gewher);
  const well = wellOf(width);
  const room = artBox(well);
  return (
    <>
      <View style={card} testID="garden-shop-potion">
        <CardWell well={well}>
          <PotionFlask size={Math.min(room.width, room.height)} />
        </CardWell>
        <View style={frame.pills} pointerEvents="box-none">
          <PricePill
            icon="gem"
            amount={number(POTION_GEWHER)}
            ready={potions !== null && !full && short === 0}
            busy={buying}
            whyNot={potions === null ? null : full ? t('garden.shop.potionFull') : t('garden.shop.short', { count: number(short) })}
            accessibilityLabel={t('garden.shop.buyPotion', { price: number(POTION_GEWHER) })}
            onPress={() => void buy()}
            testID="garden-buy-potion"
          />
        </View>
        <View style={frame.words}>
          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
            {t('potions.name')}
          </Text>
          {potions !== null ? (
            <View style={frame.foot} accessible accessibilityLabel={t('garden.shop.potionHeld', { count: number(potions), most: number(POTION_CAP) })} testID="garden-potion-held">
              <View style={[styles.fact, { flexDirection: dir.row }]}>
                <Icon name="flask" size={12} color={colors.textSecondary} />
                <Text style={[styles.factText, { color: colors.textSecondary }]} numberOfLines={1}>{`${number(potions)}/${number(POTION_CAP)}`}</Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
      {said ? (
        <Text style={[styles.text, styles.said, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
          {said}
        </Text>
      ) : null}
    </>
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
/** The potion's count, as a seed card's short line is set (SeedCard.tsx). */
const META_FIT = 0.82;

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 0, gap: 0 },
  body: { paddingBottom: spacing.lg },
  head: { paddingHorizontal: GUTTER, paddingBottom: spacing.md, gap: spacing.sm },
  tabs: { marginHorizontal: GUTTER, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  section: { paddingHorizontal: GUTTER, paddingTop: spacing.md, gap: spacing.lg },
  text: { fontSize: typography.sizes.text },
  purse: { alignItems: 'center', gap: spacing.xs },
  balance: { alignItems: 'center', gap: spacing.xs, minHeight: 28, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  balanceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  // The closed kinds under a centred header pill, with the learning days so far centred under it.
  locked: { gap: spacing.lg },
  lockedHeadBox: { gap: spacing.ms },
  lockedHead: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  lockedTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  fact: { alignItems: 'center', gap: 2 },
  factText: { fontSize: fitted(typography.sizes.text, META_FIT), fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  said: { width: '100%' },
});
