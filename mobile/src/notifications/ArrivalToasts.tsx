import { useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import Svg, { Path } from 'react-native-svg';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { noticePicture } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { openPushTarget, pushTarget } from '../push/routing';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { Banner } from '../theme/Banner';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { onArrival, type Arrival } from './arrivals';
import { notificationText } from './followLink';
import { noticeActor, noticeKind } from './inbox';
import { NoticeArt } from './NotificationRow';

/** How long an arrival stays, and how many show at once, as on the website (web/src/social/RailToasts.tsx). */
export const ARRIVAL_MS = 8000;
const MAX_ARRIVALS = 3;

/**
 * Pushes that arrive while the app is open (arrivals.ts), each as a banner like the phone's own (theme/Banner): who it
 * is from, or the notification's picture or its kind's glyph, its words in the reader's language, and when. A badge or
 * league result is a reward: its medal pops in and three sparkles light round it. A tap opens what it is about; a flick
 * up sends it away sooner. At most three at once, the newest last, and one push is never shown twice at once.
 * `onShow` hears each one as it comes.
 */
export function useArrivals(onShow?: () => void): { arrivals: Arrival[]; dismiss: (id: string) => void } {
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  // The list as last set, read when the next one comes, before it is drawn.
  const list = useRef<Arrival[]>([]);
  const show = useCallback((next: Arrival[]) => {
    list.current = next;
    setArrivals(next);
  }, []);
  const dismiss = useCallback((id: string) => show(list.current.filter((a) => a.id !== id)), [show]);
  const shown = useEffectEvent(() => onShow?.());

  useEffect(
    () =>
      onArrival((arrival) => {
        if (list.current.some((a) => a.id === arrival.id)) return;
        show([...list.current, arrival].slice(-MAX_ARRIVALS));
        shown();
      }),
    [show],
  );

  return { arrivals, dismiss };
}

export function ArrivalBanner({ arrival, top, onGone }: { arrival: Arrival; top: number; onGone: () => void }): React.JSX.Element {
  const nav = useContext(NavigationContainerRefContext);
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const item = useMemo(() => ({ title: arrival.title, body: arrival.body, data: arrival.data, category: '' }), [arrival]);
  const text = notificationText(item, t, locale);
  const kind = noticeKind(item);
  const actor = noticeActor(item);
  const picture = actor ? null : noticePicture(item);
  const reward = picture?.kind === 'badge' || picture?.kind === 'league';

  // Android reads the live region as it appears; iOS needs telling, in the words shown then.
  const announce = useEffectEvent(() => {
    if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.([text.title, text.body].filter(Boolean).join('. '));
  });
  useEffect(() => announce(), []);

  return (
    <Banner top={top} stayMs={ARRIVAL_MS} onGone={onGone} testID="arrival-toast">
      {(leave) => (
        <Pressable
          onPress={() => {
            leave();
            if (nav?.isReady()) openPushTarget(pushTarget(arrival.data), nav as unknown as RootNavigation, client);
          }}
          accessibilityRole="button"
          accessibilityLabel={[text.title, text.body].filter(Boolean).join(', ')}
          // With no close button to find, a screen reader is offered closing as an action, and its scrub gesture.
          accessibilityActions={[{ name: 'escape' }, { name: 'close', label: t('common.close') }]}
          onAccessibilityAction={() => leave()}
          style={({ pressed }) => [styles.main, { flexDirection: dir.row }, pressed && heldDim]}
          testID="arrival-open"
        >
          <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Pop on={reward && !reduce}>
              {actor ? (
                <Avatar name={actor.name} size={ART} photoUrl={actor.photoUrl} />
              ) : picture ? (
                <NoticeArt picture={picture} />
              ) : (
                <View style={[styles.glyph, { backgroundColor: colors.controlTrack }]}>
                  <Icon name={kind.icon} size={22} color={colors.textPrimary} />
                </View>
              )}
            </Pop>
            {reward ? <Sparkles color={colors.gold} reduce={reduce} /> : null}
          </View>
          <View style={styles.words}>
            <View style={[styles.head, { flexDirection: dir.row }]}>
              <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} numberOfLines={text.body ? 1 : 2}>
                {text.title}
              </Text>
              <Text style={[styles.when, { color: colors.textSecondary }]} numberOfLines={1}>
                {t('time.justNow')}
              </Text>
            </View>
            {text.body ? (
              <Text style={[styles.body, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
                {text.body}
              </Text>
            ) : null}
          </View>
        </Pressable>
      )}
    </Banner>
  );
}

/** A reward's medal landing: it grows a little past its size and settles, once. */
function Pop({ on, children }: { on: boolean; children: React.ReactNode }): React.JSX.Element {
  const p = useRef(new Animated.Value(on ? 0 : 1)).current;
  useEffect(() => {
    if (!on) return;
    const run = springTo(p, 1, 'release');
    run.start();
    return () => run.stop();
  }, [p, on]);
  const scale = p.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** Where the three sparkles sit round the medal, and when each lights. */
const SPARKS = [
  { top: -4, right: -3, size: 10, delay: 120 },
  { bottom: 0, left: -5, size: 8, delay: 260 },
  { top: 6, left: -7, size: 6, delay: 400 },
] as const;

/** Three four-point sparkles round a reward's medal, each lighting in turn and settling a little dimmer. */
function Sparkles({ color, reduce }: { color: string; reduce: boolean }): React.JSX.Element {
  const lights = useRef(SPARKS.map(() => new Animated.Value(reduce ? 0.8 : 0))).current;
  useEffect(() => {
    if (reduce) return;
    const runs = lights.map((v, i) =>
      Animated.sequence([Animated.delay(SPARKS[i]!.delay), timing(v, 1, duration.base), timing(v, 0.7, duration.slow)]),
    );
    Animated.parallel(runs).start();
    return () => runs.forEach((r) => r.stop());
  }, [lights, reduce]);
  return (
    <>
      {SPARKS.map(({ delay: _delay, size, ...at }, i) => (
        <Animated.View key={i} pointerEvents="none" style={[styles.spark, at, { width: size, height: size, opacity: lights[i] }]}>
          <Svg width={size} height={size} viewBox="0 0 10 10">
            <Path d="M5 0C5.4 3.2 6.8 4.6 10 5C6.8 5.4 5.4 6.8 5 10C4.6 6.8 3.2 5.4 0 5C3.2 4.6 4.6 3.2 5 0Z" fill={color} />
          </Svg>
        </Animated.View>
      ))}
    </>
  );
}

const ART = 44;

const styles = StyleSheet.create({
  main: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.ms, borderRadius: radii.xl },
  art: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: ART, height: ART, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  spark: { position: 'absolute' },
  words: { flex: 1, gap: 2 },
  head: { alignItems: 'baseline', gap: spacing.sm },
  title: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 21 },
  when: { fontSize: typography.sizes.text, lineHeight: 21 },
  body: { fontSize: typography.sizes.text, lineHeight: 21 },
});
