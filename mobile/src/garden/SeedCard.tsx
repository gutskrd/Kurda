import { Image, StyleSheet, View, type DimensionValue } from 'react-native';
import { GARDEN_KINDS, GARDEN_MOST, grownPictureOf, zerPriceOf, type GardenKey, type GardenPay, type KeepsakeKey, type MyGarden } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { CardWell, artBox, frame, useCardFrame, wellOf } from '../shop/CardFrame';
import { PricePill } from '../shop/PricePill';
import { RisesForBubble } from '../theme/WhyBubble';
import { Icon, type IconName } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindAbout, kindLabel, kindNamed } from './names';

/**
 * One kind on Hamo's stall as a card, drawn as the Shop's are (shop/CardFrame.tsx): its picture with one price on its
 * bottom edge, which buys it, then its name and meaning, and one short line of what matters, each with its glyph: the
 * gems a crop brings, or the water a flower or tree needs, and how many the garden has of the most it holds. Where an
 * adult may pay in Zêr, the pill is the Zêr and the gems are a line at the foot. A keepsake shows a medal that says
 * what earns it; a kind still closed in the first week shows a lock, and reads as one thing to a screen reader.
 */

/** What earns each keepsake, said plainly. */
const EARNED_BY: Record<KeepsakeKey, TranslationKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
  kani: 'garden.keepsake.circle',
  pir: 'garden.keepsake.circle',
  colan: 'garden.keepsake.circle',
  kepir: 'garden.keepsake.circle',
  tevn: 'garden.keepsake.circle',
  kevokxane: 'garden.keepsake.circle',
  koz: 'garden.keepsake.circle',
  kela: 'garden.keepsake.circle',
};

export function SeedCard({
  kind: key,
  garden,
  busy,
  number,
  width,
  locked = false,
  onBuy,
}: {
  kind: GardenKey;
  garden: MyGarden;
  busy: string | null;
  number: (n: number) => string;
  width: DimensionValue;
  /** Shown but not sold until the first week of learning is done. */
  locked?: boolean;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
}): React.JSX.Element {
  const { t, digits } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const card = useCardFrame(width);
  const well = wellOf(width);
  const room = artBox(well);
  const kind = GARDEN_KINDS[key];
  const named = kindNamed(t, key);
  const keepsake = kind.family === 'keepsake';
  // Standing or in the shed, as the server counts them.
  const owned = garden.things.filter((x) => x.kind === key).length;
  const most = GARDEN_MOST[key];
  const enough = owned >= most;
  const inGems = kind.currency === 'gewher';
  const short = Math.max(0, kind.price - (inGems ? garden.gewher : garden.zer));
  const inZer = garden.zerBuys ? zerPriceOf(key) : null;
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);

  const gemPrice = (look: 'pill' | 'line'): React.JSX.Element => (
    <PricePill
      look={look}
      icon="gem"
      amount={number(kind.price)}
      ready={short === 0 && !enough}
      busy={busy === `buy:${key}`}
      // Gems are never bought: when they are short, the way to more is learning.
      whyNot={enough ? t('garden.shop.enough') : t('gems.short', { count: number(short) })}
      accessibilityLabel={t('garden.shop.buyNamedGems', { name: named.name, price: number(kind.price) })}
      onPress={() => onBuy(key, 'gewher')}
      testID={`garden-buy-${key}`}
    />
  );
  // One pill fits a narrow card: the Zêr where an adult may pay so (a rare tree costs Zêr alone), else the gems.
  const pill = locked ? (
    <PricePill icon="lock" ready={false} accessibilityLabel={t('garden.shop.locked')} />
  ) : keepsake ? (
    // Never sold: pressed, it says what earns it.
    <PricePill
      icon={owned > 0 ? 'check' : 'medal'}
      ready={false}
      whyNot={t(EARNED_BY[key as KeepsakeKey])}
      accessibilityLabel={owned > 0 ? t('garden.keepsake.held') : t('garden.keepsake.earn')}
      testID={`garden-keepsake-${key}`}
    />
  ) : !inGems ? (
    <PricePill
      icon="coin"
      amount={number(kind.price)}
      ready={short === 0 && !enough}
      busy={busy === `buy:${key}`}
      whyNot={enough ? t('garden.shop.enough') : t('garden.shop.shortZer', { count: number(short) })}
      accessibilityLabel={t('garden.shop.buyNamedZer', { name: named.name, price: number(kind.price) })}
      onPress={() => onBuy(key, 'zer')}
      testID={`garden-buy-${key}`}
    />
  ) : inZer !== null ? (
    <PricePill
      icon="coin"
      amount={number(inZer)}
      ready={zerShort === 0 && !enough}
      busy={busy === `buy:${key}:zer`}
      whyNot={enough ? t('garden.shop.enough') : t('garden.shop.shortZer', { count: number(zerShort) })}
      accessibilityLabel={t('garden.shop.buyNamedZer', { name: named.name, price: number(inZer) })}
      onPress={() => onBuy(key, 'zer')}
      testID={`garden-buy-${key}-zer`}
    />
  ) : (
    gemPrice('pill')
  );

  // The short line's parts, each a glyph and a number, with the whole sentences for a screen reader.
  const brings = kind.yields > 0 && !keepsake;
  const needs = !brings && kind.drops > 0 && !keepsake;
  const said = [
    brings ? t('garden.daily.chip', { count: number(kind.yields) }) : needs ? t('garden.shop.drops', { count: number(kind.drops) }) : null,
    // A thing for the garden is told by its description here, which the card has no room to show.
    !keepsake && !brings && !needs ? kindAbout(t, key) : null,
    keepsake ? null : t('garden.shop.owned', { count: number(owned), most: number(most) }),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <RisesForBubble
      style={card}
      testID={locked ? `garden-locked-${key}` : `garden-shop-${key}`}
      // A closed card is one thing to a screen reader: what it is and when it opens.
      accessible={locked}
      accessibilityLabel={locked ? `${kindLabel(t, key)}, ${t('garden.shop.locked')}` : undefined}
    >
      <CardWell well={well}>
        <Image
          source={pictureOf(grownPictureOf(key))}
          style={[{ width: Math.min(room.width, room.height), height: Math.min(room.width, room.height) }, locked && styles.closed]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </CardWell>
      <View style={frame.pills} pointerEvents="box-none">
        {pill}
      </View>
      <View style={frame.words} pointerEvents="box-none">
        <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
          {named.name}
        </Text>
        {named.meaning ? (
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {named.meaning}
          </Text>
        ) : null}
        <View style={frame.foot} pointerEvents="box-none">
          {keepsake ? null : (
            <View style={[styles.meta, { flexDirection: dir.row }]} accessible accessibilityLabel={said} testID={`garden-meta-${key}`}>
              {brings ? <Fact icon="gem" words={digits(`+${number(kind.yields)}`)} /> : needs ? <Fact icon="water" words={number(kind.drops)} /> : null}
              <Fact icon="plant" words={`${number(owned)}/${number(most)}`} strong={enough} testID={`garden-owned-${key}`} />
            </View>
          )}
          {!locked && !keepsake && inGems && inZer !== null ? gemPrice('line') : null}
        </View>
      </View>
    </RisesForBubble>
  );
}

/** One part of a card's short line: a small glyph and a number, on one line. */
function Fact({ icon, words, strong = false, testID }: { icon: IconName; words: string; strong?: boolean; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.fact, { flexDirection: dir.row }]}>
      <Icon name={icon} size={GLYPH} color={colors.textSecondary} />
      <Text style={[styles.factText, { color: strong ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1} testID={testID}>
        {words}
      </Text>
    </View>
  );
}

const GLYPH = 12;
/** The short line, one of the two sizes shrunk so two parts fit a third of a phone (tokens.ts `fitted`). */
const META_FIT = 0.82;

const styles = StyleSheet.create({
  closed: { opacity: 0.45 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  // A number cut short says nothing, so on a narrow card the second part moves under the first instead of shrinking.
  meta: { alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 2 },
  fact: { alignItems: 'center', gap: 2 },
  factText: { fontSize: fitted(typography.sizes.text, META_FIT), fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
