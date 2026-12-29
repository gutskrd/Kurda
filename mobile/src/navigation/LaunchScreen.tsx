import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useIsOnline } from '../net/useNetworkStatus';
import { timing } from '../theme/animate';
import { GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { useDayLogo } from '../theme/dayLogo';
import { duration } from '../theme/motion';
import { usePageWidth } from '../theme/pageWidth';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, spacing, typography } from '../theme/tokens';
import { LaunchOrchard, noteTop, orchardPage } from './launch/LaunchOrchard';
import { LAUNCH, SPLASH_BACKGROUND } from './launch/splash';
import type { LaunchPhase } from './launch/useLaunch';

/**
 * What you see as the app opens, over the app that starts behind it (launch/useLaunch.ts says how long). It opens on
 * exactly what the native splash showed (launch/splash.ts), so nothing moves when the app takes over; then the gradient
 * comes in and Hevalo bites his apple (launch/LaunchOrchard.tsx). A launch that takes longer shows the loader under the
 * name, and one that Hevalo has not answered yet (`reaching`) says it is still trying. With no connection that place stays
 * empty for the offline banner (net/OfflineBanner.tsx), and the launch goes on by itself once the connection returns. A
 * touch anywhere lets it go.
 *
 * As it leaves, its own ground fades off the app and never the app itself: a system bar put on the screen while it is
 * see-through is left without its glass by iOS for as long as it stands there.
 */
export function LaunchScreen({
  phase,
  begun = true,
  plays,
  reaching = false,
  onDrawn,
  onSkip,
  onGone,
}: {
  phase: LaunchPhase;
  /** The native splash has gone from over it. */
  begun?: boolean;
  /** Whether the scene plays; until then the splash's picture stands there. */
  plays: boolean;
  reaching?: boolean;
  /** Its picture can be drawn, so the native splash may go. */
  onDrawn?: () => void;
  onSkip: () => void;
  onGone: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const still = useReducedMotion();
  const online = useIsOnline();
  const face = useDayLogo();
  const width = usePageWidth();
  // The window's height, put right by the screen's own once that is laid out.
  const window = useWindowDimensions().height;
  const [laid, setLaid] = useState(0);
  const height = laid || window;
  const page = useMemo(() => orchardPage(width, height), [width, height]);
  const ground = useRef(new Animated.Value(0)).current;
  const waiting = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!begun) return;
    const run = timing(ground, 1, duration.slow + 180, { delay: LAUNCH.groundMs });
    run.start();
    return () => run.stop();
  }, [begun, ground]);

  const leaving = phase === 'leaving';
  useEffect(() => {
    if (!plays || leaving) return;
    if (!online) return waiting.setValue(1);
    const run = timing(waiting, 1, duration.slow, { delay: still ? LAUNCH.stillMs : LAUNCH.loaderMs + (face ? LAUNCH.faceMs : 0) });
    run.start();
    return () => run.stop();
  }, [face, leaving, online, plays, still, waiting]);

  useEffect(() => {
    if (!leaving) return;
    const run = timing(leave, 1, still ? duration.slow : LAUNCH.leaveMs, { easing: Easing.in(Easing.quad) });
    run.start(({ finished }) => finished && onGone());
    return () => run.stop();
  }, [leave, leaving, onGone, still]);

  // The ground stays whole while Hevalo turns to go, then lets the app through.
  const off = useMemo(() => ({ opacity: leave.interpolate({ inputRange: [0, 0.2, 1], outputRange: [1, 1, 0] }) }), [leave]);
  const note = useMemo(
    () => ({ opacity: Animated.multiply(waiting.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: 'clamp' }), leave.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' })) }),
    [leave, waiting],
  );

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e: LayoutChangeEvent) => setLaid(e.nativeEvent.layout.height)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={onSkip}
      accessibilityViewIsModal
      testID="launch"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_BACKGROUND[colors.scheme] }, off]} testID="launch-first-frame">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: ground }]} testID="launch-ground">
          <GradientBackground />
        </Animated.View>
      </Animated.View>
      <LaunchOrchard page={page} still={still} plays={plays} leave={leave} waiting={waiting} onDrawn={onDrawn} />
      {online ? (
        <Animated.View style={[styles.note, { top: noteTop(page) }, note]} pointerEvents="none" testID="launch-loader">
          <Loading />
          {reaching ? (
            <Text
              maxFontSizeMultiplier={fontScaleCap.fixedBox}
              style={[styles.line, { color: colors.textSecondary }]}
              accessibilityLiveRegion="polite"
              testID="launch-reaching"
            >
              {t('net.reaching')}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The app arriving where it is going: the intro, sign-in or tabs come through as the launch's own colour fades off them,
 * rather than cutting in between two frames.
 *
 * The colour fades and never the app: a system bar put on the screen while it is see-through is left without its glass
 * by iOS for as long as it stands there, and one in a scaled view measures the wrong room at the top of the phone.
 */
export function Entrance({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const cover = useRef(new Animated.Value(1)).current;
  const [arrived, setArrived] = useState(reduceMotion);

  useEffect(() => {
    if (arrived) return;
    if (reduceMotion) return setArrived(true);
    const lift = timing(cover, 0, duration.slow);
    lift.start(({ finished }) => finished && setArrived(true));
    return () => lift.stop();
  }, [arrived, cover, reduceMotion]);

  return (
    <View style={styles.fill}>
      {children}
      {arrived ? null : (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_BACKGROUND[colors.scheme], opacity: cover }]} testID="entrance-cover" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  note: { position: 'absolute', left: layout.gutter, right: layout.gutter, alignItems: 'center', gap: spacing.xs },
  line: { fontSize: typography.sizes.text, textAlign: 'center' },
});
