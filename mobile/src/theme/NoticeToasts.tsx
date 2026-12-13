import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useIsOnline } from '../net/useNetworkStatus';
import { ArrivalBanner, useArrivals } from '../notifications/ArrivalToasts';
import { useDirection } from '../reports/direction';
import { Banner } from './Banner';
import { heldDim } from './MotionParts';
import { onNotice } from './notice';
import { Pressable } from './Pressable';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/** How long a notice stays, and how many show at once, as on the website (web/src/chat/MessagesProvider.tsx). */
export const NOTICE_MS = 6000;
const MAX_NOTICES = 3;

/** The least time between two banners felt as they come, so a burst of them taps the hand once. */
export const BANNER_FELT_MS = 10_000;

/** Where the offline pill ends, so notices raised while offline sit under it rather than over it. */
const OFFLINE_PILL = 36;

/**
 * The app's short notices (theme/notice.ts) as banners at the top, over every screen, under any notification that
 * arrived while the app is open (notifications/ArrivalToasts.tsx), so the two never cover each other. A notice already
 * showing is not stacked again, so a burst of failures while offline says it once. Each is read out as it comes, leaves
 * by itself after `NOTICE_MS`, and goes sooner when tapped or flicked up. Mounted once at the root.
 */
export function NoticeToasts(): React.JSX.Element | null {
  const insets = useSafeAreaInsets();
  const online = useIsOnline();
  const [notices, setNotices] = useState<string[]>([]);
  // The list as last set, read when the next one comes, before it is drawn.
  const list = useRef<string[]>([]);
  const show = useCallback((next: string[]) => {
    list.current = next;
    setNotices(next);
  }, []);
  // A light tap as a banner comes, unless one came moments ago.
  const lastFelt = useRef(-Infinity);
  const feel = useCallback(() => {
    const now = Date.now();
    if (now - lastFelt.current < BANNER_FELT_MS) return;
    lastFelt.current = now;
    haptic('tap');
  }, []);
  const { arrivals, dismiss: dismissArrival } = useArrivals(feel);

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

  if (notices.length === 0 && arrivals.length === 0) return null;
  const top = insets.top + spacing.sm + (online ? 0 : OFFLINE_PILL);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top }]}>
      {arrivals.map((arrival) => (
        <ArrivalBanner key={arrival.id} arrival={arrival} top={top} onGone={() => dismissArrival(arrival.id)} />
      ))}
      {notices.map((text) => (
        <Banner key={text} top={top} stayMs={NOTICE_MS} onGone={() => show(list.current.filter((n) => n !== text))} testID="notice-toast">
          {(leave) => <NoticeWords text={text} leave={leave} />}
        </Banner>
      ))}
    </View>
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
