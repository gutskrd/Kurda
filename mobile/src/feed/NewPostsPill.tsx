import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { floating } from '../theme/floating';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/**
 * Over the top of a list read further down, says that new posts have come and wait above; a tap brings them on and
 * goes up to them. It slides down into view and back up out of it; under Reduce Motion it simply appears and goes.
 */
export function NewPostsPill({ count, onPress }: { count: number; onPress: () => void }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const showing = count > 0;
  // Still drawn while it slides away.
  const [drawn, setDrawn] = useState(showing);
  const shown = useAnimated(showing ? 1 : 0);

  useEffect(() => {
    if (showing) setDrawn(true);
    if (reduce) {
      shown.setValue(showing ? 1 : 0);
      if (!showing) setDrawn(false);
      return;
    }
    const run = timing(shown, showing ? 1 : 0, duration.base);
    run.start(({ finished }) => {
      if (finished && !showing) setDrawn(false);
    });
    return () => run.stop();
  }, [showing, reduce, shown]);

  if (!drawn && !showing) return null;
  const slide = shown.interpolate({ inputRange: [0, 1], outputRange: [-spacing.md, 0] });
  return (
    <Animated.View pointerEvents={showing ? 'box-none' : 'none'} style={[styles.place, { opacity: shown, transform: [{ translateY: slide }] }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('feed.newPosts')}
        accessibilityLiveRegion="polite"
        reach="open"
        testID="new-posts"
        style={({ pressed }) => [
          styles.pill,
          floating.control,
          { flexDirection: dir.row, backgroundColor: colors.accent, shadowColor: colors.softShadow },
          pressed && heldDim,
        ]}
      >
        <Icon name="move-up" size={16} color={colors.textOnAccent} grows />
        <Text style={[styles.label, { color: colors.textOnAccent }]} numberOfLines={1}>
          {t('feed.newPosts')}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** The pill: drawn shorter than a fingertip; its reach makes up the rest. */
const PILL = 36;

const styles = StyleSheet.create({
  place: { position: 'absolute', top: spacing.sm, left: 0, right: 0, alignItems: 'center' },
  pill: { alignItems: 'center', gap: spacing.xs + 2, minHeight: PILL, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
