import { useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, View } from 'react-native';
import type { ScrollView } from '../theme/Scroll';

/**
 * What a sheet of letter paper needs from the scrolling page it lies on (LettersScreen, LetterThreadScreen). While
 * drawing, the page is held still (`lock`) and two fingers move it instead (`by`). Whatever is being typed stays
 * above the keyboard (`reveal`); since the keyboard shrinks the page, the target is re-checked each time it does.
 *
 * The rows over the sheet (`row`) are kept whole: a scroll that would leave one half past the top goes on until it is
 * gone. A page may keep its tools at the top as the rest goes by under them (`pinsTools`), while there is height for it.
 */
export interface PaperHost {
  /** Holds the page still while drawing (true), or lets it scroll again. */
  lock: (still: boolean) => void;
  /** Scrolls the page by `dy` points, as a two-finger drag on the sheet does. */
  by: (dy: number) => void;
  /**
   * Keeps `view` in sight, whole or only its last `tail` points with `room` to spare below, until asked again or
   * cleared with null; with `once`, scrolls it into sight now only.
   */
  reveal: (view: View | null, options?: { tail?: number; room?: number; once?: boolean }) => void;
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
/** The height a page needs to keep its tools at the top, with a few lines of the writing under them. */
const PINS_FROM = 220;

/** What the scroller also answers to, which its types leave out: the view that holds the page's content. */
type Scroller = ScrollView & { getInnerViewRef?: () => View | null };

interface Span {
  top: number;
  foot: number;
}
type Spans = Partial<Record<PaperRow, Span>>;

/** Where each of `views` lies on `content`, told once all are measured. */
function measured(content: View, views: ReadonlyMap<PaperRow, View>, then: (spans: Spans) => void): void {
  const spans: Spans = {};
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

export function usePaperScroll({ pinsTools = false }: { pinsTools?: boolean } = {}): {
  scroll: {
    ref: React.RefObject<ScrollView | null>;
    scrollEnabled: boolean;
    scrollEventThrottle: number;
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
    onLayout: (e: LayoutChangeEvent) => void;
    onContentSizeChange: (w: number, h: number) => void;
  };
  host: PaperHost;
  /** Whether the tools stay at the top as the page scrolls, and whether the page goes by under them now. */
  pinned: boolean;
  stuck: boolean;
} {
  const ref = useRef<ScrollView | null>(null);
  const [locked, setLocked] = useState(false);
  // Scroll offset, visible height and content height, tracked as they change.
  const at = useRef({ y: 0, seen: 0, content: 0 });
  const wanted = useRef<Ask | null>(null);
  const [tall, setTall] = useState(true);
  const pinned = pinsTools && tall;
  const pins = useRef(pinned);
  pins.current = pinned;
  const [stuck, setStuck] = useState(false);
  /** Where the tools lie on the page while nothing is scrolled over them. */
  const toolsTop = useRef<number | null>(null);

  const { host, look, moved, place } = useMemo(() => {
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
      if (!page || typeof ask.view.measureLayout !== 'function') return;
      ask.view.measureLayout(page, (_x, top, _w, height) => {
        if (!at.current.seen || !height) return;
        const room = ask.room ?? ROOM;
        const from = ask.tail !== undefined ? top + Math.max(0, height - ask.tail) : top;
        const to = top + height + room;
        measured(page, rows, (spans) => {
          const { y, seen } = at.current;
          // Far enough down for its foot to show, never so far its head goes above the top or under the tools.
          const most = Math.max(y, from - covered(from, spans));
          if (to > y + seen) scrollTo(Math.min(whole(Math.min(to - seen, most), spans), most));
          else if (from < y + covered(y, spans)) scrollTo(from - room - covered(from, spans));
          else {
            // In sight already: a row half gone comes back where there is room for it, or goes.
            const row = cut(y, spans);
            if (!row) return;
            const back = row.top - covered(row.top, spans);
            scrollTo(to <= back + seen ? back : Math.min(whole(y, spans), most));
          }
        });
      });
    };
    const paperHost: PaperHost = {
      lock: (still) => setLocked(still),
      by: (dy) => scrollTo(at.current.y + dy),
      row: (place) => refs[place],
      reveal: (view, options) => {
        const ask = view ? { view, tail: options?.tail, room: options?.room } : null;
        wanted.current = options?.once ? null : ask;
        if (ask) show(ask);
      },
    };
    return {
      host: paperHost,
      moved,
      place: () => {
        const page = content();
        if (!page) return;
        measured(page, rows, ({ tools }) => {
          toolsTop.current = tools?.top ?? null;
          moved();
        });
      },
      look: () => {
        if (wanted.current) show(wanted.current);
      },
    };
  }, []);

  return {
    scroll: {
      ref,
      scrollEnabled: !locked,
      scrollEventThrottle: 32,
      onScroll: (e) => {
        at.current.y = e.nativeEvent.contentOffset.y;
        moved();
      },
      onLayout: (e) => {
        const seen = e.nativeEvent.layout.height;
        const shrank = seen < at.current.seen;
        at.current.seen = seen;
        setTall(seen >= PINS_FROM);
        // The keyboard came up and shrank the page, so look again.
        if (shrank) look();
      },
      onContentSizeChange: (_w, h) => {
        at.current.content = h;
        place();
      },
    },
    host,
    pinned,
    stuck: pinned && stuck,
  };
}
