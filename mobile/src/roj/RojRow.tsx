import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import type { RojItem } from '@kurda/shared';
import { useFocusRead } from '../api/focusRead';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ownAvatarUrl } from '../profile/Avatar';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { useHiddenByBlock } from '../social/blocks';
import { bucket, type RailFriend, type SocialRailData } from '../social/rail';
import { springTo, useListEntrance } from '../theme/animate';
import { FadeEdges } from '../theme/FadeEdges';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { RojFace, facesSide, ringOf } from './RojFace';
import { useRoj, useRojOpen, useRojReads } from './store';

/**
 * The row of faces at the top of Home: your own day first, then the friends who shared theirs, with the sun's rays
 * round them, new ones before seen ones, then your other friends with a dot on whoever is here now. A face with rays
 * opens that day, one without opens the person. Yours opens the camera until there is a day to look at. A guest, and
 * anyone whose posts are off, has no day of their own here; with no friends either there is no row.
 */

const FACE = 60;
const SIDE = facesSide(FACE);
/** How many friends without a day the row holds: the people most worth a tap, not everybody. */
const MOST = 20;

export function RojRow({ refreshKey = 0 }: { refreshKey?: number }): React.JSX.Element | null {
  const { client, user } = useAuth();
  const { isGuest } = useAccountGate();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const dir = useDirection();
  const open = useRojOpen();
  const held = useAccountHeld();
  const { own, friends: days } = useRoj();
  const readDays = useRojReads();
  const [friends, setFriends] = useState<RailFriend[] | null>(null);
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);

  const readFriends = useFocusRead(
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
  const readAgain = useCallback(() => {
    readFriends();
    readDays();
  }, [readFriends, readDays]);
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
  const known = new Map((friends ?? []).map((f) => [f.userId, f]));
  const sharing = open ? days : [];
  const shown = new Set(sharing.map((d) => d.user.id));
  const { playing, online, offline } = bucket((friends ?? []).filter((f) => !blocked.has(f.userId) && !shown.has(f.userId)));
  const others = [...playing, ...online, ...offline].slice(0, MOST);
  const mine = open && !held;
  // The first faces spring in once, as the friends arrive.
  const entering = useListEntrance(friends !== null);
  if (!mine && sharing.length === 0 && others.length === 0) return null;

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
        accessibilityLabel={t('roj.row')}
        testID="roj-row"
      >
        {mine && user ? (
          <Face
            label={t('roj.mine')}
            spoken={own.length > 0 ? t('roj.mine') : t('roj.share')}
            testID="roj-mine"
            onPress={() => (own.length > 0 ? navigation.navigate('Roj', { userId: user.id }) : navigation.navigate('RojMake'))}
          >
            <RojFace name={user.displayName ?? user.username} photoUrl={ownAvatarUrl(user)} size={FACE} ring={ownRing(own)} />
            {own.length === 0 ? <Plus /> : null}
          </Face>
        ) : null}
        {sharing.map((d) => {
          const name = d.user.displayName || d.user.username;
          const ring = ringOf(d.items);
          return (
            <Face
              key={d.user.id}
              label={name}
              spoken={t(ring?.fresh ? 'roj.new' : 'roj.seen', { name })}
              testID={`roj-day-${d.user.id}`}
              onPress={() => navigation.navigate('Roj', { userId: d.user.id })}
            >
              <RojFace name={name} photoUrl={d.user.avatarUrl} size={FACE} ring={ring} here={known.get(d.user.id)?.online} />
            </Face>
          );
        })}
        {others.map((f, i) => {
          const name = f.displayName || f.username;
          const spoken = f.activity ? t('feed.friends.playing', { name }) : f.online ? t('feed.friends.online', { name }) : name;
          return (
            <Face key={f.userId} label={name} spoken={spoken} delay={entering(i)} onPress={() => navigation.navigate('UserProfile', { userId: f.userId })}>
              <RojFace name={name} photoUrl={f.avatarUrl} size={FACE} ring={null} here={f.online} />
            </Face>
          );
        })}
      </ScrollView>
    </FadeEdges>
  );
}

/** Your own sun is always lit: it is your day that shows how long friends still see it. */
function ownRing(own: readonly RojItem[]): { rays: number; fresh: boolean } | null {
  const ring = ringOf(own);
  return ring && { ...ring, fresh: true };
}

/** The "+" on your own face while there is no day of yours yet. */
function Plus(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.plus, { backgroundColor: colors.accent, borderColor: colors.background }]} pointerEvents="none" testID="roj-plus">
      <Icon name="plus" size={14} color={colors.textOnAccent} />
    </View>
  );
}

/** Springs in from slightly smaller, `delay` after the row arrives; null is simply there. */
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

/** One face and the name under it. */
function Face({
  label,
  spoken,
  delay = null,
  onPress,
  testID,
  children,
}: {
  label: string;
  spoken: string;
  delay?: number | null;
  onPress: () => void;
  testID?: string;
  children: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken} testID={testID} style={({ pressed }) => [styles.face, pressed && styles.pressed]}>
      <SpringIn delay={delay}>{children}</SpringIn>
      <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs, paddingHorizontal: layout.gutter - 4, paddingVertical: spacing.xs },
  face: { width: SIDE, alignItems: 'center', gap: 2 },
  pressed: { opacity: pressedDim },
  plus: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: typography.sizes.text, maxWidth: SIDE, textAlign: 'center' },
});
