import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, type TouchData } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { CUT_BOX, CUT_SHAPES, cutPath, rubberBand, type CutShape, type StickerCut } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useFontScale, useLargeText } from '../a11y/useFontScale';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Picture } from '../theme/Picture';
import { settle } from '../theme/settle';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { CLOSEST, cutByHand, filledAt, heldIn, lineOver, partInSquare, pixelAt, seenLine, wholeAt, zoomedAt, type Lie, type Part } from './cutFrame';

/**
 * Cutting a sticker out of a photo: the photo lies in a square, moved with a finger and brought closer with two, under one
 * of the ready shapes; or a finger draws round something in it. What is lit is the sticker, with the white edge it gets
 * (api stickers/cut.ts), so nothing has to be imagined.
 */
type Way = 'hand' | CutShape;
const WAYS: readonly Way[] = [...CUT_SHAPES, 'hand'];
const WAY_NAME: Readonly<Record<Way, TranslationKey>> = {
  hand: 'stickers.cut.hand',
  round: 'stickers.cut.round',
  square: 'stickers.cut.square',
  heart: 'letters.sticker.name.heart',
  flower: 'stickers.cut.flower',
  stamp: 'stickers.cut.stamp',
};

export interface Photo {
  uri: string;
  contentType: string;
  width: number;
  height: number;
}

/** The edge a finished sticker gets, as a share of the square. */
const EDGE = 0.022;
/** The least a finger moves for the line to follow it, in points. */
const STEP = 2.5;
/** The square on a large screen, in points. */
const WIDEST = 560;
/** One line of the words under it. */
const LINE = 22;
const EDGE_COLOR = '#FFFDF8';
const LINE_SHADE = 'rgba(0,0,0,0.4)';

const Line = Animated.createAnimatedComponent(Path);

interface Hold {
  x: number;
  y: number;
  apart: number;
  fingers: number;
  from: Lie;
}

export function CutPage({
  photo,
  busy,
  said,
  onCut,
  onClose,
  testID,
}: {
  /** Null while it is being fetched. */
  photo: Photo | null;
  busy: boolean;
  /** Why the last one was not made. */
  said: ReactNode;
  onCut: (part: Part, cut: StickerCut) => void;
  onClose: () => void;
  testID: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const fontScale = useFontScale({ max: 3 });
  const large = useLargeText();
  const [room, setRoom] = useState(0);
  const side = Math.min(room, WIDEST);
  const [way, setWay] = useState<Way>('round');
  const [byHand, setByHand] = useState<{ part: Part; cut: number[] } | null>(null);
  const [missed, setMissed] = useState(false);
  // Where the photo lies, or a spring is taking it.
  const lie = useRef<Lie>({ zoom: 1, x: 0, y: 0 });
  const ready = photo !== null && side > 0;

  /** The way changes at once, and the photo fills the square again where the new one needs it. */
  const choose = (next: Way): void => {
    if (next === way) return;
    haptic('select');
    setWay(next);
    setMissed(false);
  };

  const done = (): void => {
    if (!photo) return;
    if (way !== 'hand') onCut(partInSquare(lie.current, photo, side), way);
    else if (byHand) onCut(byHand.part, byHand.cut);
  };

  const hint = way === 'hand' ? (missed ? 'stickers.cut.allRound' : 'stickers.cut.drawRound') : 'stickers.cut.move';
  return (
    <View style={styles.fill}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <PressableScale onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.action} testID={`${testID}-close`}>
          <Icon name="close" size={24} color={colors.textPrimary} />
        </PressableScale>
        <ClayButton label={t('common.done')} onPress={done} tone="primary" size="compact" busy={busy} disabled={!ready || (way === 'hand' && !byHand)} testID={`${testID}-done`} />
      </View>
      <View style={styles.stage} onLayout={(e) => setRoom(Math.floor(Math.min(e.nativeEvent.layout.width - layout.gutter * 2, e.nativeEvent.layout.height)))}>
        <View style={[styles.square, { width: side, height: side, backgroundColor: colors.controlTrack }]} testID={`${testID}-frame`}>
          {ready ? (
            <UnderCut
              key={photo.uri}
              photo={photo}
              side={side}
              way={way}
              lie={lie}
              kept={byHand}
              onLine={(line) => {
                const made = cutByHand(line, photo);
                haptic(made ? 'tap' : 'error');
                setMissed(!made);
                if (made) setByHand(made);
                return made !== null;
              }}
              label={t('roj.make.photo')}
              testID={`${testID}-photo`}
            />
          ) : null}
        </View>
      </View>
      <View style={styles.foot}>
        {/* It keeps its height, so the photo stays where it is while the words change. */}
        <View style={[styles.words, { minHeight: LINE * fontScale * (large ? 3 : 2) }]}>
          {said ?? (
            <Text style={[styles.hint, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID={`${testID}-hint`}>
              {t(hint)}
            </Text>
          )}
        </View>
        <View style={[styles.ways, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('stickers.cut')}>
          {WAYS.map((one) => (
            <PressableScale
              key={one}
              onPress={() => choose(one)}
              accessibilityRole="radio"
              accessibilityState={{ checked: one === way }}
              aria-checked={one === way}
              accessibilityLabel={t(WAY_NAME[one])}
              style={[styles.way, { backgroundColor: one === way ? colors.chosenFill : colors.controlTrack, borderColor: one === way ? colors.chosenEdge : 'transparent' }]}
              testID={`${testID}-${one}`}
            >
              {one === 'hand' ? (
                <Icon name="scissors" size={28} color={one === way ? colors.chosenInk : colors.textPrimary} />
              ) : (
                <Svg width={30} height={30} viewBox={`0 0 ${CUT_BOX} ${CUT_BOX}`}>
                  <Path d={cutPath(one)} fill={one === way ? colors.chosenInk : colors.textPrimary} />
                </Svg>
              )}
            </PressableScale>
          ))}
        </View>
      </View>
    </View>
  );
}

/** The photo in its square, what a finger does to it, and the cut over it. */
function UnderCut({
  photo,
  side,
  way,
  lie,
  kept,
  onLine,
  label,
  testID,
}: {
  photo: Photo;
  side: number;
  way: Way;
  lie: RefObject<Lie>;
  kept: { part: Part; cut: number[] } | null;
  /** A line was drawn, in the photo's pixels; whether it goes round something. */
  onLine: (line: number[]) => boolean;
  label: string;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const size = useMemo(() => ({ width: photo.width, height: photo.height }), [photo]);
  const k = wholeAt(size, side);
  const hand = way === 'hand';
  const least = hand ? 1 : filledAt(size);
  const [drawing, setDrawing] = useState(false);

  const line = useSharedValue<number[]>([]);
  const closed = useSharedValue(true);
  const hold = useSharedValue<Hold | null>(null);
  const place = useSharedValue(1);
  const across = useSharedValue(0);
  const down = useSharedValue(0);

  /** Puts the photo where this way of cutting can have it. */
  const put = useSteady((to: Lie, moving: boolean) => {
    const next = heldIn(to, size, side, least);
    lie.current = next;
    place.set(moving ? settle(next.zoom) : next.zoom);
    across.set(moving ? settle(next.x) : next.x);
    down.set(moving ? settle(next.y) : next.y);
  });
  const placed = useRef(false);
  useEffect(() => {
    put(placed.current ? lie.current : { zoom: least, x: 0, y: 0 }, placed.current);
    placed.current = true;
  }, [put, least, side, lie]);

  const stand = useSteady(() => {
    const made = kept ? seenLine(kept) : [];
    line.set(made);
    closed.set(true);
    setDrawing(false);
  });
  useEffect(() => stand(), [stand, kept]);

  const begun = useSteady(() => setDrawing(true));
  const ended = useSteady((points: number[]) => {
    if (!onLine(points)) stand();
  });
  const letGo = useSteady((to: Lie) => put(to, true));

  const gesture = useMemo(() => {
    const here = (): Lie => {
      'worklet';
      return { zoom: place.get(), x: across.get(), y: down.get() };
    };
    const held = (touches: readonly TouchData[]): Hold => {
      'worklet';
      const [a, b] = [touches[0]!, touches[1] ?? touches[0]!];
      return { x: (a.x + b.x) / 2 - side / 2, y: (a.y + b.y) / 2 - side / 2, apart: Math.hypot(a.x - b.x, a.y - b.y), fingers: touches.length, from: here() };
    };
    return Gesture.Manual()
      .onTouchesDown((e, state) => {
        state.activate();
        if (hand && e.numberOfTouches === 1) {
          const touch = e.allTouches[0]!;
          closed.set(false);
          line.set(pixelAt(touch, here(), size, side));
          scheduleOnRN(begun);
          return;
        }
        // A second finger moves the photo; the line the first one began was not meant.
        if (hand && !closed.get()) scheduleOnRN(stand);
        hold.set(held(e.allTouches));
      })
      .onTouchesMove((e) => {
        const was = hold.get();
        if (!was) {
          if (closed.get()) return;
          const [x, y] = pixelAt(e.allTouches[0]!, here(), size, side);
          const points = line.get();
          const step = STEP / (wholeAt(size, side) * place.get());
          if (Math.hypot(x - points[points.length - 2]!, y - points[points.length - 1]!) >= step) line.set([...points, x, y]);
          return;
        }
        const now = held(e.allTouches);
        if (now.fingers !== was.fingers) return hold.set(now);
        const asked = was.from.zoom * (was.apart > 0 && now.apart > 0 ? now.apart / was.apart : 1);
        const zoom = asked < least ? least * (1 - rubberBand(1 - asked / least, 1)) : asked > CLOSEST ? CLOSEST * (1 + rubberBand(asked / CLOSEST - 1, 1)) : asked;
        const free = zoomedAt(was.from, zoom, was);
        const to = { zoom, x: free.x + now.x - was.x, y: free.y + now.y - was.y };
        // Past its edge it follows ever less.
        const within = heldIn(to, size, side, least);
        place.set(zoom);
        across.set(within.x + rubberBand(to.x - within.x, side));
        down.set(within.y + rubberBand(to.y - within.y, side));
      })
      .onTouchesUp((e, state) => {
        if (e.numberOfTouches > 0) return;
        state.end();
        if (hold.get()) {
          hold.set(null);
          scheduleOnRN(letGo, here());
        } else if (!closed.get()) {
          scheduleOnRN(ended, line.get());
        }
      })
      .onTouchesCancelled((_, state) => {
        state.end();
        hold.set(null);
        if (!closed.get()) scheduleOnRN(stand);
        scheduleOnRN(letGo, here());
      });
  }, [hand, least, side, size, line, closed, hold, place, across, down, begun, ended, stand, letGo]);

  const lies = useAnimatedStyle(() => ({ transform: [{ translateX: across.get() }, { translateY: down.get() }, { scale: place.get() }] }));
  const shown = (whole: boolean): string => {
    'worklet';
    const d = lineOver(line.get(), closed.get(), { zoom: place.get(), x: across.get(), y: down.get() }, size, side);
    return whole ? `M0 0H${side}V${side}H0Z${d}` : d;
  };
  const round = useAnimatedProps(() => ({ d: shown(true) }));
  const edge = useAnimatedProps(() => ({ d: shown(false) }));
  const box = { width: size.width * k, height: size.height * k };
  const ring = side * EDGE;
  return (
    <>
      <Animated.View {...decorative()} pointerEvents="none" style={[styles.photo, box, { left: (side - box.width) / 2, top: (side - box.height) / 2 }, lies]}>
        <Picture uri={photo.uri} fit="cover" allowDownscaling={false} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {hand ? (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={side} height={side} viewBox={`0 0 ${side} ${side}`}>
          {kept && !drawing ? <Line animatedProps={round} fill={colors.scrim} fillRule="evenodd" /> : null}
          {drawing ? <Line animatedProps={edge} fill="none" stroke={LINE_SHADE} strokeWidth={ring + 3} strokeLinejoin="round" strokeLinecap="round" /> : null}
          {kept || drawing ? <Line animatedProps={edge} fill="none" stroke={EDGE_COLOR} strokeWidth={ring} strokeLinejoin="round" strokeLinecap="round" /> : null}
        </Svg>
      ) : (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={side} height={side} viewBox={`0 0 ${CUT_BOX} ${CUT_BOX}`}>
          <Path d={`M0 0H${CUT_BOX}V${CUT_BOX}H0Z${cutPath(way)}`} fill={colors.scrim} fillRule="evenodd" />
          <Path d={cutPath(way)} fill="none" stroke={EDGE_COLOR} strokeWidth={CUT_BOX * EDGE} strokeLinejoin="round" />
        </Svg>
      )}
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={label} testID={testID} />
      </GestureDetector>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  action: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  square: { borderRadius: radii.lg, overflow: 'hidden' },
  photo: { position: 'absolute' },
  foot: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.md },
  words: { justifyContent: 'center' },
  hint: { fontSize: typography.sizes.text, lineHeight: LINE, textAlign: 'center' },
  ways: { alignSelf: 'center', width: '100%', maxWidth: 420, gap: spacing.sm },
  way: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, borderWidth: 2 },
});
