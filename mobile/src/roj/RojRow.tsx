import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, StyleSheet, View } from 'react-native';
import type { RojItem } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useIsOnline } from '../net/useNetworkStatus';
import { ownAvatarUrl } from '../profile/Avatar';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { useHiddenByBlock } from '../social/blocks';
import { bucket, type RailFriend } from '../social/rail';
import { ScrollView } from '../theme/Scroll';
import { springTo, useListEntrance } from '../theme/animate';
import { FadeEdges } from '../theme/FadeEdges';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { ringOf, ringRoom, RojFace } from './RojFace';
import { RojActions } from './RojSheets';
import { sendAgain, takeBack, useKeepSending, useSender, useSending, type Made, type Sending } from './sending';
import { useRoj, useRojOpen, useRojReads, useRowFriends } from './store';

/**
 * The row of days at the top of Home, and above the chats: your own first, then the friends who shared theirs, then your
 * other friends, with a dot on whoever is here now. Everybody is their own face, and a day is only the ring round it:
 * green while there is something new, thin and grey once it is seen, so nothing of it shows before it is opened. A face
 * with a ring opens the day; one without opens the person, or above the chats the chat with them (`onPerson`). Yours opens the camera until there is a day to look at; one on its way up shows how far it is, and one
 * that could not go up waits here. A guest, and anyone whose posts are off, has no day of their own here; with no friends
 * either there is no row.
 */

/** How many friends without a day the row holds: the people most worth a tap, not everybody. */
const MOST = 20;
/** A face in the row, how far its ring stands out from it, and both together. */
const FACE = 70;
const RING = ringRoom(FACE);
const WIDE = FACE + RING * 2;

export function RojRow({ refreshKey = 0, onPerson }: { refreshKey?: number; onPerson?: (person: RailFriend) => void }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const dir = useDirection();
  const open = useRojOpen();
  const held = useAccountHeld();
  const { own, friends: days, asked } = useRoj();
  const readDays = useRojReads();
  const sending = useSending();
  useKeepSending(open);
  const [everybody, readFriends] = useRowFriends();
  // Days stand in front, so the friends without one wait for them: nobody moves from under a finger.
  const friends = open && !asked ? null : everybody;
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);

  const readAgain = useCallback(() => {
    readFriends();
    readDays();
  }, [readFriends, readDays]);
  // Somebody following back elsewhere adds them here without waiting for the next visit.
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
    <FadeEdges style={styles.bleed}>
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
        keyboardShouldPersistTaps="handled"
        style={ROOM.scroller}
        contentContainerStyle={[styles.row, ROOM.content, { flexDirection: dir.row }]}
        accessibilityLabel={t('roj.row')}
        testID="roj-row"
      >
        {mine && user ? (
          <Mine
            photoUrl={ownAvatarUrl(user)}
            own={own}
            sending={sending}
            onSee={() => navigation.navigate('Roj', { userId: user.id })}
            onMake={(made) => (made ? navigation.navigate('RojMake', { made }) : navigation.navigate('RojMake'))}
          />
        ) : null}
        {sharing.map((d) => {
          const name = d.user.displayName || d.user.username;
          const ring = ringOf(d.items);
          return (
            <Face
              key={d.user.id}
              label={calledShort(name)}
              spoken={t(ring?.fresh ? 'roj.new' : 'roj.seen', { name })}
              testID={`roj-day-${d.user.id}`}
              onPress={() => navigation.navigate('Roj', { userId: d.user.id })}
            >
              <RojFace name="" photoUrl={d.user.avatarUrl} size={FACE} ring={ring} here={known.get(d.user.id)?.online} />
            </Face>
          );
        })}
        {others.map((f, i) => {
          const name = f.displayName || f.username;
          const spoken = f.activity ? t('feed.friends.playing', { name }) : f.online ? t('feed.friends.online', { name }) : name;
          return (
            <Face key={f.userId} label={calledShort(name)} spoken={spoken} delay={entering(i)} onPress={() => (onPerson ? onPerson(f) : navigation.navigate('UserProfile', { userId: f.userId }))}>
              <RojFace name="" photoUrl={f.avatarUrl} size={FACE} ring={null} here={f.online} />
            </Face>
          );
        })}
      </ScrollView>
    </FadeEdges>
  );
}

/** Your own face: your day, the way to make one, or how the one you just shared is getting on. */
function Mine({
  photoUrl,
  own,
  sending,
  onSee,
  onMake,
}: {
  photoUrl: string | null;
  own: readonly RojItem[];
  sending: readonly Sending[];
  onSee: () => void;
  onMake: (made?: Made) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const sender = useSender();
  const [asking, setAsking] = useState(false);
  const online = useIsOnline();
  // One that was refused asks something of its owner; one without a connection only waits.
  const stuck = sending.find((s) => s.error !== null && !s.offline) ?? sending.find((s) => s.error !== null) ?? null;
  const waits = stuck?.offline === true && !online;
  const wrong = stuck ? (waits ? t('chat.waits') : stuck.error) : null;
  const going = stuck ? null : (sending[0] ?? null);
  const seen = own.length > 0;
  const act = (then: () => void) => () => {
    setAsking(false);
    then();
  };
  const actions = stuck
    ? [
        ...(waits ? [] : [{ key: 'again', icon: 'send' as const, label: t('common.retry'), onPress: act(() => sender && sendAgain(sender, stuck.id)) }]),
        {
          key: 'change',
          icon: 'pencil' as const,
          label: t('report.change'),
          onPress: act(() => {
            takeBack(stuck.id);
            onMake(stuck.made);
          }),
        },
        ...(seen ? [{ key: 'see', icon: 'eye' as const, label: t('roj.mine'), onPress: act(onSee) }] : []),
        { key: 'throw', icon: 'trash' as const, label: t('roj.make.leaveYes'), onPress: act(() => takeBack(stuck.id)), destructive: true },
      ]
    : [];
  const press = (): void => {
    if (stuck) setAsking(true);
    else if (seen) onSee();
    else if (!going) onMake();
  };
  return (
    <>
      <Face
        label={t('roj.mine')}
        spoken={stuck ? [t('roj.mine'), wrong || t('common.retry')].join(', ') : t(going ? 'roj.make.sending' : seen ? 'roj.mine' : 'roj.share')}
        testID="roj-mine"
        onPress={press}
      >
        <RojFace name="" photoUrl={photoUrl} size={FACE} ring={going ? { fresh: true, part: going.sent } : seen ? { fresh: false } : null} />
        {waits ? <Badge icon="send" testID="roj-waits" /> : stuck ? <Badge icon="alert" testID="roj-stuck" /> : going ? <Badge icon="send" testID="roj-going" /> : seen ? null : <Badge icon="plus" testID="roj-plus" />}
      </Face>
      <RojActions visible={asking && stuck !== null} title={wrong || t('roj.share')} actions={actions} onClose={() => setAsking(false)} />
    </>
  );
}

/** On your own face: a "+" while there is no day of yours yet, an arrow while one goes out or waits for a connection, a warning when one could not. */
function Badge({ icon, testID }: { icon: 'plus' | 'send' | 'alert'; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const wrong = icon === 'alert';
  return (
    <View style={[styles.badge, { backgroundColor: wrong ? colors.danger : colors.accent, borderColor: colors.background }]} pointerEvents="none" testID={testID}>
      <Icon name={icon} size={14} color={wrong ? colors.background : colors.textOnAccent} />
    </View>
  );
}

/** Springs in from slightly smaller, `delay` after the row arrives; null is simply there. */
function SpringIn({ delay, children }: { delay: number | null; children: ReactNode }): React.JSX.Element {
  const arrive = useAnimated(delay === null ? 1 : 0);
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

/** The first word of a name, which is what fits under a face; whoever has the screen read to them hears all of it. */
const calledShort = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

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
      <Text style={[styles.name, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The faces are pressed past their edge above and below, up to what stands round the row. */
const ROOM = reachRoom(spacing.xs);

const styles = StyleSheet.create({
  bleed: { paddingVertical: spacing.xs },
  // Grows to the screen's width, so a short row right to left still starts at the right.
  row: { flexGrow: 1, gap: spacing.sm, paddingHorizontal: layout.gutter - RING },
  face: { width: WIDE, alignItems: 'center', gap: 2 },
  pressed: { opacity: pressedDim },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A little into the gaps beside the face, so a longer word stands whole.
  name: { fontSize: typography.sizes.text, width: WIDE + spacing.sm - 2, textAlign: 'center' },
});
