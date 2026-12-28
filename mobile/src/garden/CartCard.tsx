import { Image, StyleSheet, View } from 'react-native';
import { cartBrings, cartGoal, gardenCartCard, grownPictureOf, wantHow, wantPictureOf, type GardenAsking, type GardenCart, type GardenThingView } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { AsButton, PictureRow, type Go } from './AskCard';
import { ProgressBar } from './GardenGoals';
import { cartNamed, kindNamed, wantNamed } from './names';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** How tall the cart is drawn, how pale what is still to be loaded is, and how large the present is. */
const TALL = 132;
const WISHED = 0.42;
const PRESENT = 56;

/** The village's cart on a sheet of its own: painted large, what the village would like, what it brings back, and one button for what can be done now. */
export function CartCard({
  cart,
  asking,
  things,
  go,
  number,
}: {
  cart: GardenCart;
  asking: GardenAsking;
  things: readonly GardenThingView[];
  go: Go;
  number: (n: number) => string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const card = gardenCartCard(cart);
  const k = TALL / card.height;
  const { gewher } = cartBrings(cart);
  const goal = cartGoal(cart);
  const { meaning } = cartNamed(t);
  const well = [styles.well, { backgroundColor: colors.surfaceRaised }];
  return (
    <View style={styles.card} testID="garden-cart-card">
      <View style={styles.middle}>
        <View style={{ width: card.width * k, height: TALL }} {...decorative()}>
          {card.parts.map(({ picture, box, wished }) => (
            <Image
              key={picture}
              source={GARDEN_PICTURE_FILES[picture]}
              style={{ position: 'absolute', left: box.left * k, top: box.top * k, width: box.width * k, height: box.height * k, opacity: wished ? WISHED : 1 }}
              accessibilityIgnoresInvertColors
            />
          ))}
        </View>
        {meaning ? <Text style={[styles.line, styles.centred, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        <Text style={[styles.title, styles.centred, { color: colors.textPrimary }]}>{t('garden.cart.about')}</Text>
      </View>
      {cart.wants.map((want) => {
        const how = wantHow({ things, asking }, { given: cart.loaded }, want);
        const wait = how === 'lesson' ? t('garden.ask.lesson') : how === 'grow' ? t('garden.ask.grow') : null;
        return <PictureRow key={want} picture={wantPictureOf(want)} named={wantNamed(t, want)} wait={wait} there={how === 'given'} testID={`garden-cart-want-${want}`} />;
      })}
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.cart.brings')}
      </Text>
      <View style={[styles.row, { flexDirection: dir.row }]} accessible accessibilityLabel={t('garden.gems', { count: number(gewher) })} testID="garden-cart-gems">
        <View style={well}>
          <Icon name="gem" size={32} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{number(gewher)}</Text>
      </View>
      {goal ? (
        <View style={[styles.row, { flexDirection: dir.row }]} testID={`garden-cart-goal-${goal.keepsake}`}>
          <View style={well} {...decorative()}>
            <Image source={GARDEN_PICTURE_FILES[grownPictureOf(goal.keepsake)]} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
          <View style={styles.grow}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{kindNamed(t, goal.keepsake).name}</Text>
            <ProgressBar done={goal.done} of={goal.of} label={t('garden.cart.goal', { done: number(goal.done), of: number(goal.of) })} testID="garden-cart-carts" />
          </View>
        </View>
      ) : null}
      <AsButton go={go} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.ms, paddingBottom: spacing.sm },
  middle: { alignItems: 'center', gap: spacing.xs },
  centred: { textAlign: 'center' },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  row: { alignItems: 'center', gap: spacing.ms },
  grow: { flex: 1, gap: spacing.xs },
  well: { width: PRESENT + spacing.sm, height: PRESENT + spacing.sm, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  art: { width: PRESENT, height: PRESENT },
});
