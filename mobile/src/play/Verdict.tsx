import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { springTo, timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { useAnimated } from '../theme/useAnimated';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';

/**
 * How a game ended for you, at the top of its scoreboard: the words as a heading, with a gold trophy icon above
 * them when you won. The icon is drawn rather than an emoji in the text, so it uses the app's colours and screen
 * readers hear only the words. A game that ends here (`live`) is heard once: a win or a new best (`best`) with the
 * reward chime, a celebrating buzz and the trophy springing in (fading in under Reduce Motion), any other end with the
 * quiet notes of a round over. A result opened later stands still and silent.
 */
export function Verdict({ won, live, best = false, children }: { won: boolean; live: boolean; best?: boolean; children: string }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const shown = useAnimated(won && live ? 0 : 1);
  const felt = useRef(false);
  useEffect(() => {
    if (!live || felt.current) return;
    felt.current = true;
    if (!won && !best) {
      playSound('round');
      return;
    }
    haptic('celebrate');
    playSound('reward');
    if (!won) return;
    shown.setValue(0);
    const run = reduce ? timing(shown, 1, duration.base) : springTo(shown, 1, 'bouncy');
    run.start();
    return () => run.stop();
  }, [won, live, best, reduce, shown]);
  const scale = reduce ? 1 : shown.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  return (
    <View style={styles.verdict}>
      {won ? (
        <Animated.View style={{ opacity: shown, transform: [{ scale }] }} testID="verdict-trophy">
          <Icon name="trophy" size={TROPHY} color={colors.goldText} />
        </Animated.View>
      ) : null}
      <Text accessibilityRole="header" style={[styles.words, { color: colors.primary }]}>
        {children}
      </Text>
    </View>
  );
}

const TROPHY = 36;

const styles = StyleSheet.create({
  verdict: { alignItems: 'center', gap: spacing.xs },
  words: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
});
