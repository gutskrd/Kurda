import { memo, useEffect, useId, useMemo, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Moving, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { DAY_WINDOW, dayWindowPlace, dayWindowSvg, wordPictureSvg, type DayWordId } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { duration } from '../theme/motion';
import { glide, settle } from '../theme/settle';
import { useTheme } from '../theme/ThemeProvider';
import { shareOrigin } from '../theme/turnPoint';

/**
 * A word's window (shared `dayWindowSvg`): the arch in the wall with its thing on the sill, and two shutters over it
 * that turn on their hinges. Closed, it leans ajar once as it is first seen, which says it opens; opened, the shutters
 * swing back against the wall and the thing gives a small hop as the light reaches it. Under Reduce Motion the shutters
 * fade away instead. Decorative: whoever draws it says the word.
 */

/** How far a shutter turns: past flat against the light, so it rests back along the wall. */
const WIDE = 104;
const AJAR = 9;
const DEPTH = 620;
/** The second shutter follows the first by a breath, as two hands open them. */
const FOLLOW_MS = 50;
const HOP_AFTER_MS = 180;
const PEEK_AFTER_MS = 900;

export const windowHeight = (width: number): number => (width * DAY_WINDOW.h) / DAY_WINDOW.w;

export const DayWindow = memo(function DayWindow({
  word,
  width,
  open = true,
  shutters = false,
  peek = false,
  hops = 0,
  style,
}: {
  /** What stands on the sill; null for a window nobody has a word for yet, which stays shut. */
  word: DayWordId | null;
  width: number;
  open?: boolean;
  /** Draws the shutters. A window that is only ever seen open goes without them. */
  shutters?: boolean;
  /** Leans ajar once, a little after it is first seen. */
  peek?: boolean;
  /** Each change makes the thing hop. */
  hops?: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const dark = scheme === 'dark';
  const s = width / DAY_WINDOW.w;
  // Many windows share a page, so each names its own shapes.
  const own = `w${useId().replace(/\W/g, '')}`;
  const back = useMemo(() => dayWindowSvg({ part: 'back', dark, idPrefix: `${own}b` }), [dark, own]);
  const picture = useMemo(() => (word ? wordPictureSvg({ id: word }) : null), [word]);
  const left = useSharedValue(open ? 1 : 0);
  const right = useSharedValue(open ? 1 : 0);
  const hop = useSharedValue(0);

  // Found open or shut as it is first drawn, it is simply so; only a change of it moves.
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    const to = open ? 1 : 0;
    if (reduce) {
      left.set(glide(to));
      right.set(glide(to));
      return;
    }
    left.set(settle(to, 0, 'standard'));
    right.set(withDelay(open ? FOLLOW_MS : 0, settle(to, 0, 'standard')));
    if (open) hop.set(withDelay(HOP_AFTER_MS, withSequence(glide(1, duration.quick), settle(0, 0, 'arrive'))));
  }, [open, reduce, left, right, hop]);

  useEffect(() => {
    if (!peek || !shutters || open || reduce) return undefined;
    const lean = AJAR / WIDE;
    const once = (): number => withDelay(PEEK_AFTER_MS, withSequence(glide(lean, duration.slow), settle(0, 0, 'arrive')));
    left.set(once());
    right.set(once());
    return () => {
      cancelAnimation(left);
      cancelAnimation(right);
    };
  }, [peek, shutters, open, reduce, left, right]);

  useEffect(() => {
    if (hops > 0 && !reduce) hop.set(withSequence(glide(1, duration.quick), settle(0, 0, 'arrive')));
  }, [hops, reduce, hop]);

  const { thing } = DAY_WINDOW;
  const up = 7 * s;
  const hopping = useAnimatedStyle(() => ({ transform: [{ translateY: -up * hop.get() }, { scale: 1 + 0.05 * hop.get() }] }));

  return (
    <View style={[{ width, height: windowHeight(width) }, style]} {...decorative()}>
      <SvgXml xml={back} width={width} height={windowHeight(width)} />
      {picture ? (
        <Moving.View style={[styles.part, { left: thing.x * s, top: thing.y * s }, hopping]}>
          <SvgXml xml={picture} width={thing.size * s} height={thing.size * s} />
        </Moving.View>
      ) : null}
      {shutters ? (
        <>
          <Shutter side="left" turn={left} scale={s} dark={dark} fades={reduce} own={own} />
          <Shutter side="right" turn={right} scale={s} dark={dark} fades={reduce} own={own} />
        </>
      ) : null}
    </View>
  );
});

const Shutter = memo(function Shutter({ side, turn, scale, dark, fades, own }: { side: 'left' | 'right'; turn: SharedValue<number>; scale: number; dark: boolean; fades: boolean; own: string }): React.JSX.Element {
  const xml = useMemo(() => dayWindowSvg({ part: side, dark, idPrefix: `${own}${side}` }), [side, dark, own]);
  const { x, y, w, h } = dayWindowPlace(side);
  const wide = side === 'left' ? -WIDE : WIDE;
  const turning = useAnimatedStyle(() =>
    fades
      ? { opacity: 1 - turn.get(), transform: [{ perspective: DEPTH }, { rotateY: '0deg' }] }
      : { opacity: 1, transform: [{ perspective: DEPTH }, { rotateY: `${interpolate(turn.get(), [0, 1], [0, wide])}deg` }] },
  );
  return (
    <Moving.View style={[styles.part, side === 'left' ? styles.hungLeft : styles.hungRight, { left: x * scale, top: y * scale }, turning]}>
      <SvgXml xml={xml} width={w * scale} height={h * scale} />
    </Moving.View>
  );
});

const styles = StyleSheet.create({
  part: { position: 'absolute' },
  hungLeft: { transformOrigin: shareOrigin(0, 0.5) },
  hungRight: { transformOrigin: shareOrigin(1, 0.5) },
});
