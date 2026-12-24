import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../theme/Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useIsOnline } from '../net/useNetworkStatus';
import { springTo, timing } from '../theme/animate';
import { GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { duration } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { LaunchShow, launchStage } from './launch/LaunchShow';
import { LAUNCH, SPLASH_BACKGROUND } from './launch/splash';

/**
 * What you see while the app finds out who you are. It opens on exactly what the native splash showed (launch/splash.ts),
 * so nothing moves when the app takes over; then the picture drops out of the page, bees bring in the letters of the
 * name and Hevalo peeks over the hill (launch/LaunchShow). A launch that takes longer shows the loader under the words,
 * or, with no connection, says so: a launch that has to reach Hevalo waits for the connection and goes on by itself once
 * it returns. One Hevalo has not answered yet (`reaching`) says it is still trying under the loader.
 *
 * `leaving`, the app is ready behind it: the hill sinks with Hevalo, the name lifts away and `onGone` follows. Under
 * Reduce Motion nothing travels: the scene stands as it ends, and fades in and out.
 */
export function LaunchScreen({
  reaching = false,
  leaving = false,
  onSkip,
  onGone,
}: {
  reaching?: boolean;
  leaving?: boolean;
  onSkip?: () => void;
  onGone?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const online = useIsOnline();
  const { width, height } = useWindowDimensions();
  const stage = useMemo(() => launchStage(width, height), [width, height]);
  const ground = useRef(new Animated.Value(0)).current;
  const waiting = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.parallel([timing(ground, 1, duration.slow + 180, { delay: LAUNCH.groundMs }), timing(waiting, 1, duration.slow, { delay: LAUNCH.loaderMs })]);
    run.start();
    return () => run.stop();
  }, [ground, waiting]);

  useEffect(() => {
    if (!leaving) return;
    const out = timing(leave, 1, LAUNCH.leaveMs, { easing: Easing.in(Easing.quad) });
    out.start(({ finished }) => finished && onGone?.());
    return () => out.stop();
  }, [leaving, leave, onGone]);

  const page = { opacity: leave.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0] }) };
  const sink = reduce ? page : { ...page, transform: [{ translateY: leave.interpolate({ inputRange: [0, 1], outputRange: [0, stage.height * 0.12] }) }] };

  return (
    <View style={StyleSheet.absoluteFill} testID="launch">
      <Animated.View style={[StyleSheet.absoluteFill, page, { backgroundColor: SPLASH_BACKGROUND[colors.scheme] }]} testID="launch-first-frame">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: ground }]} testID="launch-ground">
          <GradientBackground />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, sink]}>
        <Animated.View style={[StyleSheet.absoluteFill, reduce ? { opacity: ground } : null]}>
          <LaunchShow stage={stage} still={reduce} />
        </Animated.View>
        <Animated.View style={[styles.waiting, { top: stage.line + stage.size * 0.9, opacity: waiting }]} pointerEvents="none">
          {leaving ? null : online ? (
            <View style={styles.loader} testID="launch-loader">
              <Loading size="large" />
              {reaching ? (
                <Text style={[styles.line, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID="launch-reaching">
                  {t('net.reaching')}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.offline} accessibilityLiveRegion="polite" testID="launch-offline">
              <Text style={[styles.line, styles.strong, { color: colors.textPrimary }]}>{t('net.offline.title')}</Text>
              <Text style={[styles.line, { color: colors.textSecondary }]}>{t('net.offline.body')}</Text>
            </View>
          )}
        </Animated.View>
      </Animated.View>
      {/* A touch anywhere goes straight to the app once it is ready. */}
      {onSkip && !leaving ? <Pressable style={StyleSheet.absoluteFill} onPressIn={onSkip} accessible={false} importantForAccessibility="no" testID="launch-skip" /> : null}
    </View>
  );
}

/**
 * The app arriving, once it knows where it is going: whatever follows the launch (intro, sign-in or tabs) fades and
 * scales up through it on the standard spring, rather than cutting in between two frames.
 *
 * Behind it while it is still faint is the launch's own colour, not the window's, which would flash white or black for
 * a frame.
 */
export function Entrance({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      enter.setValue(1);
      return;
    }
    const settle = springTo(enter, 1, 'standard');
    settle.start();
    return () => settle.stop();
  }, [enter, reduceMotion]);

  return (
    <View style={[styles.fill, { backgroundColor: SPLASH_BACKGROUND[colors.scheme] }]} testID="entrance-ground">
      <Animated.View
        style={[
          styles.fill,
          {
            opacity: enter,
            transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
          },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  waiting: { position: 'absolute', left: spacing.xl, right: spacing.xl, alignItems: 'center' },
  loader: { alignItems: 'center', gap: spacing.md },
  offline: { alignItems: 'center', gap: spacing.xs },
  line: { fontSize: typography.sizes.text, textAlign: 'center' },
  strong: { fontWeight: typography.weights.semibold },
});
