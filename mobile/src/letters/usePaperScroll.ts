import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type View } from 'react-native';
import { useAnimatedRef, useDerivedValue, useScrollOffset, useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { ScrollView } from '../theme/Scroll';
import type { PageRoll } from '../writing/ride';

/**
 * What a sheet of letter paper needs from the scrolling page it lies on (LettersScreen, LetterThreadScreen). The page is
 * held still while a finger moves something on the sheet (`lock`). Whatever is being typed stays above the keyboard
 * (`reveal`); since the keyboard shrinks the page, the target is re-checked each time it does.
 *
 * A typewriter rolls the page itself, a line at a time (`roll`), and nothing else moves it meanwhile.
 *
 * The rows over the sheet (`row`) are kept whole: a scroll that would leave one half past the top goes on until it is
 * gone. A page may keep its tools at the top as the rest goes by under them (`pinsTools`), while there is height for it.
 */
export interface PaperHost {
  /** Holds the page still while something on the sheet is moved (true), or lets it scroll again. */
  lock: (still: boolean) => void;
  /**
   * Keeps `view` in sight, whole or only its last `tail` points with `room` to spare below, until asked again or
   * cleared with null; with `once`, scrolls it into sight now only.
   */
  reveal: (view: View | null, options?: { tail?: number; room?: number; once?: boolean }) => void;
  /** For the carriage that feeds the page. */
  roll?: PageRoll;
  /** Handed the sheet, and how much of its head has gone by above what shows of the page, in points. */
  sheet?: (view: View | null) => void;
  gone?: SharedValue<number>;
  /** How far the choices have gone by under tools kept at the top, in points. */
  past?: SharedValue<number>;
  /** The ref of a row over the sheet. */
  row?: (place: PaperRow) => (view: View | null) => void;
}

/** What may stand over a sheet, from the top: who writes, the bar of tools, and the choices of the tool in hand. */
export type PaperRow = 'who' | 'tools' | 'choices';
const ROWS: readonly PaperRow[] = ['who', 'tools', 'choices'];

/** Room kept under what is being typed, so the next line shows too. */
const ROOM = 24;
/** Room between a row that has gone by and what comes after it. */
const PAST = 4;
/** The room at the top of the choices, which goes under the tools before any of them does. */
const AIR = 10;
/** The height a page needs to keep its tools at the top, with a few lines of the writing under them, and more where something under the sheet is to show too. */
const PINS_FROM = 220;
/** How much of the room shows over a sheet's head kept in sight, in points. */
const ABOVE = 8;
/** How long after its height changed Android may still move the page by itself, in ms, on a slow phone too. */
const HOLD_MS = 1500;

/** What the scroller also answers to, which its types leave out: the view that holds the page's content. */
type Scroller = ScrollView & { getInnerViewRef?: () => View | null };

interface Span {
  top: number;
  foot: number;
}
type Spans = Partial<Record<PaperRow, Span>>;

/** Where each of `views` lies on `content`, told once all are measured. */
function measured(content: View, views: ReadonlyMap<PaperRow, View>, tell: (spans: Spans) => void): void {
  const spans: Spans = {};
  const then = ({ tools, ...rest }: Spans): void => {
    // Tools kept at the top can be measured where they are kept. They lie over the choices.
    const down = tools && rest.choices ? Math.max(0, tools.foot - rest.choices.top) : 0;
    tell(tools ? { ...rest, tools: { top: tools.top - down, foot: tools.foot - down } } : rest);
  };
  let left = views.size;
  if (left === 0) return then(spans);
  for (const [place, view] of views) {
    view.measureLayout(content, (_x, top, _w, height) => {
      spans[place] = { top, foot: top + height };
      left -= 1;
      if (left === 0) then(spans);
    });
  }
}

interface Ask {
  view: View;
  tail?: number;
  room?: number;
}

/** `below`: how much of what stands under the sheet is to show while the sheet is written on, in points. */
export function usePaperScroll({ pinsTools = false, below = 0 }: { pinsTools?: boolean; below?: number } = {}): {
  scroll: {
    ref: React.RefObject<ScrollView | null>;
    scrollEnabled: boolean;
    scrollEventThrottle: number;
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
    onScrollBeginDrag: () => void;
    onLayout: (e: LayoutChangeEvent) => void;
    onContentSizeChange: (w: number, h: number) => void;
  };
  host: PaperHost;
  /** How far the page is scrolled, in points. */
  scrolled: SharedValue<number>;
  /** Brings the page back to its head, and keeps nothing in sight until asked again. */
  toTop: () => void;
  /** Whether the tools stay at the top as the page scrolls, and whether the page goes by under them now. */
  pinned: boolean;
  stuck: boolean;
} {
  const ref = useAnimatedRef<ScrollView>();
  const [locked, setLocked] = useState(false);
  // Scroll offset, visible height and content height, tracked as they change.
  const at = useRef({ y: 0, seen: 0, content: 0 });
  const wanted = useRef<Ask | null>(null);
  /** Where the page is being rolled to. */
  const rolling = useRef<number | null>(null);
  /** The page stands where it was rolled to. */
  const fed = useRef(false);
  /**
   * Where the page stays for a moment as its height changes, for the keyboard or for a row under it that opens or
   * closes. Android's scroller then brings the whole field being typed in to the top, whatever `scrollsChildToFocus`
   * says, which puts the line being written under the tools.
   */
  const held = useRef<{ y: number; until: number } | null>(null);
  const [tall, setTall] = useState(true);
  const pinned = pinsTools && tall;
  const pinsFrom = PINS_FROM + below;
  const pins = useRef(pinned);
  pins.current = pinned;
  const [stuck, setStuck] = useState(false);
  /** Where the tools lie on the page while nothing is scrolled over them. */
  const toolsTop = useRef<number | null>(null);
  /** How far the page scrolls before the sheet's head would go under the tools, or off the top. */
  const head = useSharedValue(Number.MAX_SAFE_INTEGER);
  const offset = useScrollOffset(ref);
  const gone = useDerivedValue(() => Math.max(0, offset.get() - head.get()));
  /** How far it scrolls before the choices would start to go under the tools kept there. */
  const under = useSharedValue(Number.MAX_SAFE_INTEGER);
  const past = useDerivedValue(() => Math.max(0, offset.get() - under.get()));

  const { host, look, moved, place, back, toTop } = useMemo(() => {
    const content = (): View | null => (ref.current as Scroller | null)?.getInnerViewRef?.() ?? null;
    const moved = (): void => setStuck(toolsTop.current !== null && at.current.y > toolsTop.current + 1);
    const rows = new Map<PaperRow, View>();
    const refs = Object.fromEntries(
      ROWS.map((place) => [
        place,
        (view: View | null) => {
          if (view) rows.set(place, view);
          else rows.delete(place);
        },
      ]),
    ) as Record<PaperRow, (view: View | null) => void>;
    const scrollTo = (y: number): void => {
      const most = Math.max(0, at.current.content - at.current.seen);
      const to = Math.max(0, most > 0 ? Math.min(most, y) : y);
      at.current.y = to;
      if (held.current) held.current.y = to;
      fed.current = false;
      ref.current?.scrollTo({ y: to, animated: false });
      moved();
    };
    /** How much of the page's top the tools cover once it is scrolled to `y`. */
    const covered = (y: number, { tools }: Spans): number => (pins.current && tools && y >= tools.top ? tools.foot - tools.top : 0);
    /** The row the page's top edge cuts, scrolled to `y`. */
    const cut = (y: number, spans: Spans): Span | undefined => {
      const edge = y + covered(y, spans);
      return ROWS.filter((place) => !(place === 'tools' && pins.current))
        .map((place) => spans[place])
        .find((span) => span && edge > span.top + 1 && edge < span.foot);
    };
    /** The nearest place from `y` on that leaves no row cut. */
    const whole = (y: number, spans: Spans): number => {
      let to = y;
      for (let row = cut(to, spans); row; row = cut(to, spans)) to = row.foot + PAST - covered(row.foot + PAST, spans);
      return to;
    };
    /**
     * Scrolls just enough to bring `ask` into sight. Measured on the page's content, whose places stay the same however
     * far it is scrolled: what the screen shows lags a scroll, so asked twice in a moment it would go twice as far.
     */
    const show = (ask: Ask): void => {
      const page = content();
      if (rolling.current !== null || !page || typeof ask.view.measureLayout !== 'function') return;
      ask.view.measureLayout(page, (_x, top, _w, height) => {
        if (!at.current.seen || !height) return;
        const room = ask.room ?? ROOM;
        const from = ask.tail !== undefined ? top + Math.max(0, height - ask.tail) : top;
        const to = top + height + room;
        measured(page, rows, (spans) => {
          const { y, seen } = at.current;
          // Far enough down for its foot to show, never so far its head goes above the top or under the tools.
          const most = from - covered(from, spans);
          const tall = to - most > seen;
          if (from < y + covered(y, spans)) scrollTo(tall ? most : most - room);
          else if (to > y + seen) scrollTo(Math.min(whole(Math.min(to - seen, most), spans), most));
          else if (!fed.current) {
            // In sight already, and not where a typewriter fed the page to: a row half gone comes back where there is room for it, or goes.
            const row = cut(y, spans);
            if (!row) return;
            const back = row.top - covered(row.top, spans);
            scrollTo(to <= back + seen ? back : Math.min(whole(y, spans), most));
          }
        });
      });
    };
    let paper: View | null = null;
    const paperHost: PaperHost = {
      gone,
      past,
      sheet: (view) => {
        paper = view;
      },
      lock: (still) => setLocked(still),
      row: (place) => refs[place],
      reveal: (view, options) => {
        const ask = view ? { view, tail: options?.tail, room: options?.room } : null;
        wanted.current = options?.once ? null : ask;
        if (ask) show(ask);
      },
      roll: {
        ref,
        begin: (by) => {
          const from = rolling.current ?? at.current.y;
          const end = Math.max(0, Math.min(Math.max(from, at.current.content - at.current.seen), from + by));
          rolling.current = end;
          held.current = null;
          fed.current = true;
          return { by: end - from, end };
        },
        done: () => {
          at.current.y = rolling.current ?? at.current.y;
          rolling.current = null;
          moved();
          if (wanted.current) show(wanted.current);
        },
      },
    };
    return {
      host: paperHost,
      moved,
      place: () => {
        const page = content();
        if (!page) return;
        measured(page, rows, ({ tools, choices }) => {
          toolsTop.current = tools?.top ?? null;
          moved();
          const kept = pins.current && tools ? tools.foot - tools.top : 0;
          under.set(kept > 0 && choices ? choices.top - kept + AIR : Number.MAX_SAFE_INTEGER);
          if (paper && typeof paper.measureLayout === 'function') paper.measureLayout(page, (_x, top) => head.set(top - kept - ABOVE));
        });
      },
      look: () => {
        if (wanted.current) show(wanted.current);
      },
      toTop: () => {
        wanted.current = null;
        rolling.current = null;
        held.current = null;
        scrollTo(0);
      },
      /** Undoes a move that was neither the page's own nor a finger's; false when there is none to undo. */
      back: (y: number): boolean => {
        const keep = held.current;
        if (!keep || !wanted.current || Date.now() > keep.until) return false;
        if (Math.abs(y - Math.min(keep.y, Math.max(0, at.current.content - at.current.seen))) <= 1) return false;
        scrollTo(keep.y);
        return true;
      },
    };
  }, [ref, gone, head, past, under]);
  useEffect(() => {
    if (at.current.seen > 0) setTall(at.current.seen >= pinsFrom);
  }, [pinsFrom]);
  // The sheet's head goes by under the tools while they are kept, and off the top of the page once they are not.
  useEffect(() => place(), [place, pinned]);

  return {
    scroll: {
      ref,
      scrollEnabled: !locked,
      scrollEventThrottle: 16,
      onScroll: (e) => {
        const { y } = e.nativeEvent.contentOffset;
        if (back(y)) return;
        at.current.y = y;
        moved();
      },
      onScrollBeginDrag: () => {
        held.current = null;
      },
      onLayout: (e) => {
        const seen = e.nativeEvent.layout.height;
        const before = at.current.seen;
        const shrank = seen < before;
        if (before > 0 && seen !== before && Platform.OS === 'android') held.current = { y: at.current.y, until: Date.now() + HOLD_MS };
        at.current.seen = seen;
        setTall(seen >= pinsFrom);
        // The keyboard came up and shrank the page, so look again.
        if (shrank) look();
      },
      onContentSizeChange: (_w, h) => {
        at.current.content = h;
        place();
      },
    },
    host,
    toTop,
    scrolled: offset,
    pinned,
    stuck: pinned && stuck,
  };
}
