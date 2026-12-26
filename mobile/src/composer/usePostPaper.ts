import { useCallback, useMemo, useRef, useState, type SetStateAction } from 'react';
import { Keyboard } from 'react-native';
import {
  DEFAULT_PAPER, PAGE_BREAK, READY_PAPERS, bindPages, heldText, paperPages, paperText, readPostSides, splitPages, withPageWords, writtenPages,
  type LetterDecor, type LetterPaper, type PostSides,
} from '@kurda/shared';
import { EMPTY_DRAWING, type Drawing } from '../letters/paperKit';
import { decorOf, drawingFrom, keptNotes, placedFrom, type Placed } from '../letters/PaperDesk';
import { paperStickers, stuckFrom, type Stuck } from '../letters/stickerKit';
import { fontOf } from '../writing/faces';
import { wideOf } from '../writing/setting';
import { keepLastPaper, useLastPaper } from './lastPaper';
import { drawnOrNoted } from './model';

/** What is on one page's paper beside its words; `key` stays with the page wherever it is moved. */
interface Sheet {
  key: number;
  drawing: Drawing;
  placed: Placed[];
  stuck: Stuck[];
}

let seq = 0;
const newSheet = (): Sheet => ({ key: ++seq, drawing: EMPTY_DRAWING, placed: [], stuck: [] });
const hasMarks = (sheet: Sheet): boolean => sheet.drawing.strokes.length > 0 || sheet.placed.length > 0 || sheet.stuck.length > 0;

/** How large a page's words are written, and what that was worked out from. */
interface Size {
  words: string;
  look: LetterPaper;
  marked: boolean;
  text: number | undefined;
}

/**
 * The paper a post without pictures is written on, page by page, and what is drawn and stuck on each; a post with
 * pictures keeps only its colour and face, for the caption, and how its pictures and words share the page (`sides`).
 * The words stay in the draft's body, one page after another (shared post-pages.ts); the rest is kept apart from the
 * draft while writing and joined to it (`decor`) to save and send. The desk shows one page at a time, `page`.
 *
 * A post begins on the paper last chosen, the first time on the typewriter's, and a page's words are as large as suits them, growing smaller as they are
 * written; once something is drawn beside them they keep their size. A caption begins on plain paper.
 *
 * Pictures and a drawing cannot share a post, so adding pictures to pages with something drawn or stuck on them asks
 * first (`asking`): keep the drawing, or let it go and add them. Nothing is dropped without the writer saying so.
 */
export function usePostPaper({ body, onBody, pictured }: { body: string; onBody: (change: (body: string) => string) => void; pictured: boolean }) {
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
  const look = chosen ?? (pictured && !sides ? DEFAULT_PAPER : (last ?? READY_PAPERS[0]!));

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
    const on = sized.split(' ').map((size, i) => {
      const { drawing, placed, stuck } = sheets[i] ?? sheets[0]!;
      return { words: '', on: paperPages(decorOf({ ...look, text: size ? Number(size) : undefined }, drawing, placed, stuck))[0]! };
    });
    return { ...bindPages(on, look).decor, ...(sides ? { sides } : {}) };
  }, [look, sized, sheets, sides]);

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

  /** Puts a kept or posted text back on the desk at its first page, each drawing replayed so it can be undone as it was made. */
  const restorePaper = useCallback((kept: { body: string; decor?: LetterDecor | null } | null): void => {
    setChosen(kept?.decor?.paper ?? null);
    const put = writtenPages(kept?.body, kept?.decor).map(({ on }) => {
      const restored: Sheet = { ...newSheet(), drawing: drawingFrom(on.strokes), placed: placedFrom(on.notes), stuck: stuckFrom(paperStickers(on.stickers)) };
      sizes.current.set(restored.key, { words: '', look: DEFAULT_PAPER, marked: false, text: on.text });
      return restored;
    });
    setSheets(put);
    setAt(0);
    setSides(readPostSides(kept?.decor?.sides));
  }, []);

  // ── the pages

  /** Whether nothing at all is on a page. */
  const isEmpty = (i: number): boolean => !pages[i]!.trim() && !hasMarks({ ...sheets[i]!, placed: placedFrom(keptNotes(sheets[i]!.placed)) });
  /** Turns to a page; a note left without words on the one before goes, as when it is put down. */
  const turnTo = (to: number): void => {
    setPlaced((list) => placedFrom(keptNotes(list)));
    setAt(to);
  };
  /** A new page after the last; an empty last page is the new one already. */
  const addPage = (): void => {
    const end = pages.length - 1;
    if (isEmpty(end)) return turnTo(end);
    onBody((now) => now + PAGE_BREAK);
    setSheets((list) => [...list.slice(0, pages.length), newSheet()]);
    turnTo(end + 1);
  };
  const setPages = (words: string[], on: Sheet[]): void => {
    onBody(() => words.join(PAGE_BREAK));
    setSheets(on);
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

  // ── pictures instead of a drawing

  const [asking, setAsking] = useState(false);
  const afterAsking = useRef<(() => void) | null>(null);
  const drawnNow = useRef(false);
  drawnNow.current = drawnOrNoted(decor);
  const unlessDrawn = useCallback((then: () => void) => {
    if (!drawnNow.current) return then();
    afterAsking.current = then;
    Keyboard.dismiss();
    setAsking(true);
  }, []);
  const keepDrawing = () => {
    afterAsking.current = null;
    setAsking(false);
  };
  const dropDrawing = () => {
    setAsking(false);
    setSheets((list) => list.map((s, i) => ({ ...s, drawing: EMPTY_DRAWING, placed: [], stuck: i === 0 ? s.stuck : [] })));
    drawnNow.current = false;
    const then = afterAsking.current;
    afterAsking.current = null;
    then?.();
  };

  return {
    page,
    keys: pages.map((_, i) => (sheets[i] ?? sheets[0]!).key),
    words,
    setWords,
    isEmpty,
    turnTo,
    addPage,
    movePage,
    removePage,
    paper,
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
    asking,
    drawnNow,
    unlessDrawn,
    keepDrawing,
    dropDrawing,
  };
}
