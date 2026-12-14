import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useFootStyle } from '../navigation/footStack';
import { timing } from '../theme/animate';
import { GlassFill, useGlassShape } from '../theme/LiquidGlass';
import { duration } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useIsOnline } from './useNetworkStatus';
import { useI18n } from '../i18n/I18nContext';

/**
 * A slim pill that rises in at the foot of the screen while the device is offline, lowest in the column every notice
 * shares (navigation/footStack.ts), so notices raised meanwhile stand above it. Mounted once over the whole app and
 * informational only; screens handle their own retries. It moves in `duration.base` on the shared out-curve, and fades
 * in place under Reduce Motion. Being offline is not a failure, so it wears the notices' glass rather than an error's red.
 */
export function OfflineBanner(): React.JSX.Element {
  const online = useIsOnline();
  const { colors } = useTheme();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const glass = useGlassShape('raised');
  const [height, setHeight] = useState(0);
  const place = useFootStyle('offline', online ? 0 : height);
  const anim = useRef(new Animated.Value(0)).current; // 0 = hidden, 1 = shown.

  useEffect(() => {
    const run = timing(anim, online ? 0 : 1, duration.base);
    run.start();
    return () => run.stop();
  }, [online, anim]);

  const translateY = reduce ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });

  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.wrap, place]}>
      <Animated.View onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))} style={{ opacity: anim, transform: [{ translateY }] }}>
        <View style={[styles.banner, ...glass]}>
          <GlassFill radius={radii.pill} lift="raised" />
          <Text style={[styles.text, { color: colors.textPrimary }]}>{t('net.offline.banner')}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** How far below its place the pill starts, in points. */
const RISE = 24;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100 },
  banner: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.lg, borderRadius: radii.pill },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
