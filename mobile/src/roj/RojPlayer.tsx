import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Image, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_W, firstUnseen, rojMillis, rojWords, shouldDismiss, type RojDay, type RojItem } from '@kurda/shared';
import { decorative, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useScreenReader } from '../a11y/useScreenReader';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { DragSamples, releaseSpring, timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { ON_MEDIA } from '../theme/MediaGlass';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { useRojClock } from './clock';
import { RojGroundArt, RojOver, RojStill } from './RojPicture';
import { RojShots } from './RojShots';
import { stageFor, stepped, tapStep, type Place, type Stage } from './stage';
import { useWordSound } from './wordSound';

/**
 * A day played full screen: one Roj after another, each with its bar filling along the top. A tap goes on, a tap where
 * reading starts goes back, a finger held down stops the time and clears the screen, a swipe sideways turns to the next
 * person, and pulling down takes the day away under the finger. With a screen reader on, nothing moves by itself. The
 * same player shows a friend's day, your own and a memory; `head` and `foot` are what belongs to each.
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
  onClose: () => void;
  head: (shown: Shown) => ReactNode;
  foot: (shown: Shown, room: number) => ReactNode;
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

  // One may have ended or been taken away since the day was opened.
  const dayAt = Math.min(at.day, days.length - 1);
  const day = days[dayAt];
  const itemAt = day ? Math.min(at.item, day.items.length - 1) : -1;
  const item = day?.items[itemAt];
  const id = item?.id ?? '';
  const settled = item ? item.kind === 'words' || ready?.id === id : false;

  const scroller = useRef<ScrollView>(null);
  /** Which page lies where: from the right in a language read from the right. */
  const pageAt = (d: number): number => (rtl ? days.length - 1 - d : d);

  const go = (step: 1 | -1): void => {
    const next = stepped(days, { day: dayAt, item: itemAt }, step, (d) => firstUnseen(days[d]?.items ?? []));
    if (!next) {
      onClose();
      return;
    }
    if (next.day !== dayAt) scroller.current?.scrollTo({ x: pageAt(next.day) * screen.width, animated: !reduce });
    setAt(next);
  };

  const running = settled && awake && !reader && !waiting && !pressing && !turning && !pulling;
  const progress = useRojClock(`${dayAt}:${id}`, item ? rojMillis(item.layers, item.kind) : 1, running, () => go(1));

  const tellSeen = useEffectEvent(() => {
    if (day && item) onSeen?.({ day, item, n: itemAt + 1 });
  });
  useEffect(() => {
    if (settled && id) tellSeen();
  }, [settled, id]);

  // The next picture is fetched while this one is looked at.
  const ahead = day?.items[itemAt + 1] ?? days[dayAt + 1]?.items[firstUnseen(days[dayAt + 1]?.items ?? [])];
  useEffect(() => {
    for (const uri of [ahead?.picture, ahead?.face]) {
      if (uri && typeof Image.prefetch === 'function') void Image.prefetch(uri).catch(() => undefined);
    }
  }, [ahead?.picture, ahead?.face]);

  // Nothing left to show: the last one ended, or was deleted.
  const over = !item;
  const leave = useEffectEvent(onClose);
  useEffect(() => {
    if (over) leave();
  }, [over]);

  const { pull, handlers } = usePullAway({ height: screen.height, reduce, onPull: setPulling, onAway: onClose });

  if (!day || !item) return null;
  const shown: Shown = { day, item, n: itemAt + 1 };
  const words = rojWords(item.layers);
  const spoken = [
    t(item.kind === 'words' ? 'roj.a11y.words' : item.kind === 'rubiru' ? 'roj.a11y.rubiru' : 'roj.a11y.photo', { name: day.user.displayName || day.user.username }),
    words,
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

  const scale = pull.interpolate({ inputRange: [0, screen.height], outputRange: [1, 0.8], extrapolate: 'clamp' });
  const shade = pull.interpolate({ inputRange: [0, screen.height * 0.6], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <ReachReset>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.black, { opacity: shade }]} />
      <Animated.View style={[styles.sheet, { transform: [{ translateY: pull }, { scale }] }]} {...handlers} onAccessibilityEscape={onClose} accessibilityViewIsModal>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          scrollEnabled={days.length > 1 && !pulling}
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
                    onLongPress={() => setCleared(true)}
                    delayLongPress={HOLD_MS}
                    onPress={(e) => go(tapStep(e.nativeEvent.locationX, stage.width, rtl))}
                    accessibilityRole="image"
                    accessibilityLabel={spoken}
                    accessibilityActions={[
                      { name: 'increment', label: t('roj.next') },
                      { name: 'decrement', label: t('roj.back') },
                    ]}
                    onAccessibilityAction={(e) => go(e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
                    testID="roj-stage"
                    style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]}
                  >
                    <Playing key={item.id} item={item} stage={stage} failed={ready?.id === id && !ready.ok} onReady={(ok) => setReady({ id, ok })} />
                  </Pressable>
                ) : near ? (
                  <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} {...decorative()}>
                    <RojStill item={d.items[firstUnseen(d.items)]!} width={stage.width} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
        {!cleared ? (
          <>
            <View style={[styles.head, { top: stage.top, left: stage.left, width: stage.width }]} pointerEvents="box-none">
              <Bars total={day.items.length} at={itemAt} progress={progress} rtl={rtl} />
              {head(shown)}
            </View>
            {foot(shown, stage.below)}
          </>
        ) : null}
      </Animated.View>
    </ReachReset>
  );
}

const PAGE_ROOM = reachRoom(0);
/** How long a finger rests before the screen clears for the picture. */
const HOLD_MS = 220;

/** The one being looked at: its pictures and what lies over them, with a wheel until the picture is there. */
function Playing({ item, stage, failed, onReady }: { item: RojItem; stage: Stage; failed: boolean; onReady: (ok: boolean) => void }): React.JSX.Element {
  const { t } = useI18n();
  const [swapped, setSwapped] = useState(false);
  const [here, setHere] = useState(item.kind === 'words');
  const say = useWordSound(item.layers.word?.id ?? null);
  const scale = stage.width / ROJ_W;
  return (
    <>
      {item.kind === 'words' ? (
        <RojGroundArt ground={item.ground ?? 'meadow'} width={stage.width} />
      ) : (
        <RojShots
          picture={item.picture}
          face={item.face}
          corner={item.layers.corner}
          scale={scale}
          swapped={swapped}
          onSwap={() => setSwapped((s) => !s)}
          swapLabel={t('roj.swap')}
          onLoad={() => {
            setHere(true);
            onReady(true);
          }}
          onError={() => onReady(false)}
        />
      )}
      <RojOver layers={item.layers} scale={scale} onWord={say} wordLabel={t('roj.hearWord')} />
      {failed ? (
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
    <View style={[styles.bars, { flexDirection: rtl ? 'row-reverse' : 'row' }]} {...decorative()}>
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
function usePullAway({ height, reduce, onPull, onAway }: { height: number; reduce: boolean; onPull: (pulling: boolean) => void; onAway: () => void }) {
  const pull = useRef(new Animated.Value(0)).current;
  const samples = useRef(new DragSamples()).current;
  const latest = useRef({ height, reduce, onPull, onAway });
  useEffect(() => {
    latest.current = { height, reduce, onPull, onAway };
  });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 10 && g.dy > Math.abs(g.dx) * 1.5,
        onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 14 && g.dy > Math.abs(g.dx) * 1.5,
        onPanResponderGrant: () => {
          pull.stopAnimation();
          latest.current.onPull(true);
        },
        onPanResponderMove: (_, g) => {
          samples.add(g.dy);
          pull.setValue(Math.max(0, g.dy));
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          const { height: tall, reduce: still, onPull: say, onAway: away } = latest.current;
          const v = samples.velocity();
          if (shouldDismiss(g.dy, v, tall)) {
            if (still) away();
            else timing(pull, tall, duration.base).start(away);
            return;
          }
          say(false);
          releaseSpring(pull, 0, v).start();
        },
        onPanResponderTerminate: () => {
          latest.current.onPull(false);
          releaseSpring(pull, 0, 0).start();
        },
      }),
    [pull, samples],
  );
  return { pull, handlers: responder.panHandlers };
}

const styles = StyleSheet.create({
  black: { backgroundColor: BLACK },
  sheet: { flex: 1, overflow: 'hidden', borderRadius: radii.lg },
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.lg, backgroundColor: '#17242B' },
  head: { position: 'absolute', paddingHorizontal: spacing.ms, paddingTop: spacing.sm, gap: spacing.sm },
  bars: { gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: radii.pill, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.38)' },
  full: { backgroundColor: ON_MEDIA.ink },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center', paddingHorizontal: spacing.lg },
});
