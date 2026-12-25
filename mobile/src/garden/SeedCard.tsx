import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { GARDEN_KINDS, grownPictureOf, pictureBox, zerPriceOf, type GardenKey, type GardenPay, type MyGarden } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { RisesForBubble, WhyBubble } from '../theme/WhyBubble';
import { pictureOf } from './GardenScene';
import { kindLabel, kindNamed } from './names';
import { isEnough, shortOf } from './stalls';

/**
 * One kind on Hamo's stall: its picture, its name, and one number, its price. The whole card is the
 * button, and takes the thing to the hill to choose its square. What the gems do not cover yet keeps its full colours
 * and says when pressed how many more it takes; the one they reach next shows how far they are in a ring. A tick on the
 * picture marks what the garden already has. A kind that opens after the first week is its own shape in shadow.
 */
export function SeedCard({
  kind: key,
  garden,
  number,
  width,
  next = false,
  soon = false,
  noRoom,
  onChoose,
}: {
  kind: GardenKey;
  garden: MyGarden;
  number: (n: number) => string;
  width: number;
  /** The kind the gems reach next. */
  next?: boolean;
  /** Shown but not sold until the first week of learning is done. */
  soon?: boolean;
  /** Why nothing can be set down, while no open square is free. */
  noRoom: string | null;
  onChoose: (kind: GardenKey, pay: GardenPay) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [asked, setAsked] = useState(0);
  const kind = GARDEN_KINDS[key];
  const named = kindNamed(t, key);
  const inGems = kind.currency === 'gewher';
  const has = !soon && garden.things.some((x) => x.kind === key);
  const enough = isEnough(key, garden);
  const short = shortOf(key, garden);
  // An adult whose Zêr covers it may go on: the hill offers both ways to pay, and nothing is paid before a square is chosen.
  const inZer = garden.zerBuys ? zerPriceOf(key) : null;
  const otherWay = inZer !== null && garden.zer >= inZer;
  const whyNot = soon
    ? t('garden.shop.locked')
    : enough
      ? t('garden.shop.enough')
      : short > 0 && !otherWay
        ? inGems
          ? t('gems.short', { count: number(short) })
          : t('garden.shop.shortZer', { count: number(short) })
        : noRoom;
  const ready = short === 0 && !enough && !soon;
  const side = Math.round(width * PICTURE);
  const picture = grownPictureOf(key);
  const box = pictureBox(picture, 0, 0);
  const fit = side / Math.max(box.width, box.height);
  const price = number(kind.price);
  return (
    <RisesForBubble style={{ width }} testID={soon ? `garden-soon-${key}` : `garden-shop-${key}`}>
      <PressableScale
        onPress={() => {
          if (whyNot) {
            setAsked((n) => n + 1);
            return;
          }
          haptic('select');
          onChoose(key, inGems ? 'gewher' : 'zer');
        }}
        accessibilityRole="button"
        accessibilityLabel={
          soon
            ? `${kindLabel(t, key)}, ${t('garden.shop.locked')}`
            : enough
              ? kindLabel(t, key)
              : t(inGems ? 'garden.shop.buyNamedGems' : 'garden.shop.buyNamedZer', { name: named.name, price })
        }
        accessibilityHint={whyNot && !soon ? whyNot : undefined}
        accessibilityState={{ disabled: whyNot !== null }}
        style={styles.card}
        testID={`garden-buy-${key}`}
      >
        <View style={[styles.stand, { width: side, height: side }]}>
          <Image
            source={pictureOf(picture)}
            // Standing on the same line as its neighbour, whatever its height.
            style={[styles.picture, { width: box.width * fit, height: box.height * fit }, soon ? styles.shape : null]}
            tintColor={soon ? colors.textSecondary : undefined}
            accessibilityIgnoresInvertColors
          />
          {has ? (
            <View style={[styles.tick, dir.rtl ? styles.tickLeft : styles.tickRight, { backgroundColor: colors.accent, borderColor: colors.panel }]} testID={`garden-owned-${key}`}>
              <Icon name="check" size={14} weight="bold" color={colors.textOnAccent} />
            </View>
          ) : null}
        </View>
        {/* Why it cannot be had yet is said over the picture, by the finger that asked. */}
        <View style={styles.naming}>
          <Text style={[styles.name, { color: soon ? colors.textSecondary : colors.textPrimary }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.page}>
            {named.name}
          </Text>
          {whyNot ? <WhyBubble text={whyNot} shown={asked} /> : null}
        </View>
        {named.meaning ? (
          <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={fontScaleCap.page}>
            {named.meaning}
          </Text>
        ) : null}
        {enough || soon ? null : (
          <View style={[styles.price, { flexDirection: dir.row, backgroundColor: ready ? colors.accentSoft : 'transparent' }]} testID={`garden-price-${key}`}>
            {next ? <NearRing share={1 - short / kind.price} testID={`garden-near-${key}`} /> : <Icon name={inGems ? 'gem' : 'coin'} size={GEM} />}
            <Text style={[styles.amount, { color: ready ? colors.accentText : colors.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {price}
            </Text>
          </View>
        )}
      </PressableScale>
    </RisesForBubble>
  );
}

/** The gem inside a ring that fills as the gems come near its price. */
function NearRing({ share, testID }: { share: number; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const r = (RING - RING_LINE) / 2;
  const round = 2 * Math.PI * r;
  return (
    <View style={styles.ring} testID={testID}>
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.controlTrack} strokeWidth={RING_LINE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          stroke={colors.accent}
          strokeWidth={RING_LINE}
          fill="none"
          strokeDasharray={`${share * round} ${round}`}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <Icon name="gem" size={GEM} />
    </View>
  );
}

/** The picture's share of its card's width. */
const PICTURE = 0.84;
const GEM = 18;
const RING = 32;
const RING_LINE = 3;

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: 2 },
  stand: { alignItems: 'center', justifyContent: 'flex-end' },
  picture: { flexShrink: 0 },
  shape: { opacity: 0.45 },
  tick: { position: 'absolute', top: 4, width: 26, height: 26, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tickLeft: { left: 0 },
  tickRight: { right: 0 },
  naming: { marginTop: spacing.xs },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  meaning: { fontSize: typography.sizes.text, textAlign: 'center' },
  price: { marginTop: spacing.xs, minHeight: 32, paddingHorizontal: spacing.ms, borderRadius: radii.pill, alignItems: 'center', gap: spacing.xs },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  amount: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
