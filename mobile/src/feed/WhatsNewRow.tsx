import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Animated, StyleSheet, View } from 'react-native';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { useStartPost } from '../composer/PostChooser';
import { WHATS_NEW } from '../composer/whatsNew';
import { useI18n } from '../i18n/I18nContext';
import { useParentalOff } from '../parental/supervision';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { timing } from '../theme/animate';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';

/** How long each idea stays before the next rolls in. */
export const ROLL_MS = 4000;
/** How long one idea takes to give way to the next. */
const TURN_MS = 300;
const FACE = 40;

/**
 * The wall's way into a new post for someone who may write one: their face and name over a grey line that rolls through
 * a few ideas of what to write, every few seconds while the wall is in front. Tapping it opens the composer asking what
 * the line asked then. Under Reduce Motion the line stays on its first idea.
 */
export function WhatsNewRow(): React.JSX.Element | null {
  const { user } = useAuth();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const start = useStartPost();
  const [turn, setTurn] = useState(0);

  // Ideas roll only while the wall is in front, and start again from where they were when it returns.
  useFocusEffect(
    useCallback(() => {
      if (reduce) return;
      const timer = setInterval(() => setTurn((n) => (n + 1) % WHATS_NEW.length), ROLL_MS);
      return () => clearInterval(timer);
    }, [reduce]),
  );

  if (!user || user.guest || held || postsOff) return null;
  const now = reduce ? 0 : turn;
  const name = user.displayName || user.username;
  return (
    <Pressable
      onPress={() => start(WHATS_NEW[now])}
      accessibilityRole="button"
      accessibilityLabel={t('post.open')}
      testID="whats-new"
      style={({ pressed }) => [styles.row, { flexDirection: dir.row, borderBottomColor: colors.separator }, pressed && heldDim]}
    >
      {/* The button says what it does; the face, the name and the rolling ideas are not read out one by one. */}
      <View {...decorative()} aria-hidden>
        <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
      </View>
      <View style={styles.words} {...decorative()} aria-hidden>
        <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        <RollingLine index={now} still={reduce} />
      </View>
    </Pressable>
  );
}

/** One idea on its line; a new one rises in from below as the last slides up and fades. */
function RollingLine({ index, still }: { index: number; still: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const progress = useRef(new Animated.Value(1)).current;
  const shown = useRef(index);
  const [leaving, setLeaving] = useState<number | null>(null);
  // How far an idea travels: its own line's height, at whatever size the reader's text is.
  const [line, setLine] = useState(22);

  useEffect(() => {
    if (shown.current === index) return;
    const was = shown.current;
    shown.current = index;
    if (still) return setLeaving(null);
    setLeaving(was);
    progress.setValue(0);
    const run = timing(progress, 1, TURN_MS);
    run.start(({ finished }) => finished && setLeaving(null));
    return () => run.stop();
  }, [index, still, progress]);

  const style = [styles.prompt, dir.text, { color: colors.textSecondary }];
  const out = { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -line] }) }] };
  const into = { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [line, 0] }) }] };
  // The showing idea sets the line's height and the leaving one lies over it, so a rolling idea never moves the wall.
  return (
    <View style={styles.line} onLayout={(e) => setLine(e.nativeEvent.layout.height || 22)}>
      {leaving !== null ? (
        <Animated.View style={[StyleSheet.absoluteFill, out]}>
          <Text style={style} numberOfLines={1}>
            {t(WHATS_NEW[leaving]!)}
          </Text>
        </Animated.View>
      ) : null}
      <Animated.View style={leaving !== null ? into : null}>
        <Text style={style} numberOfLines={1} testID="whats-new-prompt">
          {t(WHATS_NEW[index]!)}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: layout.gutter,
    paddingVertical: spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing.sm,
  },
  words: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { overflow: 'hidden' },
  prompt: { fontSize: typography.sizes.text },
});
