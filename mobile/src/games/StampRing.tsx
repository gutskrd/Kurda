import { memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import {
  PAGE,
  ringCatches,
  ringFront,
  ringLoops,
  ringOffset,
  ringPlace,
  ringRadius,
  ringSettle,
  ringTowards,
  ringWrap,
  stampShapeFor,
  stampSvg,
} from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { ScrollView } from '../theme/Scroll';
import { useTheme } from '../theme/ThemeProvider';
import { DRAG_SLOP } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { letGo, untilCaught } from '../theme/settle';
import { layout, radii } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useNewest } from '../theme/useNewest';
import { useStood } from '../theme/useStood';
import { useStampSize } from './GameStamp';

/** One card on the ring, its words already in the reader's language. */
export interface RingItem {
  key: string;
  name: string;
  /** Said by a screen reader while the card is in front: what it is. */
  hint?: string;
}

/** How the front card is drawn: whether it is the front one, and whether its picture may move. */
export interface RingFace {
  front: boolean;
  moving: boolean;
}

/** The room between neighbouring stamps on the drum, from edge to edge (the website's `RING_GAP`). */
const RING_GAP = 28;
/** The depth of the view, in stamp widths: close enough that the sides turn visibly away. */
const RING_DEPTH = 3.4;
/** How far a finger travels to turn the ring by one stamp, in stamp widths. */
const DRAG_STAMP = 0.9;
/** How far past either end of an arc it gives under a finger. */
const END_GIVE = 0.3;
/** How far side stamps fade at their most turned, into a dark page and a light one. */
const FADE = { dark: 0.62, light: 0.4 } as const;
/** The spring that settles the ring on a stamp: quick, and damped so it never swings back. */
const SPRING = { stiffness: 170, damping: 26, mass: 1 } as const;
/**
 * The spring a stamp turns over on (the website's `FLIP_SPRING`): it moves the moment it is pressed, passes edge on in
 * about a seventh of a second and lands without swinging back, which would show the other side again.
 */
const FLIP_SPRING = { stiffness: 120, damping: 22, mass: 1 } as const;
/** Space between the covers in the row under the ring; each one reaches half of it. */
const INDEX_GAP = 4;
/** A cover's size in the row, and the smallest it gives way to before the row scrolls instead of breaking in two. */
const DOT = 40;
const DOT_MIN = 32;
/** Room around the row for the front cover's lift, which a scrolling row would otherwise cut. */
const INDEX_PAD = 4;
/** A scrolling row keeps room above and below for its smallest covers' reach, so it does not cut it off. */
const INDEX_ROOM = reachRoom((MIN_TOUCH_TARGET - DOT_MIN) / 2);
/** Room above and below the stamp for its light; a stamp turning over grows past it for a moment, uncut. */
const STAGE_PAD = 16;

/**
 * The games' stamps on a turning drum, as on the website (web/src/games/StampRing.tsx) from the shared stamp-ring.ts.
 * The front card faces the reader, its neighbours turn away and fade, and cards on the far side show their backs. A swipe or a flick turns it and it settles on a card, with a light tick as
 * each one comes to the front; pressing a side card brings it round, pressing the front one turns it over, and the row
 * of covers under it goes straight to any card.
 *
 * Every stamp's place follows one position through the shared maths, on the phone's own engine, so the ring stays under
 * the finger while the app is busy. Native views keep no shared depth, so each stamp carries its own perspective, shows
 * its face or its back by which way it is turned, and the stamps nearest the front are drawn last. A touch on a turning ring catches it, as a scrolling list is caught. For a screen reader the ring is
 * one adjustable control: swiping up or down turns it, and the front card's hint is its hint.
 */
export function StampRing<T extends RingItem>({
  items,
  front,
  onFront,
  width,
  stageWidth,
  rtl,
  label,
  face,
  back: backOf,
  thumb,
  tint,
  moving = true,
  testID,
  children,
}: {
  items: readonly T[];
  front: number;
  /** Called as another card reaches the front, by any means. */
  onFront: (index: number) => void;
  width: number;
  /** The width of the view the drum is seen through. */
  stageWidth: number;
  rtl: boolean;
  /** What the ring holds, for a screen reader. */
  label: string;
  face: (item: T, state: RingFace) => ReactNode;
  /** The words on the back, in `ink` on a stamp's paper. */
  back: (item: T, ink: string) => ReactNode;
  /** The card's small cover in the row under the ring. */
  thumb: (item: T) => ReactNode;
  /** The colour that rings the front card's cover in the row. */
  tint: (item: T) => string;
  /** Whether the front card's picture moves: while the screen is the one being looked at. */
  moving?: boolean;
  testID?: string;
  /** What is done with the front card, laid between the ring and the row of covers. */
  children?: ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const { scheme, colors } = useTheme();
  const count = items.length;
  const stamp = useStampSize(width, true);
  const height = stamp.height;
  const radius = ringRadius(width, RING_GAP, count);
  const depth = Math.round(width * RING_DEPTH);
  const sign = rtl ? -1 : 1;
  // The covers keep to one line between the gutters: smaller first, and scrolling only past their smallest.
  const indexRoom = stageWidth - (layout.gutter + INDEX_PAD) * 2;
  const dot = Math.max(DOT_MIN, Math.min(DOT, Math.floor((indexRoom - INDEX_GAP * (count - 1)) / count)));
  const indexScrolls = dot * count + INDEX_GAP * (count - 1) > indexRoom;
  const indexScroll = useRef<ScrollView>(null);
  const fade = FADE[scheme];
  const [flipped, setFlipped] = useState(false);
  const stood = useStood();

  const position = useSharedValue(front);
  const flip = useSharedValue(0);
  /** The stamp in front, which is the one that turns over with `flip`. */
  const facing = useSharedValue(front);
  /** The stamp a spring is taking the ring to; none while it stands or a finger has it. */
  const heading = useSharedValue<number | null>(null);
  const from = useSharedValue(front);
  const movedAt = useSharedValue(0);
  const caught = useSharedValue(false);
  // The front the page was last told of.
  const shown = useRef(front);

  // Another stamp in front: a tick for the hand, and the page told.
  const arrive = useSteady((index: number) => {
    shown.current = index;
    setFlipped(false);
    haptic('select');
    onFront(index);
  });
  useAnimatedReaction(
    () => ringFront(position.get(), count),
    (index) => {
      if (index === facing.get()) return;
      facing.set(index);
      // The stamp leaving the front lies face up at once, and the new one starts so.
      cancelAnimation(flip);
      flip.set(0);
      scheduleOnRN(arrive, index);
    },
  );

  // The ring is laid out again whenever its stamps change, standing still on the page's front stamp: a list that grows
  // as the learning games arrive never turns the ring by itself, and no tick is felt for it.
  const layOut = useEffectEvent(() => {
    shown.current = front;
    scheduleOnUI(() => {
      'worklet';
      cancelAnimation(position);
      cancelAnimation(flip);
      heading.set(null);
      facing.set(front);
      flip.set(0);
      position.set(front);
    });
  });
  // On the front of the moment; a later front is a turn, handled below.
  useLayoutEffect(() => layOut(), [count]);

  /** Springs the ring to `target`, starting at `velocity` stamps a second. */
  const go = useCallback(
    (target: number, velocity = 0): void => {
      'worklet';
      heading.set(target);
      position.set(
        withSpring(target, { ...SPRING, velocity }, (finished) => {
          'worklet';
          if (!finished) return;
          heading.set(null);
          // A closed ring is brought back into one turn, which looks the same and keeps the numbers small.
          if (ringLoops(count)) position.set(ringWrap(target, count));
        }),
      );
    },
    [heading, position, count],
  );

  // A front the page chose itself turns the ring to it; one the ring reported is where it already is. It is checked in the
  // same commit as the layout, so a press that lands before the next frame is not undone by a front already met.
  const meet = useEffectEvent(() => {
    if (front !== shown.current) go(ringTowards(position.get(), front, count));
  });
  useLayoutEffect(() => meet(), [front]);

  // The stamp turns over on its own hinge, and back when another comes round.
  useEffect(() => {
    flip.set(withSpring(flipped ? 1 : 0, FLIP_SPRING));
  }, [flipped, flip]);

  const bring = (index: number): void => {
    setFlipped(false);
    go(ringTowards(position.get(), index, count));
  };
  const turn = (by: number): void => {
    const now = heading.get() ?? Math.round(position.get());
    bring(ringWrap(now + by, count));
  };

  // A sideways swipe turns the ring and leaves upright ones to the page; a flick carries on and settles.
  const stampPx = width * DRAG_STAMP;
  const lieFlat = useSteady(() => setFlipped(false));
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(count > 1)
        .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .failOffsetY([-DRAG_SLOP, DRAG_SLOP])
        .onBegin(() => {
          // A touch on a ring still seen turning catches it and is not a press on a stamp; once the ring is still to the
          // eye, the touch is the stamp's, while the spring finishes its last hair unseen.
          caught.set(ringCatches(position.get(), heading.get()));
          if (caught.get()) cancelAnimation(position);
        })
        .onStart((e) => {
          cancelAnimation(position);
          heading.set(null);
          from.set(position.get() + (untilCaught(e.translationX, DRAG_SLOP) / stampPx) * sign);
          scheduleOnRN(lieFlat);
        })
        .onUpdate((e) => {
          const to = from.get() - (e.translationX / stampPx) * sign;
          // An arc gives a little past its ends and no further, so it is felt to stop.
          const held = Math.max(0, Math.min(count - 1, to));
          position.set(ringLoops(count) ? to : held + (to - held) * END_GIVE);
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          const velocity = -(letGo(e.velocityX, movedAt.get()) / stampPx) * sign;
          go(ringSettle(position.get(), velocity, count), velocity);
        })
        .onFinalize((_, turned) => {
          if (!turned && caught.get()) go(ringSettle(position.get(), 0, count));
        }),
    [caught, count, from, go, heading, lieFlat, movedAt, position, sign, stampPx],
  );

  // The back of a stamp: the same perforated paper in the page's dark slate, a step above it by night. Only the front
  // card is drawn with one, so turning the ring draws no backs nobody sees.
  const back = useMemo(() => {
    const slate = PAGE[scheme];
    const paper = scheme === 'dark' ? slate.high : slate.ink;
    const ink = scheme === 'dark' ? slate.ink : slate.page;
    return { xml: stampSvg({ width, height, paper, glow: 'none', strength: 0, ...stampShapeFor(width) }), ink };
  }, [scheme, width, height]);

  // The page's drawings reach each card through one steady pair of functions, so a card is drawn again only when its
  // own item, place or front changes.
  const drawn = useRef({ face, backOf });
  useNewest(drawn, { face, backOf });
  const drawFace = useCallback((item: RingItem, state: RingFace) => drawn.current.face(item as T, state), []);
  const drawBack = useCallback((item: RingItem, ink: string) => drawn.current.backOf(item as T, ink), []);

  // What a stamp needs to know of the ring to find its own place on it.
  const drum = useMemo<Drum>(() => ({ position, flip, facing, count, depth, radius, sign, fade }), [position, flip, facing, count, depth, radius, sign, fade]);
  const stageHeight = height + STAGE_PAD * 2;
  const current = items[front];
  const place = (i: number): string => t('games.ring.place', { n: i + 1, total: count });

  // One handler for every card, so a stamp that has not changed is not drawn again: the front one turns over, any
  // other is brought round.
  // Turning the front stamp over is felt as a light knock, as the website's press is.
  const turnOver = (): void => {
    haptic('tap');
    setFlipped((was) => !was);
  };
  const press = useRef((_index: number): void => undefined);
  useNewest(press, (index) => {
    if (caught.get()) return;
    if (index === front) turnOver();
    else bring(index);
  });
  const pressCard = useCallback((index: number) => press.current(index), []);

  const onAction = (e: AccessibilityActionEvent): void => {
    if (e.nativeEvent.actionName === 'increment') turn(1);
    else if (e.nativeEvent.actionName === 'decrement') turn(-1);
    else if (e.nativeEvent.actionName === 'activate') turnOver();
  };

  const covers = items.map((item, i) => (
    <Pressable
      key={item.key}
      onPress={() => bring(i)}
      accessibilityRole="button"
      accessibilityLabel={`${place(i)}: ${item.name}`}
      accessibilityState={{ selected: i === front }}
      testID={`pick-${item.key}`}
      style={[styles.dot, { width: dot, height: dot }, i === front ? [styles.dotFront, { borderColor: tint(item) }] : null]}
    >
      {thumb(item)}
    </Pressable>
  ));

  return (
    <View style={styles.ring}>
      <GestureDetector gesture={drag}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={current ? { text: `${place(front)}: ${current.name}` } : undefined}
          accessibilityHint={current?.hint}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={onAction}
          testID={testID}
          style={[styles.stage, { width: stageWidth, height: stageHeight }]}
        >
          {items.map((item, i) => (
            <RingCard
              key={item.key}
              item={item}
              drum={drum}
              width={width}
              height={height}
              left={(stageWidth - width) / 2}
              top={STAGE_PAD}
              // The stamps nearest the front are drawn over those further round.
              layer={100 - Math.round(Math.abs(ringOffset(i, front, count)) * 2)}
              isFront={i === front}
              // The far side of the ring is out of sight, so its pictures are made once the page stands.
              drawn={stood || Math.abs(ringPlace(ringOffset(i, front, count), count).angle) < 90}
              moving={moving}
              back={back}
              veilColour={colors.background}
              index={i}
              onPress={pressCard}
              drawFace={drawFace}
              drawBack={drawBack}
            />
          ))}
        </View>
      </GestureDetector>

      {children}

      {/* Every card's cover in a row: where the ring stands, and a way straight to any card. */}
      {count > 1 ? (
        <ReachGroup gap={INDEX_GAP}>
          {indexScrolls ? (
            <ScrollView
              ref={indexScroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[{ width: stageWidth }, INDEX_ROOM.scroller]}
              contentContainerStyle={[styles.index, styles.indexScrolling, INDEX_ROOM.content, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
              // A right-to-left row starts at its far end, where its first cover is.
              onContentSizeChange={() => (rtl ? indexScroll.current?.scrollToEnd({ animated: false }) : undefined)}
            >
              {covers}
            </ScrollView>
          ) : (
            <View style={[styles.index, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>{covers}</View>
          )}
        </ReachGroup>
      ) : null}
    </View>
  );
}

/** The ring as each of its cards sees it: where it stands and how far its front stamp is turned over, and its shape. */
interface Drum {
  position: SharedValue<number>;
  flip: SharedValue<number>;
  facing: SharedValue<number>;
  count: number;
  /** How far the reader stands from it. */
  depth: number;
  radius: number;
  /** 1 on a page read from the left, -1 on one read from the right. */
  sign: 1 | -1;
  /** How deep the page's colour lies over a stamp turned fully away. */
  fade: number;
}

/**
 * One card on the drum, which finds its own place from where the ring stands. A render (another card reaching the front)
 * changes only its layer and whether it has a back; the phone's engine keeps turning it meanwhile.
 */
const RingCard = memo(function RingCard({
  item,
  index,
  drum,
  width,
  height,
  left,
  top,
  layer,
  isFront,
  drawn,
  moving,
  back,
  veilColour,
  onPress,
  drawFace,
  drawBack,
}: {
  item: RingItem;
  index: number;
  drum: Drum;
  width: number;
  height: number;
  left: number;
  top: number;
  layer: number;
  isFront: boolean;
  /** Whether its picture is made yet. */
  drawn: boolean;
  moving: boolean;
  back: { xml: string; ink: string };
  veilColour: string;
  onPress: (index: number) => void;
  drawFace: (item: RingItem, state: RingFace) => ReactNode;
  drawBack: (item: RingItem, ink: string) => ReactNode;
}): React.JSX.Element {
  const { position, flip, facing, count, depth, radius, sign, fade } = drum;
  const place = useDerivedValue(() => ringPlace(ringOffset(index, position.get(), count), count));
  /** How far this stamp is turned over on its own hinge: only the front one ever is. */
  const over = useDerivedValue(() => (facing.get() === index ? flip.get() : 0));
  const stands = useAnimatedStyle(() => {
    const at = place.get();
    // Nearer is larger, seen from the reader's place.
    const near = depth / (depth - at.depth * radius);
    return {
      transform: [
        { perspective: depth },
        { translateX: at.across * radius * near * sign },
        { scale: near },
        { rotateY: `${at.angle * sign}deg` },
        { rotateY: `${over.get() * 180 * sign}deg` },
      ],
    };
  });
  // A stamp turned past a quarter shows no face, and one turning over shows it until half way.
  const faceUp = useAnimatedStyle(() => ({ opacity: place.get().shown && Math.abs(place.get().angle) < 90 && over.get() <= 0.5 ? 1 : 0 }));
  // The veil of the page's colour over a stamp turning away; the stamp itself stays opaque.
  const veiled = useAnimatedStyle(() => ({ opacity: place.get().shade * fade }));
  const backUp = useAnimatedStyle(() => ({ opacity: over.get() > 0.5 ? 1 : 0 }));
  return (
    <Animated.View style={[styles.card, { width, height, left, top, zIndex: layer }, stands]}>
      <Animated.View style={[StyleSheet.absoluteFill, faceUp]}>
        {drawn ? drawFace(item, { front: isFront, moving: moving && isFront }) : null}
        <Animated.View pointerEvents="none" style={[styles.veil, { backgroundColor: veilColour }, veiled]} />
      </Animated.View>
      {/* Only the front card has a back, drawn mirrored so it reads the right way round once the card is over. */}
      {isFront ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.back, backUp]}>
          <SvgXml xml={back.xml} width={width} height={height} style={StyleSheet.absoluteFill} />
          <View style={[styles.backWords, { padding: Math.round(width * 0.13) }]}>{drawBack(item, back.ink)}</View>
        </Animated.View>
      ) : null}
      <Pressable style={StyleSheet.absoluteFill} reach="none" haptic={false} onPress={() => onPress(index)} testID={`ring-${item.key}`} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  ring: { alignItems: 'center', gap: 12 },
  // Not clipped: the screen's own edges cut the neighbours, and a stamp turning over grows past the stage for a moment.
  stage: { overflow: 'visible' },
  card: { position: 'absolute' },
  back: { transform: [{ scaleX: -1 }] },
  // Reaches past the stamp's edge to take its light down with it.
  veil: { position: 'absolute', top: -12, left: -12, right: -12, bottom: -12 },
  backWords: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  index: { justifyContent: 'center', gap: INDEX_GAP, padding: INDEX_PAD },
  indexScrolling: { paddingHorizontal: layout.gutter },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', opacity: 0.55 },
  // The game in front: full strength, a little larger, ringed in its own hue.
  dotFront: { opacity: 1, transform: [{ scale: 1.08 }] },
});
