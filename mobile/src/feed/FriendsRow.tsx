import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import Svg, { Circle } from 'react-native-svg';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { springTo, useListEntrance } from '../theme/animate';
import { bucket, type RailFriend, type SocialRailData } from '../social/rail';
import { useHiddenByBlock } from '../social/blocks';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { pressedDim } from '../theme/motion';
import { FadeEdges } from '../theme/FadeEdges';

/** The face in each circle, and the ring round it with a little air between. */
const FACE = 58;
const RING = 2.5;
const AIR = 2;
const CIRCLE = FACE + 2 * (RING + AIR);
/** How many friends the row holds before it stops: the people most worth a tap, not everybody. */
const MOST = 20;

/**
 * The row of your friends' faces atop the wall: those playing a game now with an ink ring, those online with a grey
 * one, the most recently active first. A tap opens their profile. Nobody is ranked or counted; the rings only show who
 * is around. With no friends yet there is no row: posting is the header's "+", and the empty wall finds people.
 *
 * Faces spring in one after another the first time they arrive; a later render shows them in place.
 */
export function FriendsRow({ refreshKey = 0 }: { refreshKey?: number }): React.JSX.Element | null {
  const { client } = useAuth();
  // A guest has no friends and the social summary refuses guests, so a guest has no row.
  const { isGuest } = useAccountGate();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const dir = useDirection();
  const [friends, setFriends] = useState<RailFriend[] | null>(null);
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);

  const readAgain = useFocusRead(
    useCallback(
      (live: () => boolean) => {
        if (isGuest) {
          setFriends([]);
          return;
        }
        void client.get<SocialRailData>('/me/social').then((res) => {
          if (live() && res.ok) setFriends(res.data.friends ?? []);
        });
      },
      [client, isGuest],
    ),
  );
  // A friend request accepted elsewhere adds them here without waiting for the next visit.
  useRealtimeListener((event) => {
    if (event.type === 'friends_changed') readAgain();
  });
  // A pull on the wall asks again.
  const pulled = useRef(refreshKey);
  useEffect(() => {
    if (pulled.current === refreshKey) return;
    pulled.current = refreshKey;
    readAgain();
  }, [refreshKey, readAgain]);

  // Someone just blocked leaves the row at once, before the next read.
  const blocked = useHiddenByBlock();
  const { playing, online, offline } = bucket((friends ?? []).filter((f) => !blocked.has(f.userId)));
  const ordered = [...playing, ...online, ...offline].slice(0, MOST);
  // The first faces spring in once, as the friends arrive.
  const entering = useListEntrance(friends !== null);
  if (ordered.length === 0) return null;

  return (
    <FadeEdges>
      <ScrollView
        ref={scroller}
        // Right to left, you are on the right: start the row there, until it has been scrolled by hand.
        onContentSizeChange={() => {
          if (mirrored && !dragged.current) scroller.current?.scrollToEnd({ animated: false });
        }}
        onScrollBeginDrag={() => {
          dragged.current = true;
        }}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, { flexDirection: dir.row }]}
        accessibilityLabel={t('nav.friends')}
        testID="friends-row"
      >
        {ordered.map((f, i) => {
          const name = f.displayName || f.username;
          const ring = f.activity ? 'playing' : f.online ? 'online' : 'none';
          const spoken = f.activity ? t('feed.friends.playing', { name }) : f.online ? t('feed.friends.online', { name }) : name;
          return (
            <Face key={f.userId} label={name} spoken={spoken} ring={ring} delay={entering(i)} onPress={() => navigation.navigate('UserProfile', { userId: f.userId })}>
              <Avatar name={name} size={FACE} photoUrl={f.avatarUrl ?? undefined} />
            </Face>
          );
        })}
      </ScrollView>
    </FadeEdges>
  );
}

/**
 * A face springing in from slightly smaller on the bouncy spring, `delay` after the row arrives
 * (useListEntrance's beat for its place). Null means static: faces after the first screenful, on later visits,
 * and under Reduce Motion.
 */
function SpringIn({ delay, children }: { delay: number | null; children: ReactNode }): React.JSX.Element {
  const arrive = useRef(new Animated.Value(delay === null ? 1 : 0)).current;
  const springIn = useEffectEvent(() => {
    if (delay === null) return;
    const run = springTo(arrive, 1, 'bouncy', delay);
    run.start();
    return () => run.stop();
  });
  // Once, as the face mounts.
  useEffect(() => springIn(), []);
  const scale = arrive.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const opacity = arrive.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return <Animated.View style={{ opacity, transform: [{ scale }] }}>{children}</Animated.View>;
}

/** One circle and the name under it. */
function Face({
  label,
  spoken,
  ring = 'none',
  delay = null,
  onPress,
  children,
}: {
  label: string;
  spoken: string;
  /** When the face springs in, or null for one that is simply there. */
  delay?: number | null;
  /** Who is around, as a ring: solid ink for a friend playing now (the liveliest thing in the row), a quiet grey for online, nothing otherwise. */
  ring?: 'playing' | 'online' | 'none';
  onPress: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const r = (CIRCLE - RING) / 2;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [styles.face, pressed && styles.pressed]}
    >
      <SpringIn delay={delay}>
        <View style={styles.ring}>
          {ring !== 'none' ? (
          <Svg width={CIRCLE} height={CIRCLE} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Circle
              cx={CIRCLE / 2}
              cy={CIRCLE / 2}
              r={r}
              stroke={ring === 'playing' ? colors.textPrimary : colors.textSecondary}
              strokeWidth={RING}
              fill="none"
            />
          </Svg>
          ) : null}
          {children}
        </View>
      </SpringIn>
      <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.ms, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  face: { width: CIRCLE, alignItems: 'center', gap: 4 },
  pressed: { opacity: pressedDim },
  ring: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: typography.sizes.text, maxWidth: CIRCLE + 6, textAlign: 'center' },
});
