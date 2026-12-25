/**
 * A postcard of the garden: its painted picture on card with a white edge, and, opened, what it shows with the Kurdish word
 * for it over it as the sheet's title.
 */
import { Image, StyleSheet, View } from 'react-native';
import type { GardenPostcard } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { AsButton, type Go } from './AskCard';
import { GARDEN_CARD_FILES } from './cardFiles';
import { cardNamed, cardText } from './names';

/** The card's own colour, the same by day and by night, as paper is. */
const CARD_STOCK = '#f2e8d3';
/** How wide a card is for its height, as they are painted. */
export const CARD_SHAPE = 3 / 2;

export function CardPicture({ card, edge }: { card: GardenPostcard; edge: number }): React.JSX.Element {
  return (
    <View style={[styles.card, { padding: edge }]}>
      <View style={styles.frame}>
        <Image source={GARDEN_CARD_FILES[card]} style={styles.picture} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
    </View>
  );
}

export function PostcardView({ card, go = null }: { card: GardenPostcard; go?: Go | null }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { meaning } = cardNamed(t, card);
  return (
    <View style={styles.view} testID={`garden-postcard-${card}`}>
      <CardPicture card={card} edge={spacing.sm} />
      <View style={styles.words}>
        {meaning ? <Text style={[styles.line, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        <Text style={[styles.line, { color: colors.textPrimary }]}>{cardText(t, card)}</Text>
      </View>
      {go ? <AsButton go={go} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  view: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  card: { backgroundColor: CARD_STOCK, borderRadius: radii.sm },
  frame: { aspectRatio: CARD_SHAPE, borderRadius: radii.xs, overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  words: { alignItems: 'center', gap: spacing.xs, alignSelf: 'center', maxWidth: 340 },
  line: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center' },
});
