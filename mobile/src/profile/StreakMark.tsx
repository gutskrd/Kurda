import { StyleSheet, View } from 'react-native';
import { fireLevel } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Fire } from '../theme/Fire';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** Somebody's streak in the lines under their name: its fire, as big as the streak has grown it, and the days. */
export function StreakMark({ days, onPress }: { days: number; onPress?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const count = formatNumber(days, locale);
  const spoken = `${t('profile.stat.streak')}, ${t(days === 1 ? 'profile.stat.streakDay' : 'profile.stat.streakDays', { count })}`;
  const mark = (
    <>
      <Fire size={18} level={fireLevel(days)} />
      <Text style={[styles.days, { color: colors.textPrimary }]}>{count}</Text>
    </>
  );
  if (!onPress) {
    return (
      <View style={[styles.mark, { flexDirection: dir.row }]} accessible accessibilityLabel={spoken} testID="profile-streak">
        {mark}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      reachSize={{ height: 24 }}
      style={({ pressed }) => [styles.mark, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
      testID="profile-streak"
    >
      {mark}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', gap: spacing.xs },
  days: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
