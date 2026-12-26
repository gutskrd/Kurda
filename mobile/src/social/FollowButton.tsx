import { StyleSheet } from 'react-native';
import { doesFollow } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { followLabel } from './format';
import type { Followed, Following } from './useFollow';

/**
 * The button at the end of somebody's row: filled while there is somebody to follow, quiet once you do, when a tap stops
 * it again. Nothing for yourself.
 */
export function FollowButton({ person, following }: { person: Followed; following: Following }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const status = following.standing(person);
  const key = followLabel(status, true);
  if (!key) return null;
  const done = doesFollow(status);
  const ink = done ? colors.textPrimary : colors.textOnPrimary;
  return (
    <PressableScale
      onPress={() => (done ? following.stop(person) : following.follow(person))}
      accessibilityRole="button"
      accessibilityLabel={`${t(key)}, ${person.name}`}
      testID={`follow-${person.userId}`}
      style={[styles.button, { flexDirection: dir.row, backgroundColor: done ? colors.controlTrack : colors.primary }]}
    >
      {/* What there is to do has a picture; what is done says so in a word, and leaves the name its room. */}
      {done ? null : <Icon name="user-plus" size={20} color={ink} />}
      <Text style={[styles.word, { color: ink }]} numberOfLines={1}>
        {t(key)}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  word: { fontWeight: typography.weights.semibold, fontSize: typography.sizes.text },
});
