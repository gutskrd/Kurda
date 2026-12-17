import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, ScrollView, StyleSheet, View, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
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
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { layout, radii } from '../theme/tokens';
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
/** How far side stamps fade at their most turned, into a dark page and a light one. */
const FADE = { dark: 0.62, light: 0.4 } as const;
/** The spring that settles the ring on a stamp: quick, and damped so it never swings back. */
const SPRING = { stiffness: 170, damping: 26, mass: 1 } as const;
/**
 * The spring a stamp turns over on (the website's `FLIP_SPRING`): it moves the moment it is pressed, passes edge on in
 * about a seventh of a second and lands without swinging back, which would show the other side again.
 */
const FLIP_SPRING = { stiffness: 120, damping: 22, mass: 1 } as const;
/** Points sampled across one turn for the drum's curves; enough that no step between them shows. */
const SAMPLES = 48;
/** Keeps the turned position positive before it is wrapped, which every platform wraps alike. */
const WINDINGS = 1000;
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
 * Every stamp's place follows one animated position through curves sampled from the shared maths, so a turn runs on
 * the native thread. The curves are built once for the ring's shape and kept across renders, so a page that re-renders
 * as another stamp reaches the front never re-attaches a moving stamp. Native views keep no shared depth, so each stamp
 * carries its own perspective, shows its face or its back by which way it is turned, and the stamps nearest the front
 * are drawn last. A touch on a turning ring catches it, as a scrolling list is caught. For a screen reader the ring is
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
  const reduceMotion = useReducedMotion();
  const count = items.length;
  const stamp = useStampSize(width, true);
  const height = stamp.height;
  const radius = ringRadius(width, RING_GAP, count);
  const depth = Math.round(width * RING_DEPTH);
  const sign = rtl ? -1 : 1;
  const loops = ringLoops(count);
  // The covers keep to one line between the gutters: smaller first, and scrolling only past their smallest.
  const indexRoom = stageWidth - (layout.gutter + INDEX_PAD) * 2;
  const dot = Math.max(DOT_MIN, Math.min(DOT, Math.floor((indexRoom - INDEX_GAP * (count - 1)) / count)));
  const indexScrolls = dot * count + INDEX_GAP * (count - 1) > indexRoom;
  const indexScroll = useRef<ScrollView>(null);
  const fade = FADE[scheme];
  const [flipped, setFlipped] = useState(false);

  const position = useRef(new Animated.Value(front)).current;
  const flip = useRef(new Animated.Value(0)).current;
  // Which stamp turns over with `flip`: 1 for the front one, 0 for the rest, set as the front changes so no curve is rebuilt.
  const turning = useMemo(() => Array.from({ length: count }, () => new Animated.Value(0)), [count]);
  // Where the ring stands and which stamp was last in front, read by the gestures between frames.
  const at = useRef(front);
  const shown = useRef(front);
  // Which spring is running and where it is taking the ring: a touch on a ring still seen turning catches it.
  const spin = useRef({ id: 0, running: false, target: front });
  const latest = useRef({ count, onFront, turning });
  latest.current = { count, onFront, turning };

  /** Puts `index` in front for the hinge: a stamp leaving the front lies face up at once, and the new one starts so. */
  const markFront = (index: number): void => {
    flip.stopAnimation();
    flip.setValue(0);
    latest.current.turning.forEach((value, i) => value.setValue(i === index ? 1 : 0));
  };

  // Every change of the position is followed here: the front stamp, a tick for the hand, and the page told.
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      at.current = value;
      const next = ringFront(value, latest.current.count);
      if (next === shown.current) return;
      shown.current = next;
      markFront(next);
      setFlipped(false);
      haptic('select');
      latest.current.onFront(next);
    });
    return () => position.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markFront reads the latest ring through refs
  }, [position]);

  // The ring is laid out again whenever its stamps change, standing still on the page's front stamp: a list that grows
  // as the learning games arrive never turns the ring by itself, and no tick is felt for it. It runs before the frame is
  // drawn, so the old front is never shown for a frame.
  useLayoutEffect(() => {
    position.stopAnimation();
    spin.current.running = false;
    shown.current = front;
    at.current = front;
    position.setValue(front);
    markFront(front);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- laid out on the front of the moment; a later front is a turn, handled below
  }, [count, position]);

  /** Springs the ring to `target`, at `velocity` stamps a second; a jump where motion is off. */
  const settle = (target: number, velocity = 0): void => {
    const done = (): void => {
      // A closed ring is brought back into one turn, which looks the same and keeps the numbers small.
      if (loops) position.setValue(ringWrap(target, count));
    };
    if (reduceMotion) {
      position.setValue(target);
      done();
      return;
    }
    const id = ++spin.current.id;
    spin.current.running = true;
    spin.current.target = target;
    Animated.spring(position, {
      toValue: target,
      velocity,
      ...SPRING,
      restDisplacementThreshold: 0.001,
      restSpeedThreshold: 0.001,
      useNativeDriver: true,
    }).start(({ finished }) => {
      // A spring stopped by the next one reports after that one has started, so only the latest clears the flag.
      if (spin.current.id === id) spin.current.running = false;
      if (finished) done();
    });
  };

  // A front the page chose itself turns the ring to it; one the ring reported is where it already is. It is checked in the
  // same commit as the layout, so a press that lands before the next frame is not undone by a front already met.
  useLayoutEffect(() => {
    if (front !== shown.current) settle(ringTowards(at.current, front, count));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a turn follows the front alone
  }, [front]);

  // The stamp turns over on its own hinge, and back when another comes round.
  useEffect(() => {
    if (reduceMotion) flip.setValue(flipped ? 1 : 0);
    else Animated.spring(flip, { toValue: flipped ? 1 : 0, ...FLIP_SPRING, useNativeDriver: true }).start();
  }, [flipped, flip, reduceMotion]);

  const bring = (index: number): void => {
    setFlipped(false);
    settle(ringTowards(at.current, index, count));
  };
  const turn = (by: number): void => {
    const from = Math.round(at.current);
    bring(ringWrap(loops ? from + by : Math.max(0, Math.min(count - 1, from + by)), count));
  };

  // A sideways swipe turns the ring and leaves upright ones to the page; a flick carries on and settles.
  const stampPx = width * DRAG_STAMP;
  const grabbed = useRef(0);
  const drag = useMemo(
    () =>
      PanResponder.create({
        // A touch on a ring still seen turning catches it, before the stamp under the finger takes it as a press; once
        // the ring is still to the eye, the touch is the stamp's, while the spring finishes its last hair unseen.
        onStartShouldSetPanResponderCapture: () => spin.current.running && ringCatches(at.current, spin.current.target),
        onMoveShouldSetPanResponder: (_, g) => count > 1 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderGrant: () => {
          spin.current.running = false;
          position.stopAnimation((value) => (grabbed.current = value));
          setFlipped(false);
        },
        onPanResponderMove: (_, g) => {
          const to = grabbed.current - (g.dx / stampPx) * sign;
          // An arc gives a little past its ends and no further, so it is felt to stop.
          const held = Math.max(0, Math.min(count - 1, to));
          position.setValue(loops ? to : held + (to - held) * 0.3);
        },
        onPanResponderRelease: (_, g) => {
          const velocity = -((g.vx * 1000) / stampPx) * sign;
          settle(ringSettle(at.current, velocity, count), velocity);
        },
        onPanResponderTerminate: () => settle(ringSettle(at.current, 0, count)),
        onPanResponderTerminationRequest: () => false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt with the ring's shape; settle reads the same
    [count, stampPx, sign, loops, position],
  );

  // The drum's curves for one stamp's offset: where it stands across, how near, how turned and how faded.
  const curves = useMemo(() => {
    const span = loops ? count / 2 : count;
    const inputRange: number[] = [];
    for (let k = 0; k <= SAMPLES; k++) inputRange.push(-span + (2 * span * k) / SAMPLES);
    const placed = inputRange.map((offset) => ringPlace(offset, count));
    const near = placed.map((p) => depth / (depth - p.depth * radius));
    return {
      inputRange,
      across: placed.map((p, k) => p.across * radius * near[k]! * sign),
      near,
      angle: placed.map((p) => `${p.angle * sign}deg`),
      // Whether the face is towards the reader: a stamp turned past a quarter is not drawn, and only the front one has a back.
      facing: placed.map((p) => (p.shown && Math.abs(p.angle) < 90 ? 1 : 0)),
      // How deep the veil of the page's colour lies over a stamp turning away; the stamp itself stays opaque.
      veil: placed.map((p) => p.shade * fade),
    };
  }, [loops, count, depth, radius, sign, fade]);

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
  drawn.current = { face, backOf };
  const drawFace = useCallback((item: RingItem, state: RingFace) => drawn.current.face(item as T, state), []);
  const drawBack = useCallback((item: RingItem, ink: string) => drawn.current.backOf(item as T, ink), []);

  // Each stamp's moving parts, made once for the ring's shape: its place on the drum from the one position, and its own
  // hinge, which turns only while it is the front stamp.
  const parts = useMemo(
    () =>
      turning.map((mine, i) => {
        // How far round the stamp stands, in stamps from the front: wrapped on a closed ring.
        const offset = loops
          ? Animated.add(Animated.modulo(Animated.add(Animated.multiply(position, -1), i + count / 2 + count * WINDINGS), count), -count / 2)
          : Animated.add(Animated.multiply(position, -1), i);
        const curve = (outputRange: number[] | string[]) => offset.interpolate({ inputRange: curves.inputRange, outputRange, extrapolate: 'clamp' });
        const turned = Animated.multiply(flip, mine);
        // The face shows until the stamp is half over, then the back.
        const faceUp = turned.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] });
        return {
          transform: [
            { perspective: depth },
            { translateX: curve(curves.across) },
            { scale: curve(curves.near) },
            { rotateY: curve(curves.angle) },
            { rotateY: turned.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${180 * sign}deg`] }) },
          ],
          face: Animated.multiply(curve(curves.facing), faceUp),
          veil: curve(curves.veil),
          back: Animated.multiply(mine, Animated.add(1, Animated.multiply(faceUp, -1))),
        };
      }),
    [turning, loops, count, position, curves, flip, depth, sign],
  );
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
  press.current = (index) => (index === front ? turnOver() : bring(index));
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
      <View
        {...drag.panHandlers}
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
            parts={parts[i]!}
            width={width}
            height={height}
            left={(stageWidth - width) / 2}
            top={STAGE_PAD}
            // The stamps nearest the front are drawn over those further round.
            layer={100 - Math.round(Math.abs(ringOffset(i, front, count)) * 2)}
            isFront={i === front}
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

/** A card's moving parts, kept for as long as the ring keeps its shape. */
interface CardParts {
  transform: Animated.WithAnimatedValue<ViewStyle['transform']>;
  face: Animated.AnimatedNode;
  veil: Animated.AnimatedNode;
  back: Animated.AnimatedNode;
}

/**
 * One card on the drum. Its moving parts come in made, so a render (another card reaching the front) changes only its
 * layer and whether it has a back; the native thread keeps turning it meanwhile.
 */
const RingCard = memo(function RingCard({
  item,
  index,
  parts,
  width,
  height,
  left,
  top,
  layer,
  isFront,
  moving,
  back,
  veilColour,
  onPress,
  drawFace,
  drawBack,
}: {
  item: RingItem;
  index: number;
  parts: CardParts;
  width: number;
  height: number;
  left: number;
  top: number;
  layer: number;
  isFront: boolean;
  moving: boolean;
  back: { xml: string; ink: string };
  veilColour: string;
  onPress: (index: number) => void;
  drawFace: (item: RingItem, state: RingFace) => ReactNode;
  drawBack: (item: RingItem, ink: string) => ReactNode;
}): React.JSX.Element {
  return (
    <Animated.View style={[styles.card, { width, height, left, top, zIndex: layer, transform: parts.transform }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: parts.face }]}>
        {drawFace(item, { front: isFront, moving: moving && isFront })}
        <Animated.View pointerEvents="none" style={[styles.veil, { backgroundColor: veilColour, opacity: parts.veil }]} />
      </Animated.View>
      {/* Only the front card has a back, drawn mirrored so it reads the right way round once the card is over. */}
      {isFront ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.back, { opacity: parts.back }]}>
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
