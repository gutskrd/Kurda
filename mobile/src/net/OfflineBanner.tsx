import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useIsOnline } from './useNetworkStatus';
import { useI18n } from '../i18n/I18nContext';

/**
 * A slim banner that drops in at the top while the device is offline, just under the row where every screen has its
 * title, so it never covers one. Mounted once over the whole app and informational only; screens handle their own
 * retries. It moves in `duration.base` on the shared out-curve, and fades in place under Reduce Motion. Being offline
 * is not a failure, so it wears the notices' quiet raised surface rather than an error's red.
 */
export function OfflineBanner(): React.JSX.Element {
  const online = useIsOnline();
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current; // 0 = hidden, 1 = shown.

  useEffect(() => {
    const run = timing(anim, online ? 0 : 1, duration.base);
    run.start();
    return () => run.stop();
  }, [online, anim]);

  const translateY = reduce ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [-RISE, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + HEADER_ROW, opacity: anim, transform: [{ translateY }] }]}
    >
      <View style={[styles.banner, { backgroundColor: colors.surfaceRaised, borderColor: colors.separator, shadowColor: colors.softShadow }]}>
        <Text style={[styles.text, { color: colors.textPrimary }]}>{t('net.offline.banner')}</Text>
      </View>
    </Animated.View>
  );
}

/** How far above its place the banner starts, in points. */
const RISE = 24;

/** The header row under the status bar (navigation/ScreenHeader, TopBar): its padding, a fingertip tall, then its gap. */
const HEADER_ROW = spacing.xs + MIN_TOUCH_TARGET + spacing.sm;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100 },
  banner: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
