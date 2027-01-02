import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import Moving, { useAnimatedRef, useAnimatedStyle, useDerivedValue, useScrollOffset, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useDirection } from '../reports/direction';
import { FlatList } from './Scroll';
import { PAGES_TURN, TurningSheet, pictureOf } from './TurningSheet';
import { handBack } from './handBack';
import { inTheAir } from './pageTurn';
import { usePageWidth } from './pageWidth';
import type { PagePicture, SheetLook } from './turningTypes';
import { useSteady } from './useSteady';

/**
 * A row of pages swiped sideways that turn like the pages of a book. The phone's own scroller carries the finger, so a
 * page can be caught, pulled back and flicked as any other row; each page is kept from moving with it, and the one in
 * the air is drawn curling from a picture taken of it while it lay still (TurningSheet.tsx). With Reduce Motion on, or
 * where there is no picture yet, the pages slide. In a right-to-left language the first is on the right.
 */

export interface PageTurnerHandle {
  /** To a page, sliding or at once. */
  toPage: (index: number, animated: boolean) => void;
}

/** Pictures are taken once nothing has moved for this long, so taking them is never felt. */
const QUIET_MS = 250;
/** The same after a touch the page under the row took for itself, which may still be moving. */
const MOVED_ON_MS = 700;
/** A page drawn for less than this may still be settling its words. */
const DRAWN_MS = 200;
/** This much of a turn is still drawn over the page itself, while the picture takes its place. */
const TAKES_OVER = 0.02;
/** A page longer than this many of its widths is too large a picture: it slides. */
const LONGEST = 4;
/** So far in from the side of the screen a swipe leaves the page they are on, instead of turning one of them. */
const BACK_EDGE = 20;

type Pictures = readonly (PagePicture | null)[];

/** No page in the air. Always this same one, so that a row that slides or lies still asks nothing of its pages. */
const LIES = { page: -1, t: 0 };

/** Where the finger took the page; one caught on its way keeps the corner it was lifted by. */
function hold(held: SharedValue<number>, offset: SharedValue<number>, width: number, count: number, y: number): void {
  'worklet';
  if (inTheAir(offset.get() / width, count).page < 0) held.set(y);
}

/** The pictures of the page shown and those beside it, taken while everything is still and let go of once they are far away. */
function usePagePictures({
  on,
  index,
  count,
  width,
  height,
  ready,
  changed,
  offset,
}: {
  on: boolean;
  index: number;
  count: number;
  width: number;
  height: number;
  ready?: (index: number) => boolean;
  changed: unknown;
  offset: SharedValue<number>;
}): {
  pictures: SharedValue<Pictures>;
  /** The height the finger took the page at. */
  held: SharedValue<number>;
  /** There is at least one picture. */
  any: boolean;
  /** The row has come to rest on a page. */
  landed: () => void;
  /** What the row's own box and each page are given. */
  box: { ref: Ref<View>; onTouchStart: (e: GestureResponderEvent) => void; onTouchEnd: () => void; onTouchCancel: () => void };
  view: (index: number, view: View | null) => void;
} {
  const pictures = useSharedValue<Pictures>([]);
  const held = useSharedValue(0);
  const [any, setAny] = useState(false);
  const views = useRef(new Map<number, { view: View; since: number }>());
  const taken = useRef(new Map<number, PagePicture>());
  /** Counts up whenever something moves, and whenever the pages change. */
  const moves = useRef(0);
  const edition = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const row = useRef<View>(null);
  const laid = useSteady(() => setAny(taken.current.size > 0));

  const take = useSteady(async () => {
    const mine = ++moves.current;
    const of = edition.current;
    let early = false;
    // The last page is never lifted, only uncovered.
    for (const i of [index, index + 1, index - 1]) {
      if (i < 0 || i > count - 2 || taken.current.has(i)) continue;
      const drawn = views.current.get(i);
      if (!drawn || ready?.(i) === false) continue;
      if (Date.now() - drawn.since < DRAWN_MS) {
        early = true;
        continue;
      }
      const picture = await pictureOf(drawn.view);
      if (of !== edition.current) return picture?.dispose();
      if (picture) taken.current.set(i, picture);
      if (mine !== moves.current) return;
    }
    for (const i of taken.current.keys()) if (Math.abs(i - index) > 1) taken.current.delete(i);
    const all = Array.from({ length: count - 1 }, (_, i) => taken.current.get(i) ?? null);
    if (taken.current.size > 0) {
      // Only while the row lies still, so no page changes from sliding to turning on its way.
      scheduleOnUI(() => {
        'worklet';
        if (inTheAir(offset.get() / width, count).page >= 0) return;
        const before = pictures.get();
        pictures.set(all);
        handBack(before.filter((_, i) => !all[i]));
        scheduleOnRN(laid);
      });
    }
    if (early) rest();
  });
  const rest = useSteady((ms: number = QUIET_MS) => {
    clearTimeout(timer.current);
    if (on) timer.current = setTimeout(take, ms);
  });

  /** Lets go of every picture, those the row draws from and those it has not been given yet. */
  const clear = useSteady(() => {
    edition.current += 1;
    const waiting = [...taken.current.values()];
    taken.current.clear();
    scheduleOnUI(() => {
      'worklet';
      const before = pictures.get();
      pictures.set([]);
      handBack([...before, ...waiting]);
    });
  });
  useEffect(() => clear, [clear]);
  useEffect(() => {
    clear();
    // A page nobody has touched, as one turned by a screen reader, goes by its lower corner.
    held.set(height * 0.75);
    setAny(false);
  }, [on, count, width, height, changed, clear, held]);
  useEffect(() => {
    rest();
    return () => clearTimeout(timer.current);
  }, [on, index, count, width, height, changed, ready, rest]);

  const view = useCallback(
    (i: number, page: View | null) => {
      if (page) {
        views.current.set(i, { view: page, since: Date.now() });
        rest();
      } else {
        views.current.delete(i);
      }
    },
    [rest],
  );
  const box = useMemo(
    () => ({
      ref: row,
      onTouchStart: (e: GestureResponderEvent) => {
        moves.current += 1;
        clearTimeout(timer.current);
        if (!on) return;
        const y = e.nativeEvent.pageY;
        row.current?.measureInWindow((_x, top) => scheduleOnUI(hold, held, offset, width, count, Math.min(height, Math.max(0, y - top))));
      },
      onTouchEnd: () => rest(),
      onTouchCancel: () => rest(MOVED_ON_MS),
    }),
    [on, held, offset, width, height, count, rest],
  );
  return { pictures, held, any, landed: take, box, view };
}

/** A page in its place in the row: while one is in the air, that one and the one under it stand still. */
function Place({
  index,
  width,
  gutter,
  mirrored,
  offset,
  air,
  view,
  children,
}: {
  index: number;
  width: number;
  gutter: number;
  mirrored: boolean;
  offset: SharedValue<number>;
  air: SharedValue<{ page: number; t: number }>;
  view: (index: number, view: View | null) => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const stands = useAnimatedStyle(() => {
    const { page, t } = air.get();
    if (page < 0 || (index !== page && index !== page + 1)) return { opacity: 1, transform: [{ translateX: 0 }] };
    const gone = offset.get() - index * width;
    return { opacity: (index === page) === t < TAKES_OVER ? 1 : 0, transform: [{ translateX: mirrored ? -gone : gone }] };
  });
  const paper = useCallback((page: View | null) => view(index, page), [index, view]);
  return (
    <Moving.View style={[{ width, paddingHorizontal: gutter }, stands]}>
      <View ref={paper} collapsable={false}>
        {children}
      </View>
    </Moving.View>
  );
}

export function PageTurner<Item>({
  items,
  keyOf,
  page,
  width,
  height,
  gutter = 0,
  look,
  live = true,
  ready,
  changed,
  index,
  onPage,
  ref,
  testID,
  style,
  ...list
}: {
  items: readonly Item[];
  keyOf: (item: Item, index: number) => string;
  page: (item: Item, index: number) => React.ReactNode;
  /** How wide one page's place is, with the room left on each side of the page itself, and how high a page is; 0 until that is known. */
  width: number;
  height: number;
  gutter?: number;
  look: SheetLook;
  /** The row is the one looked at. Only then are pictures of its pages taken and held. */
  live?: boolean;
  /** Whether a page is all there, with its pictures loaded. */
  ready?: (index: number) => boolean;
  /** Something that changes when what is on the pages does, so their pictures are taken again. */
  changed?: unknown;
  /** The page shown, and what is told when another is, as soon as it is more than half there. */
  index: number;
  onPage: (index: number) => void;
  ref?: Ref<PageTurnerHandle>;
  testID?: string;
  /** On the row's own box, which is as high as its pages without it. */
  style?: StyleProp<ViewStyle>;
  extraData?: unknown;
  initialNumToRender?: number;
  maxToRenderPerBatch?: number;
  windowSize?: number;
}): React.JSX.Element {
  const mirrored = useDirection().row === 'row-reverse';
  const reduced = useReducedMotion();
  const awake = useScreenAwake();
  const screen = usePageWidth();
  const count = items.length;
  const at = useRef(index);
  const scroller = useAnimatedRef<FlatList<Item>>();
  const offset = useScrollOffset(scroller);
  const turns = PAGES_TURN && live && awake && !reduced && count > 1 && width > 0 && height > 0 && height <= width * LONGEST;
  const { pictures, held, any, landed, box, view } = usePagePictures({ on: turns, index, count, width, height, ready, changed, offset });
  const air = useDerivedValue(() => {
    const now = inTheAir(width > 0 ? offset.get() / width : 0, count);
    return now.page >= 0 && pictures.get()[now.page] ? now : LIES;
  });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (width <= 0) return;
    const now = Math.min(count - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (now === at.current) return;
    at.current = now;
    haptic('select');
    onPage(now);
  };
  useImperativeHandle(
    ref,
    () => ({
      toPage: (to, animated) => {
        if (!animated) at.current = to;
        scroller.current?.scrollToOffset({ offset: to * width, animated });
      },
    }),
    [scroller, width],
  );

  return (
    <View {...box} style={style}>
      <FlatList
        {...list}
        ref={scroller}
        data={items}
        horizontal
        pagingEnabled
        // Past the first and the last page there is nothing to show, and the swipe back is left to the screen they are on.
        bounces={false}
        inverted={mirrored}
        nestedScrollEnabled
        directionalLockEnabled
        // A page kept in its place stands outside the scroller's own, which would take it away.
        removeClippedSubviews={false}
        showsHorizontalScrollIndicator={false}
        keyExtractor={keyOf}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => (
          <Place index={i} width={width} gutter={gutter} mirrored={mirrored} offset={offset} air={air} view={view}>
            {page(item, i)}
          </Place>
        )}
        onScroll={onScroll}
        onMomentumScrollEnd={landed}
        // Every frame, also at 120 a second: a page that stands still is moved against the scroller, and would tremble behind it.
        scrollEventThrottle={1}
        testID={testID}
      />
      {/* A swipe that starts here never reaches the scroller, which would keep it from leaving the page. */}
      {width >= screen && <View style={styles.edge} testID={testID && `${testID}-edge`} />}
      {turns && any ? <TurningSheet width={width - 2 * gutter} height={height} gutter={gutter} pictures={pictures} air={air} held={held} look={look} mirrored={mirrored} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: BACK_EDGE },
});
