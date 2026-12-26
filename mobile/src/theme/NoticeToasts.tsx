import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, LayoutAnimation, Platform, StyleSheet } from 'react-native';
import { Text } from './Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useFootStyle } from '../navigation/footStack';
import { ArrivalBanner, useArrivals } from '../notifications/ArrivalToasts';
import { useDirection } from '../reports/direction';
import { Banner } from './Banner';
import { heldDim } from './MotionParts';
import { duration } from './motion';
import { onNotice } from './notice';
import { OverSheets } from './OverSheets';
import { Pressable } from './Pressable';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/** How long a notice stays, and how many show at once, as on the website (web/src/chat/MessagesProvider.tsx). */
export const NOTICE_MS = 6000;
const MAX_NOTICES = 3;

/** The least time between two banners felt as they come, so a burst of them taps the hand once. */
export const BANNER_FELT_MS = 10_000;

/** The others making room for one coming or going, rather than jumping. */
function easeRoom(reduce: boolean): void {
  if (!reduce) LayoutAnimation.configureNext({ duration: duration.base, update: { type: LayoutAnimation.Types.easeInEaseOut } });
}

/**
 * The app's short notices (theme/notice.ts), with any notification that arrived while the app is open
 * (notifications/ArrivalToasts.tsx), as banners in one column at the foot of every screen (navigation/footStack.ts),
 * the newest nearest the thumb. A notice already showing is not stacked again, so a burst of failures while offline says
 * it once. Each is read out as it comes, leaves by itself after `NOTICE_MS`, and goes sooner when tapped or flicked
 * down. Mounted once at the root.
 */
export function NoticeToasts(): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const [notices, setNotices] = useState<string[]>([]);
  // The list as last set, read when the next one comes, before it is drawn.
  const list = useRef<string[]>([]);
  const show = useCallback(
    (next: string[]) => {
      easeRoom(reduce);
      list.current = next;
      setNotices(next);
    },
    [reduce],
  );
  // A light tap as a banner comes, unless one came moments ago.
  const lastFelt = useRef(-Infinity);
  const feel = useCallback(() => {
    const now = Date.now();
    if (now - lastFelt.current < BANNER_FELT_MS) return;
    lastFelt.current = now;
    haptic('tap');
  }, []);
  const { arrivals, dismiss: dismissArrival } = useArrivals(() => {
    easeRoom(reduce);
    feel();
  });
  const [height, setHeight] = useState(0);
  const empty = notices.length === 0 && arrivals.length === 0;
  const place = useFootStyle('notices', empty ? 0 : height);

  useEffect(
    () =>
      onNotice((text) => {
        if (list.current.includes(text)) return;
        show([...list.current, text].slice(-MAX_NOTICES));
        feel();
        // Android reads the live region as it appears; iOS needs telling.
        if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(text);
      }),
    [show, feel],
  );

  if (empty) return null;
  return (
    <OverSheets>
      <Animated.View pointerEvents="box-none" onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))} style={[styles.wrap, place]}>
        {arrivals.map((arrival) => (
          <ArrivalBanner
            key={arrival.id}
            arrival={arrival}
            onGone={() => {
              easeRoom(reduce);
              dismissArrival(arrival.id);
            }}
          />
        ))}
        {notices.map((text) => (
          <Banner key={text} stayMs={NOTICE_MS} onGone={() => show(list.current.filter((n) => n !== text))} testID="notice-toast">
            {(leave) => <NoticeWords text={text} leave={leave} />}
          </Banner>
        ))}
      </Animated.View>
    </OverSheets>
  );
}

/** A notice's words, which a tap sends away; a screen reader is offered closing as an action, having no button to find. */
function NoticeWords({ text, leave }: { text: string; leave: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <Pressable
      onPress={leave}
      accessibilityLabel={text}
      accessibilityActions={[{ name: 'escape' }, { name: 'close', label: t('common.close') }]}
      onAccessibilityAction={() => leave()}
      style={({ pressed }) => pressed && heldDim}
      testID="notice-words"
    >
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', gap: spacing.sm, zIndex: 110 },
  text: { fontSize: typography.sizes.text, lineHeight: 21, paddingVertical: spacing.ms, paddingHorizontal: spacing.md },
});
