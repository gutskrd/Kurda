import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../theme/Text';
import { PLUS_STYLE, PLUS_TAG_SKU, shopItemDescription, type ProfileWordTag } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/**
 * A word tag worn by the name (shared shop-tags.ts), as the website draws it: the Kurmancî word in the page's ink on its
 * own quiet ground, never a colour of its own, with the kilim's diamond before it, in the badge bar's box (BadgeRow.tsx).
 * A screen reader hears the word and what it means in the reader's language. The members' Hevalo+ tag is the one tag
 * in gold, Hevalo+'s own (`PLUS_STYLE`), with a crown for the diamond, since only a member wears it.
 */
export function TagPill({
  tag,
  solid = false,
  style,
}: {
  tag: Pick<ProfileWordTag, 'label' | 'meaning'> & { sku?: string };
  /** On a picture, where the pill needs a ground of its own to be read. */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const meaning = shopItemDescription({ name: tag.label, description: tag.meaning }, locale);
  const label = meaning ? t('tag.withMeaning', { word: tag.label, meaning }) : tag.label;
  if (tag.sku === PLUS_TAG_SKU) {
    const plus = PLUS_STYLE[scheme];
    return (
      <View style={[styles.pill, styles.plus, { borderColor: plus.edge }, style]} accessible accessibilityLabel={label}>
        <LinearGradient colors={plus.fill} style={StyleSheet.absoluteFill} />
        <Icon name="crown" size={14} color={plus.ink} weight="bold" />
        <Text style={[styles.word, { color: plus.ink }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {tag.label}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={[styles.pill, { borderColor: colors.separator, backgroundColor: solid ? colors.background : colors.surfaceRaised }, style]}
      accessible
      accessibilityLabel={label}
    >
      <View style={[styles.mark, { borderColor: colors.textPrimary }]} />
      <Text style={[styles.word, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox} accessibilityLanguage="ku">
        {tag.label}
      </Text>
    </View>
  );
}

/** The pill's diamond alone, where the word is written beside it; the members' tag by its gold and crown. */
export function TagMark({ sku }: { sku?: string }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  if (sku === PLUS_TAG_SKU) {
    const plus = PLUS_STYLE[scheme];
    return (
      <View style={[styles.pill, styles.markOnly, styles.plus, { borderColor: plus.edge }]}>
        <LinearGradient colors={plus.fill} style={StyleSheet.absoluteFill} />
        <Icon name="crown" size={14} color={plus.ink} weight="bold" />
      </View>
    );
  }
  return (
    <View style={[styles.pill, styles.markOnly, { borderColor: colors.separator, backgroundColor: colors.surfaceRaised }]}>
      <View style={[styles.mark, { borderColor: colors.textPrimary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs + 2,
    maxWidth: '100%',
    height: 36,
    paddingStart: spacing.sm + 2,
    paddingEnd: spacing.sm + 4,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  markOnly: { paddingStart: spacing.md, paddingEnd: spacing.md },
  plus: { overflow: 'hidden', borderWidth: 1.5 },
  mark: { width: 7, height: 7, borderWidth: 1.5, borderRadius: radii.none, transform: [{ rotate: '45deg' }], opacity: 0.7 },
  word: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
