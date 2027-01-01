import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, Animated, findNodeHandle, PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useLargeText } from '../../a11y/useFontScale';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { HevaloWindow } from '../../characters/HevaloWindow';
import { useI18n } from '../../i18n/I18nContext';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { useBarRoom } from '../../navigation/tabBarLayout';
import { useDirection } from '../../reports/direction';
import { springTo, timing } from '../../theme/animate';
import { Icon } from '../../theme/Icon';
import { duration } from '../../theme/motion';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { TileButton } from '../../theme/Tile';
import { layout, radii, spacing, typography } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';
import { useAnimated } from '../../theme/useAnimated';
import { useAnswerMode } from '../answerModePref';
import { keepToldTips, tipsFor, toldTips, type LessonTip as Tip, type SpotName } from '../tips';
import type { Exercise } from '../types';
import { useValley } from '../ValleyScope';

/** Long enough for the question to have slid in and been looked at. */
const TIP_AFTER_MS = 650;

/** A tap on the page this soon was meant for the question the tip has just come over. */
const UNREAD_MS = 600;

/** The room the light leaves round what it is on, and its corners. */
const ROUND = 6;
const CORNER = radii.lg + ROUND;

/** Its words and button's height until they are measured, to choose the tip's side by. */
const TIP_GUESS = 160;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Given {
  tip: Tip;
  /** What stays lit, in the page's own points. */
  lit: Box;
}

export interface LessonTips {
  /** Where the question's parts register themselves (`TipSpots`). */
  spots: Map<SpotName, View>;
  given: Given | null;
  /** The lit part was touched. */
  touched: boolean;
  /** For the page's `onStartShouldSetResponderCapture`: notes the touch and lets it through. */
  passed: () => boolean;
  close: () => void;
}

/** Where a view stands in the window; null for one that is gone or has no size yet. */
export function boxOf(view: View | null | undefined): Promise<Box | null> {
  return new Promise((then) => {
    if (!view) then(null);
    else view.measureInWindow((x, y, w, h) => then(w > 0 && h > 0 ? { x, y, w, h } : null));
  });
}

/**
 * The tip over a question, a moment after it has slid in: each tip once on a phone, and one a question. The lit part is
 * measured in `page` and seen through `window`, which scrolls; `slide` moves it on by so many points, for a part that
 * runs under its foot.
 */
export function useLessonTip(
  exercise: Exercise | null,
  { page, window, slide }: { page: RefObject<View | null>; window: RefObject<View | null>; slide: (by: number) => void },
): LessonTips {
  const [spots] = useState(() => new Map<SpotName, View>());
  const [told, setTold] = useState<ReadonlySet<string> | null>(null);
  const [given, setGiven] = useState<Given | null>(null);
  const [touched, setTouched] = useState(false);
  const [mode] = useAnswerMode();
  useEffect(() => {
    let live = true;
    void toldTips().then((all) => {
      if (live) setTold(all);
    });
    return () => {
      live = false;
    };
  }, []);

  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!exercise || !told || asked.current === exercise.id) return;
    const tips = tipsFor(exercise, mode === 'tiles', told);
    if (tips.length === 0) return;
    let live = true;
    let id: ReturnType<typeof setTimeout>;
    const later = (ms: number, then: () => Promise<void>): void => {
      id = setTimeout(() => void then(), ms);
    };
    const give = async (slid: boolean): Promise<void> => {
      const tip = tips.find(({ spot }) => spots.has(spot));
      const [whole, seen, part] = await Promise.all([page.current, window.current, tip && spots.get(tip.spot)].map(boxOf));
      if (!live || !tip || !whole || !seen || !part) return;
      const hidden = Math.min(part.y + part.h - seen.y - seen.h, part.y - seen.y);
      if (hidden > 1 && !slid) {
        slide(hidden);
        later(duration.slow, () => give(true));
        return;
      }
      const top = Math.max(part.y, seen.y);
      const foot = Math.min(part.y + part.h, seen.y + seen.h);
      if (foot <= top) return;
      asked.current = exercise.id;
      setGiven({ tip, lit: { x: part.x - whole.x, y: top - whole.y, w: part.w, h: foot - top } });
    };
    later(TIP_AFTER_MS, () => give(false));
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [exercise, told, mode, page, window, slide, spots]);

  const close = useCallback(() => {
    if (!given) return;
    const all = new Set(told).add(given.tip.id);
    setTold(all);
    keepToldTips(all);
    setGiven(null);
    setTouched(false);
  }, [given, told]);
  const passed = (): boolean => {
    if (given) setTouched(true);
    return false;
  };
  return { spots, given, touched, passed, close };
}

/**
 * Hevalo at his window saying one short thing about the part of the page left lit, the rest of it dimmed. "Got it", the
 * phone's back or a tap on the dimmed page closes it, and so does touching the lit part, which answers the touch itself
 * (`touched`, told by the page).
 * It stands under the lit part, or over it where there is more room.
 */
export function LessonTip({ given: { tip, lit }, touched, onClose }: { given: Given; touched: boolean; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const valley = useValley();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const large = useLargeText();
  const { bottom } = useBarRoom(spacing.lg);
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<{ w: number; h: number } | null>(null);
  const [body, setBody] = useState(TIP_GUESS);
  const shown = useAnimated(0);
  const rise = useAnimated(1);
  const words = useRef<View>(null);

  const leaving = useRef(false);
  const leave = useSteady((): void => {
    if (leaving.current) return;
    leaving.current = true;
    timing(shown, 0, duration.quick).start(onClose);
  });
  useHardwareBack(leave);
  // The dimmed page takes the touch, so nothing under it is pressed.
  const [since] = useState(Date.now);
  const held = {
    testID: 'lesson-tip-dim',
    onStartShouldSetResponder: () => true,
    onResponderRelease: () => {
      if (Date.now() - since > UNREAD_MS) leave();
    },
  };
  useEffect(() => {
    if (touched) leave();
  }, [touched, leave]);
  useEffect(() => {
    const run = Animated.parallel([timing(shown, 1, duration.base), reduce ? timing(rise, 0, 0) : springTo(rise, 0, 'release')]);
    run.start();
    // Read out at once, with nothing of the page behind it to be read first.
    const id = setTimeout(() => {
      const handle = Platform.OS === 'web' ? null : findNodeHandle(words.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, duration.base);
    return () => {
      run.stop();
      clearTimeout(id);
    };
  }, [shown, rise, reduce]);

  const hole = litHole(lit);
  const foot = hole.y + hole.h;
  // The microphone is a round button, and so is its light.
  const corner = Math.min(tip.spot === 'take' ? Infinity : CORNER, hole.w / 2, hole.h / 2);
  const under = page ? page.h - bottom - foot : body;
  const over = hole.y - insets.top - spacing.xs;
  const tall = body + ARROW + 3 * GAP;
  const below = under >= tall || under >= over;
  // With no room for the arrow it goes, and with none for the tip it lies over the lit part's edge. Under the microphone
  // stand its own words, where the arrow would lie across them.
  const room = below ? under : over;
  const pointed = room >= tall && tip.spot !== 'take';
  const height = pointed ? tall : body + 2 * GAP;
  const top = page ? (below ? Math.min(foot, page.h - bottom - height) : Math.max(insets.top + spacing.xs, hole.y - height)) : 0;
  const middle = page ? Math.min(page.w - 2 * layout.gutter - ARROW, Math.max(0, hole.x + hole.w / 2 - ARROW / 2 - layout.gutter)) : 0;
  const arrow = pointed ? (
    <View style={[styles.arrow, { left: middle }, !below && styles.down]}>
      <Icon name="move-up" size={ARROW} color={colors.textOnScrim} />
    </View>
  ) : null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { opacity: shown }]}
      onLayout={(e) => setPage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      accessibilityViewIsModal
      onAccessibilityEscape={leave}
      testID="lesson-tip"
    >
      {page ? (
        <>
          <View {...held} style={[styles.held, { left: 0, right: 0, top: 0, height: Math.max(0, hole.y) }]} />
          <View {...held} style={[styles.held, { left: 0, right: 0, top: foot, bottom: 0 }]} />
          <View {...held} style={[styles.held, { left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.h }]} />
          <View {...held} style={[styles.held, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
          <LitFrame hole={hole} corner={corner} color={colors.textOnScrim} />
          <Animated.View
            style={[styles.tip, { top, transform: [{ translateY: Animated.multiply(rise, below ? spacing.lg : -spacing.lg) }] }]}
          >
            {below ? arrow : null}
            <View style={styles.body} onLayout={(e) => setBody(e.nativeEvent.layout.height)}>
              <View style={[styles.said, { flexDirection: dir.row }]}>
                {/* Large letters take the whole width, and leave room for the lit part. */}
                {large ? null : <HevaloWindow size={HIM} flip={dir.rtl} />}
                <View ref={words} accessible style={[styles.bubble, dir.rtl ? styles.tightRight : styles.tightLeft, { backgroundColor: valley.card }]}>
                  {large ? null : <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('lessonTip.title')}</Text>}
                  <Text style={[styles.words, dir.text, { color: colors.textPrimary }]}>{t(tip.words)}</Text>
                </View>
              </View>
              <TileButton label={t('lessonTip.ok')} onPress={leave} testID="lesson-tip-ok" />
            </View>
            {below ? null : arrow}
          </Animated.View>
        </>
      ) : null}
    </Animated.View>
  );
}

/** Dark in both themes, and deeper than a sheet's dimming: only the lit part and the tip are to be seen. */
const DIM = 'rgba(7,13,16,0.82)';

/** How thick the lit part's frame is. */
const FRAME = 3;

const ARROW = 28;

/** Hevalo's window, and the gaps round the arrow and the tip. */
const HIM = 88;
const GAP = spacing.ms;

/** The lit part with room round it, in whole dots of the screen, so the dimmed sides and its corners meet without a line. */
function litHole(lit: Box): Box {
  const x = PixelRatio.roundToNearestPixel(lit.x - ROUND);
  const y = PixelRatio.roundToNearestPixel(lit.y - ROUND);
  return { x, y, w: PixelRatio.roundToNearestPixel(lit.x + lit.w + ROUND) - x, h: PixelRatio.roundToNearestPixel(lit.y + lit.h + ROUND) - y };
}

/** The frame round the lit part and the dark in its four corners; the dimmed sides are plain views, since a drawing of the whole page is a picture of it. */
function LitFrame({ hole: { x, y, w, h }, corner: r, color }: { hole: Box; corner: number; color: string }): React.JSX.Element {
  const edge = PixelRatio.roundToNearestPixel(FRAME);
  const arc = (dx: number, dy: number): string => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  const corners = `M0 0H${w}V${h}H0ZM${r} 0h${w - 2 * r}${arc(r, r)}v${h - 2 * r}${arc(-r, r)}h${2 * r - w}${arc(-r, -r)}v${2 * r - h}${arc(r, -r)}Z`;
  const size = { width: w + 2 * edge, height: h + 2 * edge };
  return (
    <View pointerEvents="none" style={[styles.frame, { left: x - edge, top: y - edge }, size]} testID="lesson-tip-frame">
      <Svg {...size} viewBox={`${-edge} ${-edge} ${size.width} ${size.height}`}>
        <Path d={corners} fill={DIM} fillRule="evenodd" />
        <Rect x={0} y={0} width={w} height={h} rx={r} fill="none" stroke={color} strokeWidth={FRAME} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  held: { position: 'absolute', backgroundColor: DIM },
  frame: { position: 'absolute' },
  tip: { position: 'absolute', left: layout.gutter, right: layout.gutter, paddingVertical: GAP, gap: GAP },
  body: { gap: spacing.ms },
  arrow: { width: ARROW },
  down: { transform: [{ rotate: '180deg' }] },
  said: { alignItems: 'flex-end', gap: spacing.sm + 2 },
  bubble: { flex: 1, borderRadius: radii.lg, paddingVertical: spacing.ms, paddingHorizontal: spacing.md, gap: 2 },
  tightLeft: { borderBottomLeftRadius: 6 },
  tightRight: { borderBottomRightRadius: 6 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  words: { fontSize: typography.sizes.text, lineHeight: 24 },
});
