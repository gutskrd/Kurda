import { StyleSheet } from 'react-native';
import { doesFollow, hasAsked } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { followLabel } from './format';
import { ROOMY_ROW } from './PersonRow';
import type { Followed, Following } from './useFollow';

/**
 * The button at the end of somebody's row: filled while there is somebody to follow, quiet once you do or have asked a
 * private account to, when a tap stops it again. Nothing for yourself.
 */
export function FollowButton({ person, following }: { person: Followed; following: Following }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const roomy = usePageWidth() >= ROOMY_ROW;
  const status = following.standing(person);
  const key = followLabel(status, true);
  if (!key) return null;
  const done = doesFollow(status) || hasAsked(status);
  const ink = done ? colors.textPrimary : colors.textOnPrimary;
  return (
    <PressableScale
      onPress={() => (done ? following.stop(person) : following.follow(person))}
      accessibilityRole="button"
      accessibilityLabel={`${t(key)}, ${person.name}`}
      testID={`follow-${person.userId}`}
      style={[styles.button, !roomy && styles.snug, { flexDirection: dir.row, backgroundColor: done ? colors.controlTrack : colors.primary }]}
    >
      {/* What there is to do has a picture where the name keeps its room beside it; what is done says so in a word. */}
      {done || !roomy ? null : <Icon name="user-plus" size={20} color={ink} grows />}
      <Text style={[styles.word, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
        {t(key)}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  snug: { paddingHorizontal: spacing.ms },
  word: { fontWeight: typography.weights.semibold, fontSize: typography.sizes.text },
});
