import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, Dimensions, Keyboard, Platform, Pressable, StyleSheet, View, type TextStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving from 'react-native-reanimated';
import { ArabicScript, Text, TextInput } from '../theme/Text';
import {
  DRAW_TOOLS,
  NOTES_MAX,
  NOTE_MAX,
  NOTE_SIZES,
  PAINTS,
  PAPER_H,
  PAPER_PRINT,
  PAPER_RULE,
  PAPER_W,
  STICKERS_MAX,
  letterProblem,
  paperInsets,
  paperLay,
  isDarkTone,
  type DrawTool,
  type LetterDecor,
  type LetterPaper,
  type Paint,
  type PaperNote,
  type PaperStroke,
  type PaperTone,
  type StickerKind,
} from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import type { Mentioning } from '../social/MentionPeople';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { ease, timing } from '../theme/animate';
import { duration } from '../theme/motion';
import type { Limits } from '../theme/holding';
import { useHeld, useHolding, type Holding } from '../theme/useHolding';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useCourseDialect } from '../learn/courseDialect';
import { haptic } from '../feedback/haptics';
import {
  DRAWING_DEEPEST,
  EMPTY_DRAWING,
  PEN_SIZES,
  RUB_REACH,
  Rub,
  addStroke,
  canDrawMore,
  clearDrawing,
  eraseStrokes,
  moveNote,
  sheetLength,
  placeForNote,
  pointsLeft,
  redo,
  strokesLeft,
  turnNote,
  undo,
  widthFor,
  type Drawing,
  type PenSize,
} from './paperKit';
import {
  LiveLines,
  NoteMark,
  PAINT_NAME,
  PaperPicture,
  RUBBED,
  StrokeLines,
  describePaper,
  noteReach,
  useSheetColors,
  useSheetWidth,
  writingDirection,
  writingFrame,
  writingType,
} from './PaperSheet';
import { LeavesWhole } from './LeavesWhole';
import { PaperChoices } from './PaperChoices';
import { Choice, EraserSample, Glyph, PaintDot, ReadyPapers, SizeDot, SwatchRow, ToolAction, ToolBar, ToolSample, type PaperTool } from './PaperTools';
import { CaretMirror } from '../writing/CaretMirror';
import { Carriage, lampOf, machineReach, useCarriage } from '../writing/Carriage';
import { FirstLine, useTypeOut } from '../writing/FirstLine';
import { LampSwitch } from '../writing/LampSwitch';
import { useLightsOut } from '../writing/lightsOut';
import { ROOM_DARK, RoomGlow, warmed } from '../writing/RoomLight';
import { SheetBend, SheetTop } from '../writing/SheetTop';
import { TypedInk } from '../writing/TypedInk';
import { fontOf, hasArabic, useWritingFaces } from '../writing/faces';
import { useTypewriterFeel } from '../writing/typewriterFeel';
import type { PaperHost } from './usePaperScroll';
import { usePen } from './usePen';
import { StickerBoard } from './StickerBoard';
import { StickerSheet } from './StickerTray';
import { freeInSight, keptStickers, middleInSight, nextStickerKey, placeSticker, type Stuck } from './stickerKit';

/**
 * The desk a sheet of paper is written on, for a letter (LetterComposer.tsx) and a post (composer/ComposeScreen.tsx)
 * alike. Five tools sit above the sheet, where a drawing hand does not cover them: Write (type on the rules, a
 * typewriter's carriage riding the line being written, with ready-made papers to change to in a tap), Paper (its colour,
 * lines, face and ink, one by one), Stickers (slapped on from a tray, then dragged, sized and turned; StickerBoard.tsx),
 * Draw (pen, brush, marker, pencil or crayon and an eraser, with undo, redo and an undoable clear) and Text (notes placed
 * by a tap, dragged, and restyled). An empty page
 * offers a first line in the writer's Kurdish (writing/FirstLine.tsx).
 *
 * What is written is the host's to keep (words, paper, drawing, notes and stickers come in and go out as props), so each host
 * saves and sends it its own way; the desk keeps only what the hands are doing. Drawing holds the page still; two
 * fingers scroll it instead, and a hand resting on the glass is ignored. Where drawing is not allowed, Draw is locked
 * and says why. The page keeps what is being typed above the keyboard (`host`).
 *
 * A post may be written over several pages, one on the desk at a time (`page`): turning to another slides its sheet in,
 * with the same tool still in hand and the keyboard where it was.
 */

/** A note with a stable key, so the same note stays under a finger while others come and go. */
export interface Placed {
  key: number;
  note: PaperNote;
}

const hasWords = (p: Placed): boolean => p.note.text.trim().length > 0;

/** Notes as the desk holds them, keyed by their place. */
export const placedFrom = (notes: readonly PaperNote[]): Placed[] => notes.map((note, key) => ({ key, note }));

/** A letter of any script. */
const LETTER = /\p{L}/u;
/** The notes worth keeping: those with words. */
export const keptNotes = (placed: readonly Placed[]): PaperNote[] => placed.filter(hasWords).map((p) => p.note);

/** A kept drawing replayed stroke by stroke, so it can be undone as it was made. */
export const drawingFrom = (strokes: readonly PaperStroke[]): Drawing => strokes.reduce(addStroke, EMPTY_DRAWING);

/** The paper with what is drawn and stuck on it, as it is sent; stickers are left out when there are none. */
export function decorOf(paper: LetterPaper, drawing: Drawing, placed: readonly Placed[], stuck: readonly Stuck[] = []): LetterDecor {
  const decor: LetterDecor = { paper, strokes: [...drawing.strokes], notes: keptNotes(placed) };
  return stuck.length > 0 ? { ...decor, stickers: keptStickers(stuck) } : decor;
}

/** The words that name what is being written; a letter's unless the host says otherwise. */
export interface DeskWords {
  /** The tool bar's name. */
  tools: TranslationKey;
  /** Said once the notes are full, with `{max}`. */
  notesFull: TranslationKey;
  /** Said of a note holding a link, or a way to be reached. */
  noteLink: TranslationKey;
  noteContact: TranslationKey;
  /** Said once the stickers are full, with `{max}`. */
  stickersFull: TranslationKey;
}

const LETTER_WORDS: DeskWords = {
  tools: 'letters.paper.tools',
  notesFull: 'letters.paper.notesFull',
  noteLink: 'letters.paper.noteLink',
  noteContact: 'letters.paper.noteContact',
  stickersFull: 'letters.paper.stickersFull',
};

/** How far a screen reader's move action takes a note, in page units: a line down, or a little along it. */
const NUDGE = { x: 60, y: PAPER_RULE } as const;

/** What a finger on the paper holds: a drawing tool, or the eraser. */
type PenTool = DrawTool | 'eraser';
const PEN_TOOLS: readonly PenTool[] = [...DRAW_TOOLS, 'eraser'];

/** Each drawing tool by name, for its choice. */
const PEN_NAME: Readonly<Record<DrawTool, TranslationKey>> = {
  pen: 'letters.paper.pen',
  brush: 'letters.paper.brush',
  marker: 'letters.paper.marker',
  pencil: 'letters.paper.pencil',
  crayon: 'letters.paper.crayon',
};

/** No lines under the eraser. */
const NONE_RUBBED: ReadonlySet<number> = new Set();

/** Whether two lists hold the same lines in the same places, so an eraser's pass still lines up with the drawing. */
const sameLines = (a: readonly PaperStroke[], b: readonly PaperStroke[]): boolean => a.length === b.length && a.every((s, i) => s === b[i]);

export interface PaperDeskProps {
  /** The sheet's name, said before its paper is described. */
  label: string;
  /** What the writing field says it is for, to a screen reader. */
  hint: string;
  /**
   * The writing field's own name, when it is not the sheet's: the paper is then described in its hint instead, so the
   * field keeps a short name it is known by.
   */
  fieldLabel?: string;
  placeholder: string;
  body: string;
  onBody: (text: string) => void;
  /** Somebody being mentioned in the writing, whose row the screen stands over its foot; not in a letter. */
  naming?: Mentioning['field'];
  paper: LetterPaper;
  onPaper: (paper: LetterPaper) => void;
  drawing: Drawing;
  onDrawing: Dispatch<SetStateAction<Drawing>>;
  placed: readonly Placed[];
  onPlaced: Dispatch<SetStateAction<Placed[]>>;
  stuck: readonly Stuck[];
  onStuck: Dispatch<SetStateAction<Stuck[]>>;
  /** Whether this sheet may carry a drawing; a locked Draw says `drawLocked` instead. */
  canDraw: boolean;
  drawLocked?: TranslationKey;
  /** How many characters the field takes: a little past the limit, so the counter can say how far over. */
  maxLength: number;
  /** Opened by asking to write, so the pen goes straight to the paper. */
  autoFocus?: boolean;
  /** The page the sheet lies on, held still while drawing and scrolled to keep the writing in sight. */
  host?: PaperHost;
  words?: DeskWords;
  /** Handed the writing field too, for a host that moves the cursor to it. */
  inputRef?: React.MutableRefObject<TextInput | null>;
  /** Handed the sheet itself, for a host that sends it off folded (composer/PaperPlane.tsx). */
  sheetRef?: React.RefObject<View | null>;
  /** A tool the host asks to be picked, from a button of its own; `n` goes up with each ask, so the same tool can be asked again. */
  asked?: { tool: PaperTool; n: number } | null;
  /** No longer a sheet than what is on it needs, for a question with its answers under it. */
  short?: boolean;
  /** How much of what stands under the sheet is to show while the sheet is written on. */
  below?: number;
  /** How far the typewriter's sheet may reach past the desk's sides, in points, so its paper runs the width of the screen. */
  bleed?: number;
  /** Handed the bar of tools, for a host that keeps it in sight as the page scrolls. The desk draws it itself otherwise. */
  onTools?: (tools: React.ReactNode) => void;
  /** Which page of the text is on the desk, and the paper of them all, whose drawings share one post's room. */
  page?: number;
  whole?: LetterDecor;
  testID?: string;
}

export function PaperDesk({
  label,
  hint,
  fieldLabel,
  placeholder,
  body,
  onBody,
  naming,
  paper,
  onPaper,
  drawing,
  onDrawing: setDrawing,
  placed,
  onPlaced: setPlaced,
  stuck,
  onStuck: setStuck,
  canDraw,
  drawLocked = 'letters.paper.drawLocked',
  maxLength,
  autoFocus = false,
  host,
  words = LETTER_WORDS,
  inputRef,
  sheetRef,
  asked,
  short = false,
  below = 0,
  bleed = 0,
  onTools,
  page = 0,
  whole,
  testID,
}: PaperDeskProps): React.JSX.Element {
  const { t, rtl } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const dialect = useCourseDialect();
  useWritingFaces();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);

  const [tool, setTool] = useState<PaperTool>('write');
  const [pen, setPen] = useState<{ tool: PenTool; size: PenSize; paint: Paint }>({ tool: 'pen', size: 'm', paint: paper.ink });
  const [chosen, setChosen] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [picking, setPicking] = useState(false);
  const [notesFull, setNotesFull] = useState(false);
  // The height of the writing alone, in points (measured by its twin).
  const [wordsTall, setWordsTall] = useState(0);
  const sheet = useSheetColors(paper);
  const font = fontOf(paper);
  const typewriter = font === 'typewriter';
  const [width, setWidth] = useSheetWidth(typewriter ? bleed : 0);
  // Where the caret is in the words, null at their end, where it almost always is, and whether some of them are picked out.
  const [caretAt, setCaretAt] = useState<number | null>(null);
  const [picked, setPicked] = useState(false);
  const [focused, setFocused] = useState(false);
  // The first lines on offer for an empty page are showing.
  const [asksFirst, setOffering] = useState(false);
  // A question with its answers under it needs no first line.
  const offering = asksFirst && !short;

  const input = useRef<TextInput>(null);
  const noteField = useRef<TextInput>(null);
  const caret = useRef<View>(null);
  const canvas = useRef<View>(null);
  // The composer's handle on the sheet when it holds one, so it can find the sheet on screen; the desk's own otherwise.
  const ownSheet = useRef<View>(null);
  const sheetView = sheetRef ?? ownSheet;
  const typing = useRef(false);
  const nextKey = useRef(0);
  const bodyNow = useRef(body);
  bodyNow.current = body;
  const carriage = useCarriage(body, page);
  const [lightsOut, setLightsOut] = useLightsOut();
  const caretLine = carriage.caret?.line ?? null;

  const scale = width / PAPER_W;
  const lay = useMemo(() => paperLay(paper), [paper]);
  const step = lay.rule * scale;
  const notes = useMemo(() => placed.map((p) => p.note), [placed]);
  const decor = useMemo(() => decorOf(paper, drawing, placed, stuck), [paper, drawing, placed, stuck]);
  const kept = decor.notes;
  // How far down the sheet the writing reaches, in page units, and in points with the room under it.
  const writing = scale > 0 && wordsTall > 0 ? wordsTall / scale + lay.top : 0;
  const written = (writing + lay.foot) * scale;
  // A short sheet has one line's room under the writing where a page has two.
  const length = sheetLength(writing + lay.foot - (short ? lay.rule : 0), { strokes: drawing.strokes, notes, stickers: decor.stickers, short });
  const room = useMemo(() => canDrawMore(whole ?? decor, page), [whole, decor, page]);
  const drawingOn = tool === 'draw' && canDraw;

  // The keyboard rises a moment after opening, once the paper is in place, unless another tool was picked meanwhile.
  const toolNow = useRef(tool);
  toolNow.current = tool;
  useEffect(() => {
    if (!autoFocus) return;
    const soon = setTimeout(() => {
      if (toolNow.current === 'write') input.current?.focus();
    }, 250);
    return () => clearTimeout(soon);
  }, [autoFocus]);

  // A first line chosen for an empty page types itself out, then the keyboard comes up to go on from it.
  const typeOut = useTypeOut(
    (text) => {
      onBody(text);
      setCaretAt(null);
    },
    () => {
      if (toolNow.current === 'write') input.current?.focus();
    },
  );
  /** The writer's own keys, which stop a line still typing itself out where it got to. */
  const write = (text: string): void => {
    typeOut.stop();
    onBody(text);
  };
  useTypewriterFeel(body, font, { keys: focused, typingOut: typeOut.typing, page });

  // The page holds still while the pen is in hand, and is released when the paper is put away.
  useEffect(() => {
    host?.lock(drawingOn);
    return () => host?.lock(false);
  }, [host, drawingOn]);

  /** Puts the current note down; a note left without words is removed. */
  const putDown = (): void => {
    setPlaced((list) => list.filter(hasWords));
    setChosen(null);
  };

  const choose = (next: PaperTool): void => {
    setAsking(false);
    setNotesFull(false);
    setOffering(false);
    if (next !== 'text') putDown();
    setTool(next);
    if (next === 'write') {
      setTimeout(() => input.current?.focus(), 0);
      return;
    }
    input.current?.blur();
    Keyboard.dismiss();
    if (next === 'stickers') setPicking(true);
    // Brings the tools and the sheet into sight together, to draw, stick on or choose a paper.
    if (next === 'draw' || next === 'stickers' || next === 'paper') host?.reveal(canvas.current, { once: true });
  };

  const chooseNow = useRef(choose);
  chooseNow.current = choose;
  useEffect(() => {
    if (asked) chooseNow.current(asked.tool);
  }, [asked]);

  const toolsLabel = t(words.tools);
  const bar = useMemo(
    () => <ToolBar tool={tool} onTool={(next) => chooseNow.current(next)} canDraw={canDraw} label={toolsLabel} drawLocked={drawLocked} />,
    [tool, canDraw, toolsLabel, drawLocked],
  );
  useLayoutEffect(() => onTools?.(bar), [onTools, bar]);
  useLayoutEffect(() => () => onTools?.(null), [onTools]);

  // ── drawing

  // Lines under the eraser, shown faint while it is on them and faded out as it lifts.
  const [rubbed, setRubbed] = useState<ReadonlySet<number>>(NONE_RUBBED);
  const fade = useRef(new Animated.Value(RUBBED)).current;
  // A pass of the eraser fading out: the lines it took, from the drawing as it was when the pass began.
  const going = useRef<{ touched: ReadonlySet<number>; strokes: readonly PaperStroke[]; from: PaperDeskProps['onDrawing'] } | null>(null);
  /**
   * Takes the faded lines out as one undoable step, unless the drawing changed meanwhile, and readies the next pass;
   * returns the lines left, for a pass that begins before the drawing has caught up.
   */
  const finishRub = (): readonly PaperStroke[] => {
    const g = going.current;
    going.current = null;
    fade.stopAnimation();
    setRubbed(NONE_RUBBED);
    fade.setValue(RUBBED);
    if (!g) return drawing.strokes;
    g.from((d) => (sameLines(d.strokes, g.strokes) ? eraseStrokes(d, g.touched) : d));
    return g.strokes.filter((_, i) => !g.touched.has(i));
  };

  /** The eraser's pass under way. */
  const rub = useRef<Rub | null>(null);
  const showRubbed = (): void => setRubbed(rub.current?.touched.size ? new Set(rub.current.touched) : NONE_RUBBED);

  const line = { tool: pen.tool === 'eraser' ? DRAW_TOOLS[0] : pen.tool, color: pen.paint, width: pen.tool === 'eraser' ? 0 : widthFor(pen.tool, pen.size) };
  const left = useMemo(() => pointsLeft(whole ?? decor, page), [whole, decor, page]);
  const hand = usePen(
    drawingOn ? { pen: pen.tool === 'eraser' ? null : line, scale, length, room: left, strokes: strokesLeft(whole ?? decor) } : null,
    {
      onStroke: (stroke) => {
        // A pass still fading out is taken out first, as its places are those of the drawing it was made on.
        finishRub();
        setDrawing((d) => addStroke(d, stroke));
      },
      onPage: (dy) => host?.by(dy),
      onRub: (x, y) => {
        // Begun again at another finger, it is the same pass; one still fading out is done with first.
        rub.current = new Rub(rub.current?.strokes ?? finishRub(), RUB_REACH[pen.size], x, y);
        showRubbed();
      },
      onRubTo: (x, y) => {
        if (rub.current?.to(x, y)) showRubbed();
      },
      onRubOff: () => {
        rub.current = null;
        showRubbed();
      },
      onRubbed: () => {
        const pass = rub.current;
        rub.current = null;
        if (!pass || pass.touched.size === 0) return;
        going.current = { touched: new Set(pass.touched), strokes: pass.strokes, from: setDrawing };
        if (reduce) finishRub();
        else
          timing(fade, 0, duration.base).start(({ finished }) => {
            if (finished) finishRub();
          });
      },
    },
  );

  // ── turning to another page

  const [turned, setTurned] = useState(page);
  const [slide] = useState(() => new Animated.Value(0));
  if (turned !== page) {
    setTurned(page);
    setChosen(null);
    setAsking(false);
    setNotesFull(false);
    setOffering(false);
    setCaretAt(null);
  }
  const before = useRef(page);
  const turnPage = useRef<(on: boolean) => void>(() => undefined);
  turnPage.current = (on) => {
    // What was under way belongs to the page before: a line typing itself out, an eraser's pass still fading.
    typeOut.stop();
    if (going.current) finishRub();
    if (typing.current) host?.reveal(caret.current);
    else host?.reveal(canvas.current, { once: true });
    if (reduce) return;
    slide.setValue(on === rtl ? -1 : 1);
    timing(slide, 0, duration.base, { easing: ease.out }).start();
  };
  useLayoutEffect(() => {
    if (before.current === page) return;
    const on = page > before.current;
    before.current = page;
    turnPage.current(on);
  }, [page]);
  const sliding = {
    opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: slide.interpolate({ inputRange: [-1, 1], outputRange: [-SLIDE, SLIDE] }) }],
  };

  // ── notes

  const chosenOne = chosen !== null ? (placed.find((p) => p.key === chosen) ?? null) : null;
  const chosenNote = chosenOne?.note ?? null;

  const addNote = (at?: { x: number; y: number }): void => {
    setNotesFull(false);
    const list = placed.filter(hasWords);
    if (list.length >= NOTES_MAX) {
      setNotesFull(true);
      return;
    }
    const place = at ?? placeForNote(list.map((p) => p.note), writing, length);
    // Past every key in use, including notes the host brought back after the desk opened.
    const key = Math.max(nextKey.current, ...placed.map((p) => p.key + 1));
    nextKey.current = key + 1;
    setPlaced([...list, { key, note: { text: '', x: Math.round(place.x), y: Math.round(place.y), size: 'm', color: paper.ink, turn: 0 } }]);
    setChosen(key);
    setTimeout(() => noteField.current?.focus(), 0);
  };

  const changeNote = (key: number, change: (note: PaperNote) => PaperNote): void => {
    setPlaced((list) => list.map((p) => (p.key === key ? { key, note: change(p.note) } : p)));
  };

  const pickNote = (key: number): void => {
    if (chosen === key) return;
    // The note being edited is put down first, and removed if left without words.
    setPlaced((list) => list.filter((p) => p.key === key || hasWords(p)));
    setChosen(key);
  };

  const deleteNote = (key: number): void => {
    setPlaced((list) => list.filter((p) => p.key !== key));
    setChosen(null);
    setNotesFull(false);
  };

  // A finger moves a note anywhere on the sheet, and neither sizes nor turns it.
  const deep = Math.min(length, DRAWING_DEEPEST);
  const noteLimits = useMemo<Limits>(() => ({ x: [0, PAPER_W], y: [0, deep], size: [1, 1], turn: [0, 0] }), [deep]);
  const noteHolding = useHolding(
    { scale: scale || 1 },
    {
      onTake: (key) => {
        host?.lock(true);
        pickNote(key);
      },
      onLetGo: () => host?.lock(false),
      onPut: (key, { x, y }) => changeNote(key, (n) => moveNote(n, x, y, length)),
    },
  );

  /** A tap on the paper with the Text tool: adds a note there, or puts down the one being edited. */
  const tapPaper = (x: number, y: number): void => {
    if (chosen !== null) {
      putDown();
      noteField.current?.blur();
      return;
    }
    // A tap without coordinates (screen reader, keyboard) puts the note in the default spot.
    addNote(Number.isFinite(x) && Number.isFinite(y) ? { x: x / (scale || 1), y: y / (scale || 1) } : undefined);
  };

  // ── stickers

  // A sticker lies anywhere a note may, on the sheet as long as it is now.
  const stickerArea = { width: PAPER_W, height: deep };
  /** Slaps a sticker on the part of the sheet in sight, clear of the words while there is room. */
  const addSticker = (kind: StickerKind): void => {
    if (stuck.length >= STICKERS_MAX) return;
    const area = stickerArea;
    const place = (top: number, height: number): void => {
      const sight = [top, height || length * scale, Dimensions.get('window').height, scale, area] as const;
      const centre = middleInSight(...sight);
      const free = freeInSight(...sight, body ? writing : 0);
      setStuck((list) => {
        if (list.length >= STICKERS_MAX) return list;
        const sticker = placeSticker(kind, centre, area, list.length, { ...free, stuck: list.map((s) => s.sticker) });
        return [...list, { key: nextStickerKey(list), sticker }];
      });
      haptic('tap');
    };
    const node = sheetView.current;
    if (node && typeof node.measureInWindow === 'function') node.measureInWindow((_x, top, _w, height) => place(top, height));
    else place(0, 0);
  };

  const noteProblem = chosenNote ? letterProblem(chosenNote.text) : null;
  const noteSaid = noteProblem === 'contact' ? t(words.noteContact) : noteProblem === 'link' ? t(words.noteLink) : null;

  // ── the paper

  const changePaper = (next: LetterPaper): void => {
    // A pen in the writing's ink follows the ink when it changes.
    if (next.ink !== paper.ink && pen.paint === paper.ink) setPen((p) => ({ ...p, paint: next.ink }));
    onPaper(next);
  };

  const described = describePaper(t, decor);
  const sheetLabel = `${label}. ${described}`;
  // The line being written and its carriage are kept above the keyboard, with the line before it, or on the first line
  // the head of the sheet, unless something under the sheet is to show too; until the caret is measured, the last
  // written line and the two under it.
  const lineBefore = below > 0 ? 0 : 1;
  const caretTop =
    caretLine === null ? Math.max(0, written - (lay.foot + lay.rule * 2) * scale) : caretLine < lineBefore ? 0 : lay.top * scale + (caretLine - lineBefore) * step;
  const machine = typewriter ? machineReach({ step, size: lay.text * scale }, width) : CARRIAGE_FOOT * step;
  const caretFoot = caretLine === null ? caretTop + lay.rule * 3 * scale : lay.top * scale + caretLine * step + machine;
  const underCaret = below > 0 ? length * scale - caretFoot + below : UNDER_CARRIAGE;
  const keepCaretInSight = (): void => {
    if (typing.current) host?.reveal(caret.current, { room: underCaret });
  };
  // A new line feeds the paper up a line at once, as a platen turns, so the line being written stays in sight.
  useEffect(() => {
    if (typing.current) host?.reveal(caret.current, { room: underCaret });
  }, [caretLine, underCaret, host]);

  // ── the panel under the tools

  const paints = (value: Paint, onPick: (paint: Paint) => void): React.JSX.Element => (
    <SwatchRow label={t('letters.paper.colour')} testID={id('paints')}>
      {PAINTS.map((paint) => (
        <Choice key={paint} label={t(PAINT_NAME[paint])} checked={paint === value} onPress={() => onPick(paint)} testID={id(`paint-${paint}`)}>
          <PaintDot paint={paint} tone={paper.tone} />
        </Choice>
      ))}
    </SwatchRow>
  );

  // Samples are shown in the script the writing is in, or will be: the course's, until the first word says.
  const arabic = LETTER.test(body) ? hasArabic(body) : dialect === 'ckb';
  let panel: React.JSX.Element | null = null;
  if (tool === 'draw' && !canDraw) {
    panel = (
      <View style={[styles.reason, { flexDirection: dir.row }]} accessibilityLiveRegion="polite" testID={id('draw-locked')}>
        <Icon name="lock" size={15} color={colors.textSecondary} grows />
        <Text style={[styles.quiet, styles.fill, dir.text, { color: colors.textSecondary }]}>{t(drawLocked)}</Text>
      </View>
    );
  } else if (tool === 'draw') {
    const erasing = pen.tool === 'eraser';
    panel = (
      <View style={styles.panel}>
        <SwatchRow label={t('letters.paper.draw')} testID={id('pens')}>
          {PEN_TOOLS.map((each) => (
            <Choice
              key={each}
              label={t(each === 'eraser' ? 'letters.paper.eraser' : PEN_NAME[each])}
              checked={pen.tool === each}
              onPress={() => setPen((p) => ({ ...p, tool: each }))}
              testID={id(`pen-${each}`)}
            >
              {each === 'eraser' ? <EraserSample tone={paper.tone} /> : <ToolSample tool={each} paint={pen.paint} tone={paper.tone} />}
            </Choice>
          ))}
        </SwatchRow>
        {asking ? (
          <View style={styles.ask} accessibilityLiveRegion="polite">
            <Text style={[styles.quiet, dir.text, { color: colors.textPrimary }]}>{t('letters.paper.clearAsk')}</Text>
            <View style={[styles.askActions, { flexDirection: dir.row }]}>
              <ClayButton
                label={t('letters.paper.clearYes')}
                onPress={() => {
                  setDrawing((d) => clearDrawing(d));
                  setAsking(false);
                }}
                variant="outline"
                style={styles.askAction}
                testID={id('clear-yes')}
              />
              <ClayButton label={t('letters.paper.clearKeep')} onPress={() => setAsking(false)} variant="outline" style={styles.askAction} testID={id('clear-keep')} />
            </View>
          </View>
        ) : (
          <View style={[styles.line, { flexDirection: dir.row }]}>
            <View style={[styles.group, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('letters.paper.size')}>
              {PEN_SIZES.map((size) => (
                <Choice
                  key={size}
                  label={t(`letters.paper.size.${size}`)}
                  checked={pen.size === size}
                  onPress={() => setPen((p) => ({ ...p, size }))}
                  testID={id(`size-${size}`)}
                >
                  <SizeDot tool={pen.tool} size={size} paint={pen.paint} tone={paper.tone} />
                </Choice>
              ))}
            </View>
            <View style={[styles.group, { flexDirection: dir.row }]}>
              <ToolAction label={t('common.undo')} onPress={() => setDrawing((d) => undo(d))} disabled={drawing.done.length === 0} testID={id('undo')}>
                <Glyph kind={rtl ? 'redo' : 'undo'} color={colors.textPrimary} size={20} />
              </ToolAction>
              <ToolAction label={t('letters.paper.redo')} onPress={() => setDrawing((d) => redo(d))} disabled={drawing.undone.length === 0} testID={id('redo')}>
                <Glyph kind={rtl ? 'undo' : 'redo'} color={colors.textPrimary} size={20} />
              </ToolAction>
              <ToolAction label={t('letters.paper.clear')} onPress={() => setAsking(true)} disabled={drawing.strokes.length === 0} testID={id('clear')}>
                <Icon name="trash" size={19} color={colors.textPrimary} />
              </ToolAction>
            </View>
          </View>
        )}
        {/* The eraser has no colour; it says how it works instead. */}
        {erasing ? null : paints(pen.paint, (paint) => setPen((p) => ({ ...p, paint })))}
        <Text
          style={[styles.caption, dir.text, { color: room || erasing ? colors.textSecondary : colors.danger }]}
          accessibilityLiveRegion="polite"
          testID={id('draw-note')}
        >
          {erasing ? t('letters.paper.eraserHint') : room ? t('letters.paper.twoFingers') : t('letters.paper.full')}
        </Text>
      </View>
    );
  } else if (tool === 'write') {
    panel = (
      <View style={[styles.writeRow, { flexDirection: dir.row }]}>
        <View style={styles.writeFaces}>
          <ReadyPapers paper={paper} onPaper={changePaper} arabic={arabic} testID={id('ready')} />
        </View>
        <LampSwitch on={lightsOut} onChange={setLightsOut} testID={id('lights')} />
      </View>
    );
  } else if (tool === 'text' && chosenOne && chosenNote) {
    const key = chosenOne.key;
    panel = (
      <View style={styles.panel}>
        <View style={[styles.line, { flexDirection: dir.row }]}>
          <TextInput
            ref={noteField}
            value={chosenNote.text}
            onChangeText={(text) => changeNote(key, (n) => ({ ...n, text }))}
            onFocus={() => host?.reveal(noteField.current as unknown as View)}
            onBlur={() => host?.reveal(null)}
            maxLength={NOTE_MAX}
            accessibilityLabel={t('letters.paper.note')}
            returnKeyType="done"
            onSubmitEditing={() => noteField.current?.blur()}
            testID={id('note-input')}
            style={[styles.noteField, writingDirection(chosenNote.text, rtl), { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
          />
          <ClayButton label={t('common.done')} onPress={putDown} variant="outline" testID={id('note-done')} />
        </View>
        <View style={[styles.line, { flexDirection: dir.row }]}>
          <View style={[styles.group, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('letters.paper.size')}>
            {NOTE_SIZES.map((size) => (
              <Choice key={size} label={t(`letters.paper.size.${size}`)} checked={chosenNote.size === size} onPress={() => changeNote(key, (n) => ({ ...n, size }))} testID={id(`note-size-${size}`)}>
                <Text allowFontScaling={false} style={[styles.sizeA, { fontSize: LETTER_A[size], color: colors.textPrimary }]}>
                  A
                </Text>
              </Choice>
            ))}
          </View>
          <View style={[styles.group, { flexDirection: dir.row }]}>
            <ToolAction label={t('letters.paper.tiltLeft')} onPress={() => changeNote(key, (n) => turnNote(n, -1))} testID={id('note-tilt-left')}>
              <View style={styles.tiltLeft}>
                <Icon name="text-t" size={19} color={colors.textPrimary} />
              </View>
            </ToolAction>
            <ToolAction label={t('letters.paper.tiltRight')} onPress={() => changeNote(key, (n) => turnNote(n, 1))} testID={id('note-tilt-right')}>
              <View style={styles.tiltRight}>
                <Icon name="text-t" size={19} color={colors.textPrimary} />
              </View>
            </ToolAction>
            <ToolAction label={t('letters.paper.deleteNote')} onPress={() => deleteNote(key)} testID={id('note-delete')}>
              <Icon name="trash" size={19} color={colors.textPrimary} />
            </ToolAction>
          </View>
        </View>
        {paints(chosenNote.color, (paint) => changeNote(key, (n) => ({ ...n, color: paint })))}
        {noteSaid ? (
          <Text style={[styles.quiet, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID={id('note-problem')}>
            {noteSaid}
          </Text>
        ) : null}
      </View>
    );
  } else if (tool === 'text') {
    const full = notesFull || kept.length >= NOTES_MAX;
    panel = (
      <View style={styles.panel}>
        <ClayButton label={t('letters.paper.addNote')} onPress={() => addNote()} variant="outline" icon="plus" disabled={kept.length >= NOTES_MAX} testID={id('add-note')} />
        <Text style={[styles.caption, dir.text, { color: full ? colors.textPrimary : colors.textSecondary }]} accessibilityLiveRegion="polite" testID={id('note-hint')}>
          {full ? t(words.notesFull, { max: NOTES_MAX }) : t('letters.paper.noteHint')}
        </Text>
      </View>
    );
  } else if (tool === 'stickers') {
    const full = stuck.length >= STICKERS_MAX;
    panel = (
      <View style={styles.panel}>
        <ClayButton label={t('letters.sticker.add')} onPress={() => setPicking(true)} variant="outline" icon="plus" disabled={full} testID={id('add-sticker')} />
        {full || stuck.length > 0 ? (
          <Text style={[styles.caption, dir.text, { color: full ? colors.textPrimary : colors.textSecondary }]} accessibilityLiveRegion="polite" testID={id('sticker-hint')}>
            {full ? t(words.stickersFull, { max: STICKERS_MAX }) : t('letters.paper.stickerHint')}
          </Text>
        ) : null}
      </View>
    );
  } else if (tool === 'paper') {
    panel = <PaperChoices paper={paper} onPaper={changePaper} arabic={arabic} id={id} />;
  }

  // ── the writing and its carriage

  // The face's half for the script of what the field holds, or of its placeholder while it is empty.
  const type = writingType(scale, paper, body || placeholder);
  const direction = writingDirection(body, rtl);
  const inset = paperInsets(paper);
  const lineFrame = { top: lay.top * scale, step, size: lay.text * scale, rtl: direction.writingDirection === 'rtl', start: direction.writingDirection === 'rtl' ? width - inset.right * scale : inset.left * scale };
  // What is printed at the head, or cut into its edge, reaches the sheet's corners, which then stay square.
  const printed = Boolean(PAPER_PRINT[paper.style]?.head);
  const curved = !printed && !paper.edge;
  const firstLineTop = printed ? lineFrame.top + step + spacing.sm : Math.max(2, lineFrame.top - FIRST_LINE_ABOVE);
  const empty = body.length === 0;
  const twin = body.endsWith('\n') || empty ? `${body} ` : body;
  const offerFirst = tool === 'write' && page === 0 && !short && empty && !typeOut.typing;
  // The carriage rides the page while it is written on, waits at the start of an empty one, and stays with its lamp
  // while the lights are out, so the room does not light up whenever the keyboard goes. The typewriter stands under what
  // it wrote, but for a caret further up, where it would hide the lines under it.
  const showCarriage = tool === 'write' && (focused || empty || typeOut.typing || lightsOut || (typewriter && caretAt === null)) && !offering;
  const lamp = showCarriage && lightsOut;
  const night = isDarkTone(paper.tone);
  const edge = lamp ? ROOM_DARK : sheet.edge;

  return (
    <View ref={canvas} collapsable={false} style={styles.block}>
      {onTools ? null : (
        <View ref={host?.row?.('tools')} collapsable={false}>
          {bar}
        </View>
      )}
      <View ref={host?.row?.('choices')} collapsable={false}>
        <LeavesWhole past={host?.past}>{panel}</LeavesWhole>
      </View>

      {/* The sheet and its curved top together, the curve beside the sheet rather than in it so it can cover the sheet's own edge at the corners. */}
      <Animated.View ref={host?.sheet} style={[styles.sheetHolder, typewriter && { marginHorizontal: -bleed, marginTop: host?.roll && !short ? RISE : 0 }, sliding]}>
        <View
          ref={sheetView}
          collapsable={false}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[styles.sheet, { height: length * scale, backgroundColor: sheet.sheet, borderColor: edge }]}
          testID={id('sheet')}
        >
          <PaperPicture paper={paper} length={length} width={width} bent={curved && !paper.feel && !typewriter} />
          {lamp ? <RoomGlow at={carriage.at} lamp={lampOf(font, lineFrame, width)} width={width} night={night} /> : null}
          <StrokeLines strokes={drawing.strokes} tone={paper.tone} length={length} width={width} rubbed={rubbed} fade={fade} />
          {drawingOn && pen.tool !== 'eraser' ? <LiveLines lines={hand.lines} first={hand.first} pen={line} tone={paper.tone} length={length} width={width} /> : null}

          {/* The writing, on the rules, in the paper's ink and the face chosen; set at the sheet's measure in every language. */}
          <ArabicScript.Provider value={false}>
            <View pointerEvents={tool === 'write' ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
              <TextInput
                ref={(el) => {
                  input.current = el;
                  if (inputRef) inputRef.current = el;
                }}
                value={body}
                onChangeText={write}
                selection={naming?.selection}
                onSelectionChange={(e) => {
                  naming?.onSelectionChange?.(e);
                  const { start, end } = e.nativeEvent.selection;
                  setCaretAt(end < bodyNow.current.length ? end : null);
                  setPicked(start !== end);
                }}
                // The typewriter's hammer stands where the next letter lands, in place of a caret.
                selectionColor={typewriter && caretAt === null && !picked ? 'transparent' : undefined}
                multiline
                scrollEnabled={false}
                allowFontScaling={false}
                maxLength={maxLength}
                placeholder={offering ? undefined : placeholder}
                placeholderTextColor={sheet.muted}
                accessibilityLabel={fieldLabel ?? sheetLabel}
                accessibilityHint={fieldLabel ? `${described} ${hint}` : hint}
                onFocus={() => {
                  typing.current = true;
                  setFocused(true);
                  if (tool !== 'write') choose('write');
                  keepCaretInSight();
                }}
                onBlur={() => {
                  typing.current = false;
                  setFocused(false);
                  host?.reveal(null);
                }}
                onContentSizeChange={keepCaretInSight}
                testID={id('input')}
                style={[styles.writing, type, writingFrame(paper, scale), direction, { paddingBottom: lay.foot * scale, minHeight: Math.min(length, PAPER_H) * scale, color: typewriter ? 'transparent' : sheet.ink }, typewriter && caretAt === null && NO_CARET]}
              />
              <View ref={caret} collapsable={false} pointerEvents="none" onLayout={keepCaretInSight} style={[styles.caret, { top: caretTop, height: caretFoot - caretTop }]} />
            </View>
            {tool === 'write' ? (
              <CaretMirror
                text={body}
                caret={caretAt === null ? body.length : Math.min(caretAt, body.length)}
                style={[type, direction]}
                step={step}
                inset={{ left: inset.left * scale, right: inset.right * scale }}
                rtl={direction.writingDirection === 'rtl'}
                onCaret={carriage.onCaret}
              />
            ) : null}
            {/*
              The writing's twin in the same type and width, measured to know how far down the writing reaches. A field's
              content size is not reliable across platforms, and the sheet length and new-note placement use this. It is
              hidden, but for a typewriter's, which shows its uneven ink over the field's own words, left clear.
            */}
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              allowFontScaling={false}
              onLayout={(e) => {
                setWordsTall(Math.max(0, e.nativeEvent.layout.height - lay.top * scale));
                keepCaretInSight();
              }}
              textBreakStrategy="simple"
              style={[styles.twin, !typewriter && styles.hidden, type, writingFrame(paper, scale), direction]}
              testID={id('twin')}
            >
              {typewriter ? <TypedInk text={twin} ink={sheet.ink} /> : twin}
            </Text>
          </ArabicScript.Provider>
          {offerFirst ? (
            <FirstLine
              open={offering}
              onOpen={setOffering}
              onPick={(line) => typeOut.type(line)}
              font={font}
              colors={sheet}
              size={FIRST_LINE_SIZE * scale}
              style={[styles.firstLine, { top: firstLineTop, left: inset.left * scale, right: inset.right * scale }]}
              testID={id('first-line')}
            />
          ) : null}

          {/* The paper without a pen in hand: a tap adds a note (Text) or picks up the pen to write; with Stickers, the board takes it. */}
          {tool === 'text' ? (
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              onPress={(e) => tapPaper(e.nativeEvent.locationX, e.nativeEvent.locationY)}
              style={StyleSheet.absoluteFill}
              testID={id('paper-tap')}
            />
          ) : tool !== 'write' && tool !== 'stickers' && !drawingOn ? (
            <Pressable accessible={false} importantForAccessibility="no" onPress={() => choose('write')} style={StyleSheet.absoluteFill} testID={id('paper-tap')} />
          ) : null}

          <View pointerEvents={tool === 'text' ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
            <GestureDetector gesture={noteHolding.fingers}>
              <Moving.View style={StyleSheet.absoluteFill} animatedProps={noteHolding.net}>
                {placed.map((p) => (
                  <NoteOnSheet
                    key={`${page}-${p.key}`}
                    id={p.key}
                    note={p.note}
                    scale={scale}
                    tone={paper.tone}
                    limits={noteLimits}
                    holding={noteHolding}
                    active={tool === 'text'}
                    selected={tool === 'text' && chosen === p.key}
                    onPick={() => pickNote(p.key)}
                    onMove={(x, y) => changeNote(p.key, (n) => moveNote(n, x, y, length))}
                    testID={id(`note-${p.key}`)}
                  />
                ))}
              </Moving.View>
            </GestureDetector>
          </View>

          <StickerBoard
            key={page}
            stuck={stuck}
            onStuck={setStuck}
            area={stickerArea}
            frame={{ scale, left: 0, top: 0 }}
            active={tool === 'stickers'}
            host={host}
            ring={sheet.muted}
            testID={id('sticker')}
          />

          {curved && typewriter && host?.gone ? <SheetBend width={width} sheet={lamp ? warmed(sheet.sheet, night) : sheet.sheet} gone={host.gone} /> : null}
          {/* Over everything on the sheet, so with the lights out the room's dark falls on the notes and stickers too. */}
          {showCarriage ? (
            <Carriage
              caret={carriage.caret}
              move={carriage.move}
              text={body}
              page={page}
              font={font}
              frame={lineFrame}
              width={width}
              colors={sheet}
              lamp={lightsOut}
              onLamp={setLightsOut}
              roll={host?.roll}
              at={carriage.at}
            />
          ) : null}

          {drawingOn ? (
            <GestureDetector gesture={hand.gesture}>
              <View accessible accessibilityRole="image" accessibilityLabel={sheetLabel} style={StyleSheet.absoluteFill} testID={id('canvas')} />
            </GestureDetector>
          ) : null}
        </View>
        {curved ? <SheetTop width={width} edge={edge} deep={typewriter} gone={typewriter ? host?.gone : undefined} /> : null}
      </Animated.View>
      <StickerSheet
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={addSticker}
        full={stuck.length >= STICKERS_MAX}
        fullSaid={t(words.stickersFull, { max: STICKERS_MAX })}
        testID={id('stickers')}
      />
    </View>
  );
}

/** How far a pen's carriage hangs under the top of the line being written, in lines. */
const CARRIAGE_FOOT = 1.6;
/** Air between it and the keyboard, in points. */
const UNDER_CARRIAGE = 8;
/** A field without its caret; the phones take the colour from `selectionColor`. */
const NO_CARET = Platform.OS === 'web' ? ({ caretColor: 'transparent' } as TextStyle) : null;
/** How far above the first line "Need a first line?" sits, in points: its own height and a little air. */
const FIRST_LINE_ABOVE = 34;
/** How far the sheet of a page turned to slides in from, in points. */
const SLIDE = 56;
/** How far under the tools a typewriter's sheet starts, in points: the room its paper rises into as it is fed. */
const RISE = 24;
/** The size its lines are offered at, in page units. */
const FIRST_LINE_SIZE = 44;

/** The size of the "A" each note size shows as, in points. */
const LETTER_A: Readonly<Record<PaperNote['size'], number>> = { s: 13, m: 17, l: 23 };

/**
 * A note on the sheet being written. With the Text tool, a touch selects it and a drag moves it while the page holds
 * still; screen readers select and move it with actions instead, a step at a time.
 */
function NoteOnSheet({
  id,
  note,
  scale,
  tone,
  limits,
  holding,
  active,
  selected,
  onPick,
  onMove,
  testID,
}: {
  id: number;
  note: PaperNote;
  scale: number;
  tone: PaperTone;
  limits: Limits;
  holding: Holding;
  active: boolean;
  selected: boolean;
  onPick: () => void;
  onMove: (x: number, y: number) => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const reach = useMemo(() => noteReach(note.size, scale), [note.size, scale]);
  const { thing, touch } = useHeld(holding, { key: id, pose: { x: note.x, y: note.y, size: 1, turn: 0 }, limits, reach });
  const moves = [
    { name: 'up', label: t('letters.paper.move.up'), dx: 0, dy: -NUDGE.y },
    { name: 'down', label: t('letters.paper.move.down'), dx: 0, dy: NUDGE.y },
    { name: 'left', label: t('letters.paper.move.left'), dx: -NUDGE.x, dy: 0 },
    { name: 'right', label: t('letters.paper.move.right'), dx: NUDGE.x, dy: 0 },
  ];
  return (
    <NoteMark
      note={note}
      tone={tone}
      scale={scale}
      selected={selected}
      held={{ thing, touch, reach }}
      label={note.text ? t('letters.paper.noteSaid', { text: note.text }) : t('letters.paper.note')}
      actions={active ? [{ name: 'activate', label: t('letters.paper.note') }, ...moves.map(({ name, label }) => ({ name, label }))] : undefined}
      onAction={(name) => {
        if (name === 'activate') {
          onPick();
          return;
        }
        const move = moves.find((m) => m.name === name);
        if (move) onMove(note.x + move.dx, note.y + move.dy);
      }}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  panel: { gap: spacing.xs + 2 },
  writeRow: { alignItems: 'center', gap: 8 },
  writeFaces: { flex: 1 },
  line: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  group: { alignItems: 'center', gap: 2 },
  fill: { flex: 1 },
  reason: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.xs },
  quiet: { fontSize: typography.sizes.text, lineHeight: 21 },
  caption: { fontSize: typography.sizes.text, lineHeight: 23 },
  ask: { gap: spacing.sm },
  askActions: { flexWrap: 'wrap', gap: spacing.sm },
  askAction: { flexGrow: 1 },
  sizeA: { fontWeight: typography.weights.semibold },
  tiltLeft: { transform: [{ rotate: '-15deg' }] },
  tiltRight: { transform: [{ rotate: '15deg' }] },
  noteField: { flex: 1, minWidth: 0, minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.ms, fontSize: typography.sizes.text },
  // Barely rounded corners, and a hairline where the paper meets the screen.
  sheetHolder: { alignSelf: 'stretch' },
  sheet: { alignSelf: 'stretch', overflow: 'hidden', borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth },
  writing: { minHeight: MIN_TOUCH_TARGET, textAlignVertical: 'top', includeFontPadding: false },
  caret: { position: 'absolute', left: 0, right: 0 },
  twin: { position: 'absolute', left: 0, right: 0, top: 0 },
  hidden: { opacity: 0 },
  firstLine: { position: 'absolute' },
});
