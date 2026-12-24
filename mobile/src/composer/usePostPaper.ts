import { useCallback, useMemo, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { DEFAULT_PAPER, heldText, paperText, readPostSides, type LetterDecor, type LetterPaper, type PostSides } from '@kurda/shared';
import { EMPTY_DRAWING, type Drawing } from '../letters/paperKit';
import { decorOf, drawingFrom, placedFrom, type Placed } from '../letters/PaperDesk';
import { paperStickers, stuckFrom, type Stuck } from '../letters/stickerKit';
import { fontOf } from '../writing/faces';
import { wideOf } from '../writing/setting';
import { keepLastPaper, useLastPaper } from './lastPaper';
import { drawnOrNoted } from './model';

/**
 * The paper a post without pictures is written on, and what is drawn and stuck on it; a post with pictures keeps only its
 * colour and face, for the caption, and how its pictures and words share the page (`sides`). Kept apart from the draft
 * while writing and joined to it (`decor`) to save and send.
 *
 * A post begins on the paper last chosen, and its words are as large as suits them, growing smaller as they are written;
 * once something is drawn beside them they keep their size. A caption begins on plain paper.
 *
 * Pictures and a drawing cannot share a post, so adding pictures to a sheet with something drawn or stuck on it asks
 * first (`asking`): keep the drawing, or let it go and add them. Nothing is dropped without the writer saying so.
 */
export function usePostPaper({ words, pictured }: { words: string; pictured: boolean }) {
  // The paper chosen for this post, null until one is.
  const [chosen, setChosen] = useState<LetterPaper | null>(null);
  const last = useLastPaper();
  const [drawing, setDrawing] = useState<Drawing>(EMPTY_DRAWING);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [stuck, setStuck] = useState<Stuck[]>([]);
  const [sides, setSides] = useState<PostSides | null>(null);
  const onPaper = drawing.strokes.length > 0 || placed.length > 0 || stuck.length > 0;
  const look = chosen ?? (pictured && !sides ? DEFAULT_PAPER : (last ?? DEFAULT_PAPER));
  const held = useRef<number | undefined>(undefined);
  const wide = wideOf(fontOf(look), words);
  held.current = onPaper ? heldText(held.current, words, look.style, wide) : paperText(words, look.style, wide);
  const text = held.current;
  const paper = useMemo<LetterPaper>(() => ({ ...look, text }), [look, text]);
  const setPaper = useCallback((next: LetterPaper): void => {
    setChosen(next);
    keepLastPaper(next);
  }, []);
  const decor = useMemo<LetterDecor>(() => ({ ...decorOf(paper, drawing, placed, stuck), ...(sides ? { sides } : {}) }), [paper, drawing, placed, stuck, sides]);

  /** Puts a kept or posted paper back on the desk, its drawing replayed so it can be undone as it was made. */
  const restorePaper = useCallback((kept: LetterDecor | null | undefined): void => {
    setChosen(kept?.paper ?? null);
    held.current = kept?.paper.text;
    setDrawing(drawingFrom(kept?.strokes ?? []));
    setPlaced(placedFrom(kept?.notes ?? []));
    setStuck(stuckFrom(paperStickers(kept?.stickers)));
    setSides(readPostSides(kept?.sides));
  }, []);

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
    setDrawing(EMPTY_DRAWING);
    setPlaced([]);
    drawnNow.current = false;
    const then = afterAsking.current;
    afterAsking.current = null;
    then?.();
  };

  return {
    paper,
    setPaper,
    drawing,
    setDrawing,
    placed,
    setPlaced,
    stuck,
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
