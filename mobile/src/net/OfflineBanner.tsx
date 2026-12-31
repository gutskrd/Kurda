import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useFootStyle } from '../navigation/footStack';
import { onPage } from '../navigation/frontPage';
import { timing } from '../theme/animate';
import { SolidEdge, useSolidCard } from '../theme/SolidCard';
import { duration } from '../theme/motion';
import { NOTICE_MS, onNotice } from '../theme/notice';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useNoteCovered, useOfflineSaidHere } from './saysOffline';
import { useIsOnline } from './useNetworkStatus';
import { useI18n } from '../i18n/I18nContext';

/**
 * A slim pill that rises in at the foot of the screen once the device has been offline a moment, lowest in the column every
 * notice shares (navigation/footStack.ts), so notices raised meanwhile stand above it. It says so for a few seconds, and again
 * on each page opened meanwhile, rather than lying over a page's buttons for as long as the connection is gone, and not at all
 * where the page (net/saysOffline.ts) or a notice says it already. Mounted once over the whole app and informational only; screens handle
 * their own retries. It moves in `duration.base` on the shared out-curve, and fades in place under Reduce Motion. Being
 * offline is not a failure, so it looks as the notices do rather than an error's red.
 */
export function OfflineBanner(): React.JSX.Element {
  const here = useOfflineSaidHere();
  const covered = useNoteCovered();
  const said = useSaid(useGone() && !here) && !covered;
  const { colors } = useTheme();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const card = useSolidCard();
  const [height, setHeight] = useState(0);
  const place = useFootStyle('offline', said ? height : 0);
  const anim = useAnimated(0); // 0 = hidden, 1 = shown.

  useEffect(() => {
    const run = timing(anim, said ? 1 : 0, duration.base);
    run.start();
    return () => run.stop();
  }, [said, anim]);

  const translateY = reduce ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });

  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.wrap, place]}>
      <Animated.View onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))} style={{ opacity: anim, transform: [{ translateY }] }}>
        <View style={[styles.banner, ...card]}>
          <SolidEdge radius={radii.pill} />
          <Text style={[styles.text, { color: colors.textPrimary }]}>{t('net.offline.banner')}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** How long the connection has to be gone before it is said: a phone going from Wi-Fi to mobile data loses it briefly. */
export const GONE_MS = 2000;

/** Whether the connection has been gone for `GONE_MS`; back at once when it is. */
function useGone(): boolean {
  const online = useIsOnline();
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (online) {
      setGone(false);
      return undefined;
    }
    const timer = setTimeout(() => setGone(true), GONE_MS);
    return () => clearTimeout(timer);
  }, [online]);
  return gone && !online;
}

/** How long the pill stands on a page. */
export const SAID_MS = 5000;

/** Whether the pill stands: for `SAID_MS` once the connection is gone, and for as long again on every page opened meanwhile. */
function useSaid(gone: boolean): boolean {
  const { t } = useI18n();
  const [said, setSaid] = useState(false);
  // A notice that Hevalo could not be reached has said it for as long as it stands.
  const told = useRef(-Infinity);
  const line = t('error.offline');
  useEffect(
    () =>
      onNotice((text) => {
        if (text !== line) return;
        told.current = Date.now();
        setSaid(false);
      }),
    [line],
  );
  useEffect(() => {
    if (!gone) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const say = (): void => {
      if (Date.now() - told.current < NOTICE_MS) return;
      clearTimeout(timer);
      setSaid(true);
      timer = setTimeout(() => setSaid(false), SAID_MS);
    };
    say();
    const stop = onPage(say);
    return () => {
      clearTimeout(timer);
      stop();
      setSaid(false);
    };
  }, [gone]);
  return said;
}

/** How far below its place the pill starts, in points. */
const RISE = 24;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100 },
  banner: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.lg, borderRadius: radii.pill },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
