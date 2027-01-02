import { useCallback, useMemo, useRef, useState, type SetStateAction } from 'react';
import {
  DEFAULT_PAPER, PAGE_BREAK, READY_PAPERS, bindPages, heldText, isDarkTone, paperPages, paperText, readPostSides, splitPages, withPageWords, writtenPages,
  type LetterDecor, type LetterPaper, type PaperPage, type PostSides,
} from '@kurda/shared';
import { EMPTY_DRAWING, drawingFrom, type Drawing } from '../draw/drawKit';
import { decorOf, keptNotes, placedFrom, type Placed } from '../letters/PaperDesk';
import { paperStickers, stuckFrom, type Stuck } from '../letters/stickerKit';
import { fontOf } from '../writing/faces';
import { wideOf } from '../writing/setting';
import { keepLastPaper, useLastPaper } from './lastPaper';

/** What a page of a post holds with its words: one of the post's pictures, none yet where it is null, or the post's poll. */
export type Held = { picture: string | null } | 'poll';
/** What a page can be. */
export type PageKind = 'photo' | 'words' | 'poll';

/** What is on one page's paper beside its words; `key` stays with the page wherever it is moved. */
interface Sheet {
  key: number;
  holds: Held | null;
  drawing: Drawing;
  placed: Placed[];
  stuck: Stuck[];
}

let seq = 0;
const newSheet = (): Sheet => ({ key: ++seq, holds: null, drawing: EMPTY_DRAWING, placed: [], stuck: [] });
const sheetHolding = (holds: Held | null): Sheet => ({ ...newSheet(), holds });
const hasMarks = (sheet: Sheet): boolean => sheet.drawing.strokes.length > 0 || sheet.placed.length > 0 || sheet.stuck.length > 0;

const heldAs = (kind: PageKind): Held | null => (kind === 'photo' ? { picture: null } : kind === 'poll' ? 'poll' : null);

/** How large a page's words are written, and what that was worked out from. */
interface Size {
  words: string;
  look: LetterPaper;
  marked: boolean;
  text: number | undefined;
}

/**
 * The paper a post is written on, page by page, and what is drawn, stuck and held on each. The words stay in the
 * draft's body, one page after another (shared post-pages.ts); the rest is kept apart from the draft while writing and
 * joined to it (`decor`) to save and send. The desk shows one page at a time, `page`.
 *
 * A post begins on the paper last chosen, the first time on the typewriter's, and a page's words are as large as suits
 * them, growing smaller as they are written; once something is drawn beside them they keep their size.
 *
 * Pictures added to a few words are an `album`: one caption for all of them, on plain paper, and how pictures and words
 * share the page (`sides`). A page of another kind beside them, or pictures added to pages, a drawing or a poll, gives
 * each picture a page of its own with its own words. A new page starts as what the last one is.
 */
export function usePostPaper({
  body,
  onBody,
  pictures,
  polled,
}: {
  body: string;
  onBody: (change: (body: string) => string) => void;
  /** The post's pictures, by name. */
  pictures: readonly string[];
  /** The post has a poll. */
  polled: boolean;
}) {
  // The paper chosen for this post, null until one is.
  const [chosen, setChosen] = useState<LetterPaper | null>(null);
  const last = useLastPaper();
  const [sheets, setSheets] = useState<Sheet[]>(() => [newSheet()]);
  const [at, setAt] = useState(0);
  const [sides, setSides] = useState<PostSides | null>(null);
  const pages = useMemo(() => splitPages(body), [body]);
  const page = Math.min(at, pages.length - 1);
  const words = pages[page]!;
  const sheet = sheets[page] ?? sheets[0]!;
  const album = pictures.length > 0 && pages.length === 1 && !hasMarks(sheet) && !polled;
  const kinds = pages.map((_, i): Held | null => {
    const held = sheets[i]?.holds ?? null;
    if (pages.length < 2 || held === null) return null;
    if (held === 'poll') return polled ? held : null;
    return held.picture !== null && pictures.includes(held.picture) ? held : { picture: null };
  });
  const heldOn = kinds.map((held) => (held === 'poll' ? 'poll' : (held?.picture ?? ''))).join(' ');
  const ordered = album ? pictures.join(' ') : heldOn.split(' ').filter((name) => name !== 'poll').join(' ');
  /** The post's pictures in the order of their pages. */
  const order = useMemo(() => ordered.split(' ').filter(Boolean), [ordered]);
  const look = chosen ?? (album && !sides ? DEFAULT_PAPER : (last ?? READY_PAPERS[0]!));

  const sizes = useRef(new Map<number, Size>());
  const texts = pages.map((written, i) => {
    const on = sheets[i] ?? sheets[0]!;
    const marked = hasMarks(on);
    const was = sizes.current.get(on.key);
    if (was && was.words === written && was.look === look && was.marked === marked) return was.text;
    const wide = wideOf(fontOf(look), written);
    const text = marked ? heldText(was?.text, written, look, wide) : paperText(written, look, wide);
    sizes.current.set(on.key, { words: written, look, marked, text });
    return text;
  });
  const text = texts[page];
  const paper = useMemo<LetterPaper>(() => ({ ...look, text }), [look, text]);
  const setPaper = useCallback((next: LetterPaper): void => {
    setChosen(next);
    keepLastPaper(next);
  }, []);
  const sized = texts.join(' ');
  const decor = useMemo<LetterDecor>(() => {
    const holds = heldOn.split(' ');
    const on = sized.split(' ').map((size, i): { words: string; on: PaperPage } => {
      const { drawing, placed, stuck } = sheets[i] ?? sheets[0]!;
      const held = holds[i];
      if (held && held !== 'poll') return { words: '', on: { strokes: [], notes: [], picture: order.indexOf(held) } };
      const paper = paperPages(decorOf({ ...look, text: size ? Number(size) : undefined }, drawing, placed, stuck))[0]!;
      return { words: '', on: held ? { ...paper, poll: true } : paper };
    });
    return { ...bindPages(on, look).decor, ...(sides && album ? { sides } : {}) };
  }, [look, sized, sheets, sides, album, heldOn, order]);

  const setWords = useCallback((next: string) => onBody((now) => withPageWords(now, page, next)), [onBody, page]);
  /** Changes one part of what is on the page in hand. */
  const change = useCallback(
    <K extends 'drawing' | 'placed' | 'stuck'>(part: K, next: SetStateAction<Sheet[K]>): void =>
      setSheets((list) => list.map((s, i) => (i === page ? { ...s, [part]: typeof next === 'function' ? next(s[part]) : next } : s))),
    [page],
  );
  const setDrawing = useCallback((next: SetStateAction<Drawing>) => change('drawing', next), [change]);
  const setPlaced = useCallback((next: SetStateAction<Placed[]>) => change('placed', next), [change]);
  const setStuck = useCallback((next: SetStateAction<Stuck[]>) => change('stuck', next), [change]);

  /**
   * Puts a kept or posted text back on the desk at its first page, each drawing replayed so it can be undone as it was
   * made; `names` are its pictures.
   */
  const restorePaper = useCallback((kept: { body: string; decor?: LetterDecor | null } | null, names: readonly string[] = []): void => {
    setChosen(kept?.decor?.paper ?? null);
    const put = writtenPages(kept?.body, kept?.decor).map(({ on }) => {
      const holds = on.poll ? 'poll' : on.picture === undefined ? null : { picture: names[on.picture] ?? null };
      const restored: Sheet = { ...sheetHolding(holds), drawing: drawingFrom(on.strokes), placed: placedFrom(on.notes), stuck: stuckFrom(paperStickers(on.stickers)) };
      sizes.current.set(restored.key, { words: '', look: DEFAULT_PAPER, marked: false, text: on.text });
      return restored;
    });
    setSheets(put);
    setAt(0);
    setSides(readPostSides(kept?.decor?.sides));
  }, []);

  // ── the pages

  /** Whether a page is to have a picture and has none yet. */
  const waits = (i: number): boolean => typeof kinds[i] === 'object' && kinds[i]?.picture === null;
  /** Whether nothing at all is on a page; a poll on the only one there is stands in no `kinds`. */
  const isEmpty = (i: number): boolean =>
    !(pages.length === 1 && polled) && !pages[i]!.trim() && !hasMarks({ ...sheets[i]!, placed: placedFrom(keptNotes(sheets[i]!.placed)) }) && (kinds[i] === null || waits(i));
  /** Turns to a page; a note left without words on the one before goes, as when it is put down. */
  const turnTo = (to: number): void => {
    setPlaced((list) => placedFrom(keptNotes(list)));
    setAt(to);
  };
  const setPages = (words: readonly string[], on: Sheet[]): void => {
    onBody(() => words.join(PAGE_BREAK));
    setSheets(on);
  };
  /** The pages as pages of several kinds: an album's pictures each on one of their own, the first with the caption, and a poll on the page that asks it. */
  const apart = (): { words: string[]; on: Sheet[] } =>
    album
      ? { words: pictures.map((_, i) => (i === 0 ? words : '')), on: pictures.map((picture, i) => ({ ...(i === 0 ? sheet : newSheet()), holds: { picture } })) }
      : { words: [...pages], on: pages.map((_, i) => ({ ...(sheets[i] ?? newSheet()), holds: pages.length === 1 && polled ? 'poll' : kinds[i]! })) };
  /** A new page after the last, of the last one's kind until another is chosen; an empty last page is the new one already. */
  const addPage = (kind?: PageKind): void => {
    const end = pages.length - 1;
    if (!album && isEmpty(end) && (!kind || end > 0)) {
      if (kind) setSheets((list) => list.map((s, i) => (i === end ? { ...s, holds: heldAs(kind) } : s)));
      return turnTo(end);
    }
    const { words: all, on } = apart();
    const last = on[on.length - 1]!.holds;
    setPages([...all, ''], [...on, sheetHolding(kind ? heldAs(kind) : last && last !== 'poll' ? { picture: null } : null)]);
    turnTo(all.length);
  };
  /** Makes the page in hand another kind. */
  const turnInto = (kind: PageKind): void => setSheets((list) => list.map((s, i) => (i === page ? { ...s, holds: heldAs(kind) } : s)));
  /** Puts new pictures on pages of their own: the page in hand where it has nothing on it, then the ones after it. */
  const placePictures = (names: readonly string[]): void => {
    const { words: all, on } = apart();
    const free = pages.length > 1 && isEmpty(page);
    const put = names.map((picture) => sheetHolding({ picture }));
    const from = free ? page : page + 1;
    setPages([...all.slice(0, from), ...names.map(() => ''), ...all.slice(page + 1)], [...on.slice(0, from), ...put, ...on.slice(page + 1)]);
    setAt(from);
  };
  const movePage = (from: number, to: number): void => {
    if (to < 0 || to >= pages.length || from === to) return;
    const moved = <T,>(list: readonly T[]): T[] => {
      const rest = list.filter((_, i) => i !== from);
      return [...rest.slice(0, to), list[from]!, ...rest.slice(to)];
    };
    setPages(moved(pages), moved(sheets.slice(0, pages.length)));
    setAt(to);
  };
  const removePage = (i: number): void => {
    if (pages.length < 2) return;
    setPages(pages.filter((_, n) => n !== i), sheets.filter((_, n) => n !== i));
    setAt(Math.max(0, i < page || page === pages.length - 1 ? page - 1 : page));
  };

  return {
    page,
    keys: pages.map((_, i) => (sheets[i] ?? sheets[0]!).key),
    kinds,
    album,
    order,
    words,
    setWords,
    isEmpty,
    turnTo,
    addPage,
    turnInto,
    placePictures,
    movePage,
    removePage,
    paper,
    /** How light the page in hand is; null with a picture, which stands on the app's own ground. */
    ground: kinds[page] && kinds[page] !== 'poll' ? null : isDarkTone(paper.tone) ? ('dark' as const) : ('light' as const),
    setPaper,
    drawing: sheet.drawing,
    setDrawing,
    placed: sheet.placed,
    setPlaced,
    stuck: sheet.stuck,
    setStuck,
    sides,
    setSides,
    decor,
    restorePaper,
  };
}
