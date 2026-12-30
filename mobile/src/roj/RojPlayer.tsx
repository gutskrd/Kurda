import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_W, firstUnseen, rojMillis, rojWords, shouldDismiss, type RojDay, type RojItem } from '@kurda/shared';
import { decorative, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useScreenReader } from '../a11y/useScreenReader';
import type { Translate } from '../api/errors';
import { haptic, stayStill } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ScrollView } from '../theme/Scroll';
import { DRAG_SLOP, duration } from '../theme/motion';
import { leaveMs } from '../theme/sheetMotion';
import { ON_MEDIA } from '../theme/MediaGlass';
import { fetchAhead } from '../theme/Picture';
import { Pressable, ReachReset } from '../theme/Pressable';
import { glide, letGo, settle } from '../theme/settle';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useTakesTouch } from '../theme/useTakesTouch';
import { useRojClock } from './clock';
import { useFilms } from './film/films';
import { FilmSound, RojFilm, useFilmsByThemselves, type Playable } from './film/RojFilm';
import { rojLabel } from './RojCard';
import { isPainted } from './make';
import { RojOver, RojPaint, RojStill } from './RojPicture';
import { RojShots, WithPhoto, sidesOf } from './RojShots';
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
  head: (shown: Shown) => ReactNode;
  foot: (shown: Shown, stage: Stage) => ReactNode;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const rtl = dir.row === 'row-reverse';
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const reader = useScreenReader();
  const stage = useMemo(() => stageFor(screen, insets.top), [screen, insets.top]);

  const [at, setAt] = useState(start);
  const [pressing, setPressing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [turning, setTurning] = useState(false);
  const [pulling, setPulling] = useState(false);
  // Which Roj has its picture there, or could not get it.
  const [ready, setReady] = useState<{ id: string; ok: boolean } | null>(null);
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
  const settled = item ? readable || ready?.id === id || going === id : false;
  const holding = id !== '' && held === id;

  const url = item?.video?.url ?? null;
  /** A video that was asked for: by itself, unless the reader has that off, is under 18 or hears the screen read. */
  const itself = useFilmsByThemselves() && !reader;
  const [asked, setAsked] = useState<string | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  const film = url !== null && lost !== id;
  const plays = film && (itself || asked === id);
  const trade = (): void => {
    haptic('select');
    setTraded(traded === id ? null : id);
  };

  const scroller = useRef<ScrollView>(null);
  /** Which page lies where: from the right in a language read from the right. */
  const pageAt = (d: number): number => (rtl ? days.length - 1 - d : d);

  // The page looked at stays in sight when the window changes its size, as on a folding phone.
  const stay = useEffectEvent(() => scroller.current?.scrollTo({ x: pageAt(dayAt) * screen.width, animated: false }));
  useEffect(() => stay(), [screen.width]);

  const go = (step: 1 | -1): void => {
    const next = stepped(days, { day: dayAt, item: itemAt }, step, (d) => firstUnseen(days[d]?.items ?? []));
    if (!next) {
      onClose();
      return;
    }
    if (next.day !== dayAt) scroller.current?.scrollTo({ x: pageAt(next.day) * screen.width, animated: !reduce });
    setAt(next);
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
  const ahead = day?.items[itemAt + 1] ?? days[dayAt + 1]?.items[firstUnseen(days[dayAt + 1]?.items ?? [])];
  useEffect(() => {
    fetchAhead([ahead?.picture, ahead?.face]);
  }, [ahead?.picture, ahead?.face]);
  const films = useFilms([
    { id, url },
    { id: ahead?.id ?? '', url: itself ? ahead?.video?.url : null },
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
    if (to !== dayAt) setAt({ day: to, item: firstUnseen(days[to]!.items) });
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
          onMomentumScrollEnd={onTurned}
          // each page is the whole screen, so nothing it holds reaches past it
          style={PAGE_ROOM.scroller}
          contentContainerStyle={PAGE_ROOM.content}
        >
          {(rtl ? [...days].reverse() : days).map((d) => {
            const i = days.indexOf(d);
            const near = Math.abs(i - dayAt) <= 1;
            return (
              <View key={d.user.id} style={{ width: screen.width, height: screen.height }}>
                {i === dayAt ? (
                  <Pressable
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
                    accessibilityLabel={spoken}
                    accessibilityActions={[
                      { name: 'increment', label: t('roj.next') },
                      { name: 'decrement', label: t('roj.back') },
                      // The small side lies inside this one element, where an iPhone's reader does not go.
                      ...(twoSided ? [{ name: 'trade', label: swapLabel(t, item) }] : []),
                    ]}
                    onAccessibilityAction={({ nativeEvent: { actionName } }) => (actionName === 'trade' ? trade() : go(actionName === 'decrement' ? -1 : 1))}
                    testID="roj-stage"
                    style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]}
                  >
                    <Playing
                      key={item.id}
                      item={item}
                      owner={whose(day)}
                      stage={stage}
                      swapped={opensOnWords(item) !== (traded === id)}
                      onSwap={trade}
                      onHold={(on) => setHeld(on ? id : null)}
                      failed={ready?.id === id && !ready.ok}
                      onReady={(ok) => setReady({ id, ok })}
                      film={
                        film
                          ? {
                              player: films.get(id),
                              asked: plays,
                              onAsk: () => setAsked(id),
                              running: plays && watching,
                              onGoing: (now) => setGoing((was) => (now ? id : was === id ? null : was)),
                              onEnd: () => (reader ? setAsked(null) : go(1)),
                              onLost: () => setLost(id),
                              onLeft: onWatched && ((ms, ended) => onWatched(item.id, ms, ended)),
                            }
                          : null
                      }
                    />
                  </Pressable>
                ) : near ? (
                  <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} {...decorative()}>
                    <RojStill item={d.items[firstUnseen(d.items)]!} width={stage.width} owner={whose(d)} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
        {!cleared ? (
          <>
            <View style={[styles.head, { top: stage.top, left: stage.left, width: stage.width }]} pointerEvents="box-none">
              <LinearGradient colors={HEAD_SHADE} locations={[0, 0.6, 1]} style={styles.shade} pointerEvents="none" {...decorative()} />
              <Bars total={day.items.length} at={itemAt} progress={progress} rtl={rtl} />
              {head(shown)}
            </View>
            {film ? <FilmSound style={{ top: stage.top + SOUND_TOP, [rtl ? 'left' : 'right']: stage.left + spacing.ms }} /> : null}
            {foot(shown, stage)}
          </>
        ) : null}
      </Moving.View>
      </GestureDetector>
    </ReachReset>
  );
}

const whose = ({ user }: RojDay): string => user.displayName || user.username;
/** Whether the words are what is seen first: their maker said so, or the photo beside them is gone. */
const opensOnWords = ({ layers: { page }, picture }: RojItem): boolean => page !== undefined && (page.first === true || picture === null);
const swapLabel = (t: Translate, { layers }: RojItem): string => t(layers.page ? 'roj.swapPage' : 'roj.swap');

const PAGE_ROOM = reachRoom(0);
/** Under the bars, the name and the way out. */
const SOUND_TOP = 76;
/** How long a finger rests before the screen clears for the picture. */
const HOLD_MS = 220;

/** The one being looked at: its sides and what lies over the photo, with a wheel until the picture is there. */
function Playing({
  item,
  owner,
  stage,
  swapped,
  onSwap,
  onHold,
  failed,
  onReady,
  film,
}: {
  item: RojItem;
  owner: string;
  stage: Stage;
  /** The second side is the large one. */
  swapped: boolean;
  onSwap: () => void;
  /** A finger is on the small side, or has left it. */
  onHold: (held: boolean) => void;
  failed: boolean;
  onReady: (ok: boolean) => void;
  /** Its video, where it has one that may be played. */
  film: Playable | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const [here, setHere] = useState(isPainted(item.kind));
  /** Where the one who looks has put the small side, which nobody else sees. */
  const [corner, setCorner] = useState(item.layers.corner);
  const words = swapped && item.layers.page !== undefined;
  const scale = stage.width / ROJ_W;
  return (
    <>
      {isPainted(item.kind) ? (
        <RojPaint item={item} width={stage.width} owner={owner} />
      ) : (
        <RojShots
          sides={sidesOf(item)}
          corner={corner}
          onCorner={setCorner}
          onHold={onHold}
          scale={scale}
          swapped={swapped}
          onSwap={onSwap}
          swapLabel={swapLabel(t, item)}
          onLoad={() => {
            setHere(true);
            onReady(true);
          }}
          onError={() => onReady(false)}
        />
      )}
      {film ? <RojFilm {...film} /> : null}
      <WithPhoto away={words}>
        <RojOver layers={item.layers} scale={scale} />
      </WithPhoto>
      {words ? null : item.making && !here ? (
        <View style={styles.wait}>
          <Text style={styles.failed}>{t('roj.film.making')}</Text>
        </View>
      ) : film ? null : failed ? (
        <View style={styles.wait}>
          <Text style={styles.failed}>{t('roj.noPicture')}</Text>
        </View>
      ) : !here ? (
        <View style={styles.wait} pointerEvents="none">
          <ActivityIndicator color={ON_MEDIA.ink} />
        </View>
      ) : null}
    </>
  );
}

/** A bar for each Roj of the day: full behind, empty ahead, and the one now filling as its time passes. */
function Bars({ total, at, progress, rtl }: { total: number; at: number; progress: Animated.Value; rtl: boolean }): React.JSX.Element {
  const [wide, setWide] = useState(0);
  const from = rtl ? wide : -wide;
  return (
    // A memory of many days has a bar for each still: the gaps give way before the bars do.
    <View style={[styles.bars, { gap: total > 50 ? 1 : total > 20 ? 2 : 4, flexDirection: rtl ? 'row-reverse' : 'row' }]} {...decorative()}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={styles.bar} onLayout={i === at ? (e) => setWide(e.nativeEvent.layout.width) : undefined}>
          {i < at ? <View style={[StyleSheet.absoluteFill, styles.full]} /> : null}
          {i === at && wide > 0 ? (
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
          from.set(pull.get() - e.translationY);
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

/** Under the bars, the name and the time, so they read on a pale or a patterned ground too. */
const HEAD_SHADE = ['rgba(23,36,43,0.46)', 'rgba(23,36,43,0.24)', 'rgba(23,36,43,0)'] as const;

const styles = StyleSheet.create({
  black: { backgroundColor: BLACK },
  sheet: { flex: 1, overflow: 'hidden', borderRadius: radii.lg },
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.lg, backgroundColor: '#17242B' },
  head: { position: 'absolute', paddingHorizontal: spacing.ms, paddingTop: spacing.sm, gap: spacing.sm },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -spacing.xxl, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  bars: {},
  bar: { flex: 1, height: 3, borderRadius: radii.pill, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.38)' },
  full: { backgroundColor: ON_MEDIA.ink },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center', paddingHorizontal: spacing.lg },
});
