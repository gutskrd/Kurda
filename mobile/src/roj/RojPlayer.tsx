import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { firstUnseen, rojMillis, rojWords, shouldDismiss, type RojDay, type RojItem } from '@kurda/shared';
import { decorative, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useScreenReader } from '../a11y/useScreenReader';
import { haptic, stayStill } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ScrollView } from '../theme/Scroll';
import { DRAG_SLOP, duration } from '../theme/motion';
import { usePageSize } from '../theme/pageWidth';
import { leaveMs } from '../theme/sheetMotion';
import { ON_MEDIA } from '../theme/MediaGlass';
import { fetchAhead } from '../theme/Picture';
import { Pressable, ReachReset } from '../theme/Pressable';
import { glide, letGo, settle, untilCaught } from '../theme/settle';
import { radii, spacing } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useTakesTouch } from '../theme/useTakesTouch';
import { useRojClock } from './clock';
import { useFilms } from './film/films';
import { FilmSound, useFilmsByThemselves } from './film/RojFilm';
import { rojLabel } from './RojCard';
import { isPainted } from './make';
import { RojScene, opensOnWords, swapLabel } from './RojScene';
import { sidesOf } from './RojShots';
import { stageFor, stepped, tapStep, type Place, type Stage } from './stage';

/**
 * A day played full screen: one Roj after another, each with its bar filling along the top. A tap goes on, a tap where
 * reading starts goes back, a finger held down stops the time and clears the screen, a swipe sideways turns to the next
 * person, and pulling down takes the day away under the finger. Of a Roj with two sides a tap on the small one makes it
 * the large one, and a drag takes it to another corner, for the one who looks and for now. With a screen reader on,
 * nothing moves by itself. The same player shows a friend's day, your own and a memory; `head` and `foot` are what
 * belongs to each.
 */

export interface Shown {
  day: RojDay;
  item: RojItem;
  /** its place in the day, from 1 */
  n: number;
}

const BLACK = '#0B1013';

export function RojPlayer({
  days,
  start,
  waiting = false,
  onSeen,
  onWatched,
  onClose,
  head,
  foot,
}: {
  days: readonly RojDay[];
  start: Place;
  /** Something else has the reader's attention: a sheet, a menu, the keyboard. The time waits. */
  waiting?: boolean;
  /** This one has been on the screen, with its picture there. */
  onSeen?: (shown: Shown) => void;
  /** A video was left: how much of it was watched, and whether its end was. */
  onWatched?: (id: string, ms: number, ended: boolean) => void;
  onClose: () => void;
  /** `still` for somebody beside the one looked at, whose page is only seen on its way in or out. */
  head: (shown: Shown, still: boolean) => ReactNode;
  foot: (shown: Shown, stage: Stage) => ReactNode;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const rtl = dir.row === 'row-reverse';
  const insets = useSafeAreaInsets();
  const screen = usePageSize();
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const reader = useScreenReader();
  const stage = useMemo(() => stageFor(screen, insets.top), [screen, insets.top]);

  const [at, setAt] = useState(start);
  const [pressing, setPressing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [turning, setTurning] = useState(false);
  const [pulling, setPulling] = useState(false);
  // Which of those drawn have their picture there, or could not get it.
  const [ready, setReady] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  // The one just left, for as long as it may still be seen, and where each person's day was left, to come back to.
  const [gone, setGone] = useState<{ userId: string; item: RojItem } | null>(null);
  const [left, setLeft] = useState<ReadonlyMap<string, string>>(() => new Map());
  // Which Roj has its sides the other way round than they were shared, and which has a finger on its small side.
  const [traded, setTraded] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);

  // One may have ended or been taken away since the day was opened.
  const dayAt = Math.min(at.day, days.length - 1);
  const day = days[dayAt];
  const itemAt = day ? Math.min(at.item, day.items.length - 1) : -1;
  const item = day?.items[itemAt];
  const id = item?.id ?? '';
  const twoSided = item !== undefined && !isPainted(item.kind) && sidesOf(item).length > 1;
  // Words need no waiting for: they can be read while the photo in the corner is still on its way.
  const readable = item !== undefined && (isPainted(item.kind) || opensOnWords(item));
  /** Which video moves, as its player says. */
  const [going, setGoing] = useState<string | null>(null);
  const settled = item ? readable || ready.has(id) || going === id : false;
  const holding = id !== '' && held === id;

  const url = item?.video?.url ?? null;
  /** A video that was asked for: by itself, unless the reader has that off, is under 18 or hears the screen read. */
  const itself = useFilmsByThemselves() && !reader;
  const [asked, setAsked] = useState<string | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  const film = url !== null && lost !== id;
  const plays = film && (itself || asked === id);
  const trade = (of: string): void => {
    haptic('select');
    setTraded(traded === of ? null : of);
  };

  const scroller = useRef<ScrollView>(null);
  /** Which page lies where: from the right in a language read from the right. */
  const pageAt = (d: number): number => (rtl ? days.length - 1 - d : d);

  // The page looked at stays in sight when the window changes its size, as on a folding phone.
  const stay = useEffectEvent(() => scroller.current?.scrollTo({ x: pageAt(dayAt) * screen.width, animated: false }));
  useEffect(() => stay(), [screen.width]);

  /** Where somebody's day opens: where it was left, or at the first not seen. */
  const opensAt = (of: RojDay | undefined): number => {
    const was = of ? of.items.findIndex((one) => one.id === left.get(of.user.id)) : -1;
    return was >= 0 ? was : firstUnseen(of?.items ?? []);
  };
  const turnTo = (next: Place): void => {
    if (day && item) {
      setGone({ userId: day.user.id, item });
      if (next.day !== dayAt) setLeft(new Map(left).set(day.user.id, item.id));
    }
    setAt(next);
  };
  useEffect(() => {
    if (!gone) return undefined;
    const timer = setTimeout(() => setGone(null), GONE_MS);
    return () => clearTimeout(timer);
  }, [gone]);

  const go = (step: 1 | -1): void => {
    const next = stepped(days, { day: dayAt, item: itemAt }, step, (d) => opensAt(days[d]));
    if (!next) {
      onClose();
      return;
    }
    if (next.day !== dayAt) scroller.current?.scrollTo({ x: pageAt(next.day) * screen.width, animated: !reduce });
    turnTo(next);
  };

  const watching = awake && !waiting && !pressing && !turning && !pulling && !holding;
  // A video's bar fills while it moves, and its own end turns the page.
  const running = settled && watching && !reader && (!film || (plays && going === id));
  const progress = useRojClock(`${dayAt}:${id}`, item ? rojMillis(item.layers, item.kind, film ? item.video?.ms : undefined) : 1, running, () => (film ? undefined : go(1)));

  const tellSeen = useEffectEvent(() => {
    if (day && item) onSeen?.({ day, item, n: itemAt + 1 });
  });
  useEffect(() => {
    if (settled && id) tellSeen();
  }, [settled, id]);

  // The next picture is fetched while this one is looked at.
  const ahead = day?.items[itemAt + 1] ?? days[dayAt + 1]?.items[opensAt(days[dayAt + 1])];
  useEffect(() => {
    fetchAhead([ahead?.picture, ahead?.face]);
  }, [ahead?.picture, ahead?.face]);
  const films = useFilms([
    { id, url },
    { id: ahead?.id ?? '', url: itself ? ahead?.video?.url : null },
    { id: gone?.item.id ?? '', url: gone?.item.video?.url },
  ]);

  // Nothing left to show: the last one ended, or was deleted.
  const over = !item;
  const leave = useEffectEvent(onClose);
  useEffect(() => {
    if (over) leave();
  }, [over]);

  const { pull, gesture } = usePullAway({ height: screen.height, onPull: setPulling, onAway: onClose });

  const taken = useTakesTouch('down');

  const tall = screen.height;
  const pulled = useAnimatedStyle(() => ({
    transform: [{ translateY: pull.get() }, { scale: interpolate(pull.get(), [0, tall], [1, 0.8], Extrapolation.CLAMP) }],
  }));
  const shade = useAnimatedStyle(() => ({ opacity: interpolate(pull.get(), [0, tall * 0.6], [1, 0], Extrapolation.CLAMP) }));

  if (!day || !item) return null;
  const shown: Shown = { day, item, n: itemAt + 1 };
  const spoken = [
    rojLabel(t, item, whose(day), whose(day)),
    rojWords(item.layers),
    t('roj.a11y.place', { n: itemAt + 1, total: day.items.length }),
  ]
    .filter(Boolean)
    .join('. ');

  const onTurned = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    setTurning(false);
    const page = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, screen.width));
    const to = Math.max(0, Math.min(days.length - 1, pageAt(page)));
    if (to !== dayAt) turnTo({ day: to, item: opensAt(days[to]) });
  };
  // Let go of with a page already in its place, as past the first or the last friend, an iPhone says nothing more.
  const onLetGo = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const pages = e.nativeEvent.contentOffset.x / Math.max(1, screen.width);
    if (Math.abs(pages - Math.round(pages)) < 0.002) onTurned(e);
  };

  /** One as it stands on its page: the one looked at, the one just left under it, or somebody's beside it. */
  const scene = (one: RojItem, of: RojDay): React.JSX.Element => {
    const live = one.id === id;
    const moves = one.video?.url && lost !== one.id && (live || one.id === gone?.item.id);
    return (
      // Not seen before its picture is there while the one before it still is, so nothing dark comes between the two.
      <View key={one.id} style={[StyleSheet.absoluteFill, live && !settled && gone?.userId === of.user.id && styles.unseen]} pointerEvents={live ? 'box-none' : 'none'}>
        <Scene
          item={one}
          owner={whose(of)}
          stage={stage}
          swapped={opensOnWords(one) !== (traded === one.id)}
          onSwap={() => trade(one.id)}
          onHold={(on) => setHeld(on ? one.id : null)}
          failed={ready.get(one.id) === false}
          onReady={(ok) =>
            setReady((was) => {
              const now = new Map(was);
              if (ok === null) now.delete(one.id);
              else now.set(one.id, ok);
              return now;
            })
          }
          film={
            moves
              ? {
                  player: films.get(one.id),
                  asked: itself || asked === one.id,
                  onAsk: () => setAsked(one.id),
                  running: live && plays && watching,
                  onGoing: (now) => setGoing((was) => (now ? one.id : was === one.id ? null : was)),
                  onEnd: () => {
                    if (!live) return;
                    if (reader) setAsked(null);
                    else go(1);
                  },
                  onLost: () => setLost(one.id),
                  onLeft: onWatched && ((ms, ended) => onWatched(one.id, ms, ended)),
                }
              : null
          }
        />
      </View>
    );
  };

  return (
    <ReachReset>
      <StatusBar style="light" />
      <Moving.View style={[StyleSheet.absoluteFill, styles.black, shade]} />
      <GestureDetector gesture={gesture}>
      <Moving.View {...taken} style={[styles.sheet, pulled]} onAccessibilityEscape={onClose} accessibilityViewIsModal testID="roj-player">
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          scrollEnabled={days.length > 1 && !pulling && !holding}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: pageAt(start.day) * screen.width, y: 0 }}
          onScrollBeginDrag={() => setTurning(true)}
          onScrollEndDrag={onLetGo}
          onMomentumScrollEnd={onTurned}
          // each page is the whole screen, so nothing it holds reaches past it
          style={PAGE_ROOM.scroller}
          contentContainerStyle={PAGE_ROOM.content}
        >
          {(rtl ? [...days].reverse() : days).map((d) => {
            const i = days.indexOf(d);
            if (Math.abs(i - dayAt) > 1) return <View key={d.user.id} style={{ width: screen.width, height: screen.height }} />;
            const live = i === dayAt;
            const n = live ? itemAt : opensAt(d);
            const one = d.items[n]!;
            const under = gone?.userId === d.user.id && gone.item.id !== one.id ? gone.item : null;
            const behind = one.picture || one.video ? 'picture' : 'ground';
            return (
              <View key={d.user.id} style={{ width: screen.width, height: screen.height }} {...(live ? undefined : { ...decorative(), pointerEvents: 'none' })}>
                <Pressable
                  disabled={!live}
                  onPressIn={() => setPressing(true)}
                  onPressOut={() => {
                    setPressing(false);
                    setCleared(false);
                  }}
                  onLongPress={() => {
                    // Held only to stay a while, so nothing is felt.
                    stayStill();
                    setCleared(true);
                  }}
                  delayLongPress={HOLD_MS}
                  onPress={(e) => go(tapStep(e.nativeEvent.locationX, stage.width, rtl))}
                  accessibilityRole="image"
                  accessibilityLabel={live ? spoken : undefined}
                  accessibilityActions={[
                    { name: 'increment', label: t('roj.next') },
                    { name: 'decrement', label: t('roj.back') },
                    // The small side and a video's button lie inside this one element, where an iPhone's reader does not go.
                    ...(twoSided ? [{ name: 'trade', label: swapLabel(t, item) }] : []),
                    ...(film && !plays ? [{ name: 'play', label: t('roj.film.play') }] : []),
                  ]}
                  onAccessibilityAction={({ nativeEvent: { actionName } }) => {
                    if (actionName === 'trade') trade(id);
                    else if (actionName === 'play') setAsked(id);
                    else go(actionName === 'decrement' ? -1 : 1);
                  }}
                  testID={live ? 'roj-stage' : undefined}
                  style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]}
                >
                  {under ? scene(under, d) : null}
                  {scene(one, d)}
                </Pressable>
                {live && cleared ? null : (
                  <>
                    <View style={[styles.head, { top: stage.top, left: stage.left, width: stage.width }]} pointerEvents="box-none">
                      <LinearGradient {...SHADE[behind]} style={[styles.shade, styles[behind]]} pointerEvents="none" {...decorative()} />
                      <Bars total={d.items.length} at={n} progress={live ? progress : null} rtl={rtl} />
                      {head({ day: d, item: one, n: n + 1 }, !live)}
                    </View>
                    {one.video?.url && lost !== one.id ? (
                      <FilmSound still={!live} style={[{ top: stage.top + SOUND_TOP }, rtl ? { left: stage.left + spacing.ms } : { right: stage.left + spacing.ms }]} />
                    ) : null}
                  </>
                )}
              </View>
            );
          })}
        </ScrollView>
        {cleared ? null : foot(shown, stage)}
      </Moving.View>
      </GestureDetector>
    </ReachReset>
  );
}

/** Says, with its picture, that it is there, and as it goes that it is no longer. */
function Scene({ onReady, ...rest }: Omit<ComponentProps<typeof RojScene>, 'onReady'> & { onReady: (ok: boolean | null) => void }): React.JSX.Element {
  const went = useSteady(() => onReady(null));
  useEffect(() => () => went(), [went]);
  return <RojScene {...rest} onReady={onReady} />;
}

const whose = ({ user }: RojDay): string => user.displayName || user.username;

const PAGE_ROOM = reachRoom(0);
/** Under the bars, the name and the way out. */
const SOUND_TOP = 76;
/** How long a finger rests before the screen clears for the picture. */
const HOLD_MS = 220;
/** How long the one just left stays drawn: until its page has slid away, or the next picture in its place has come. */
const GONE_MS = 400;

/** A bar for each Roj of the day: full behind, empty ahead, and the one now filling as its time passes. */
function Bars({ total, at, progress, rtl }: { total: number; at: number; progress: Animated.Value | null; rtl: boolean }): React.JSX.Element {
  const [wide, setWide] = useState(0);
  const from = rtl ? wide : -wide;
  return (
    // A memory of many days has a bar for each still: the gaps give way before the bars do.
    <View style={[styles.bars, { gap: total > 50 ? 1 : total > 20 ? 2 : 4, flexDirection: rtl ? 'row-reverse' : 'row' }]} {...decorative()}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={styles.bar} onLayout={i === at ? (e) => setWide(e.nativeEvent.layout.width) : undefined}>
          {i < at ? <View style={[StyleSheet.absoluteFill, styles.full]} /> : null}
          {i === at && progress && wide > 0 ? (
            <Animated.View style={[StyleSheet.absoluteFill, styles.full, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Pulling the day down: it follows the finger, and leaves when let go far enough or fast enough, or springs back. */
function usePullAway({ height, onPull, onAway }: { height: number; onPull: (pulling: boolean) => void; onAway: () => void }): {
  pull: SharedValue<number>;
  gesture: ReturnType<typeof Gesture.Pan>;
} {
  const pull = useSharedValue(0);
  /** Where the day stood when the finger took it, less the few points it took to tell a pull from a tap. */
  const from = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const away = useSteady(onAway);
  const say = useSteady(onPull);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(DRAG_SLOP)
        .failOffsetY(-DRAG_SLOP)
        .failOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .onStart((e) => {
          cancelAnimation(pull);
          from.set(pull.get() - untilCaught(e.translationY, DRAG_SLOP));
          scheduleOnRN(say, true);
        })
        .onUpdate((e) => {
          pull.set(Math.max(0, from.get() + e.translationY));
          movedAt.set(Date.now());
        })
        .onEnd((e, done) => {
          const speed = letGo(e.velocityY, movedAt.get());
          if (done && shouldDismiss(pull.get(), speed, height)) {
            pull.set(glide(height, leaveMs(height - pull.get(), speed, duration.base, duration.quick), (finished) => finished && scheduleOnRN(away)));
            return;
          }
          scheduleOnRN(say, false);
          pull.set(settle(0, speed));
        }),
    [pull, from, movedAt, away, say, height],
  );
  return { pull, gesture };
}

/** Under the bars, the name and the time, so they read: light over a painted ground, deeper and longer over a picture, which may be snow. */
const SHADE = {
  ground: { colors: ['rgba(23,36,43,0.5)', 'rgba(23,36,43,0.38)', 'rgba(23,36,43,0.13)', 'rgba(23,36,43,0)'], locations: [0, 0.48, 0.76, 1] },
  picture: {
    colors: ['rgba(23,36,43,0.56)', 'rgba(23,36,43,0.5)', 'rgba(23,36,43,0.26)', 'rgba(23,36,43,0.08)', 'rgba(23,36,43,0)'],
    locations: [0, 0.4, 0.62, 0.82, 1],
  },
} as const;

const styles = StyleSheet.create({
  black: { backgroundColor: BLACK },
  sheet: { flex: 1, overflow: 'hidden', borderRadius: radii.lg },
  unseen: { opacity: 0 },
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.lg, backgroundColor: '#17242B' },
  head: { position: 'absolute', paddingHorizontal: spacing.ms, paddingTop: spacing.sm, gap: spacing.sm },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  ground: { bottom: -(spacing.xxl + spacing.md) },
  picture: { bottom: -(spacing.xxl + spacing.xl) },
  bars: {},
  bar: { flex: 1, height: 3, borderRadius: radii.pill, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.38)' },
  full: { backgroundColor: ON_MEDIA.ink },
});
