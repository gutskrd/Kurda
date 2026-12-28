import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** "Personal best!" with its cup, on the gold of what is earned: how every game played alone says a round beat the player's own best. */
export function PersonalBest({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.best, { flexDirection: dir.row, backgroundColor: colors.gold }, style]}>
      <Icon name="trophy" size={16} color={colors.textOnGold} grows />
      <Text style={[styles.text, { color: colors.textOnGold }]}>{t('games.race.personalBest')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  best: { alignItems: 'center', alignSelf: 'center', gap: spacing.xs, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
