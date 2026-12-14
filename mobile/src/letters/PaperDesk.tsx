import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, Dimensions, Keyboard, PanResponder, Pressable, StyleSheet, View, type GestureResponderEvent, type NativeTouchEvent } from 'react-native';
import { ArabicScript, Text, TextInput } from '../theme/Text';
import {
  DRAW_TOOLS,
  INKS,
  NOTES_MAX,
  NOTE_MAX,
  NOTE_SIZES,
  PAINTS,
  PAPER_H,
  PAPER_RULE,
  PAPER_STYLES,
  PAPER_TEXT,
  PAPER_TONES,
  PAPER_W,
  STICKERS_MAX,
  letterProblem,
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
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useCourseDialect } from '../learn/courseDialect';
import { haptic } from '../feedback/haptics';
import {
  DRAWING_DEEPEST,
  EMPTY_DRAWING,
  PEN_SIZES,
  PenLine,
  RUB_REACH,
  Rub,
  WRITING_FOOT,
  WRITING_TOP,
  addStroke,
  canDrawMore,
  clearDrawing,
  eraseStrokes,
  moveNote,
  pagesFor,
  placeForNote,
  pointsLeft,
  redo,
  turnNote,
  undo,
  widthFor,
  writingInsets,
  type Drawing,
  type PenSize,
} from './paperKit';
import {
  NoteMark,
  PAINT_NAME,
  PaperPicture,
  RUBBED,
  STYLE_NAME,
  StrokeLines,
  TONE_NAME,
  describePaper,
  inkName,
  useSheetColors,
  useSheetWidth,
  writingDirection,
  writingFrame,
  writingType,
} from './PaperSheet';
import { Choice, EraserSample, Glyph, InkSample, MiniSheet, PaintDot, SizeDot, SwatchRow, ToolAction, ToolBar, ToolSample, type PaperTool } from './PaperTools';
import { CaretMirror } from '../writing/CaretMirror';
import { Carriage, useCarriage } from '../writing/Carriage';
import { FirstLine, useTypeOut } from '../writing/FirstLine';
import { FontChips } from '../writing/FontChips';
import { LampSwitch } from '../writing/LampSwitch';
import { useLightsOut } from '../writing/lightsOut';
import { SheetTop } from '../writing/SheetTop';
import { fontOf, hasArabic, useWritingFaces, withFont } from '../writing/faces';
import { useTypewriterFeel } from '../writing/typewriterFeel';
import type { PaperHost } from './usePaperScroll';
import { StickerBoard, StickerTray } from './StickerBoard';
import { keptStickers, middleInSight, nextStickerKey, placeSticker, type Stuck } from './stickerKit';

/**
 * The desk a sheet of paper is written on, for a letter (LetterComposer.tsx) and a post (composer/ComposeScreen.tsx)
 * alike. Five tools sit above the sheet, where a drawing hand does not cover them: Write (type on the rules in one of
 * four faces, a typewriter's carriage riding the line being written), Draw (pen, brush, marker, pencil or crayon and an
 * eraser, with undo, redo and an undoable clear), Text (notes placed by a tap, dragged, and restyled), Stickers (slapped
 * on from a tray, then dragged, sized and turned; StickerBoard.tsx), and Paper (lines, colour and ink). An empty page
 * offers a first line in the writer's Kurdish (writing/FirstLine.tsx).
 *
 * What is written is the host's to keep (words, paper, drawing, notes and stickers come in and go out as props), so each host
 * saves and sends it its own way; the desk keeps only what the hands are doing. Drawing holds the page still; two
 * fingers scroll it instead, and a hand resting on the glass is ignored. Where drawing is not allowed, Draw is locked
 * and says why. The page keeps what is being typed above the keyboard (`host`).
 */

/** A note with a stable key, so the same note stays under a finger while others come and go. */
export interface Placed {
  key: number;
  note: PaperNote;
}

const hasWords = (p: Placed): boolean => p.note.text.trim().length > 0;

/** Notes as the desk holds them, keyed by their place. */
export const placedFrom = (notes: readonly PaperNote[]): Placed[] => notes.map((note, key) => ({ key, note }));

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
/** How far a finger may move and still count as resting, in points. */
const STILL = 2;

type Touch = Pick<NativeTouchEvent, 'identifier' | 'pageX' | 'pageY'>;
/** A touch's id as a string, whichever type the platform reports. */
const nameOf = (touch: Pick<Touch, 'identifier'>): string => String(touch.identifier ?? 0);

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

/**
 * The finger on the paper: its line or its pass of the eraser, the sheet's screen offset, and the touches seen, to tell
 * a resting hand from two fingers.
 */
interface Hand {
  line: PenLine | null;
  rub: Rub | null;
  id: string;
  ox: number;
  oy: number;
  /** Two fingers are moving the page, so this touch draws nothing. */
  page: boolean;
  /** The fingers' midpoint the last time the page moved. */
  y: number;
  seen: Map<string, { x: number; y: number }>;
}

/** The next frame, falling back to a timer where there is none (tests). */
const nextFrame = (run: () => void): unknown => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 16));
const dropFrame = (frame: unknown): void => {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame as number);
  else clearTimeout(frame as ReturnType<typeof setTimeout>);
};

const between = (touches: readonly Touch[]): number => touches.reduce((s, t) => s + t.pageY, 0) / Math.max(1, touches.length);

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
  testID?: string;
}

export function PaperDesk({
  label,
  hint,
  fieldLabel,
  placeholder,
  body,
  onBody,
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
  const [notesFull, setNotesFull] = useState(false);
  // How far down the sheet the writing reaches, plus the room under it, in points (measured by the writing's twin).
  const [written, setWritten] = useState(0);
  const [width, setWidth] = useSheetWidth();
  const sheet = useSheetColors(paper);
  const font = fontOf(paper);
  // Where the caret is in the words, null at their end, where it almost always is.
  const [caretAt, setCaretAt] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  // The first lines on offer for an empty page are showing.
  const [offering, setOffering] = useState(false);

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
  const carriage = useCarriage(body);
  const [lightsOut, setLightsOut] = useLightsOut();
  const caretLine = carriage.caret?.line ?? null;

  const scale = width / PAPER_W;
  const step = PAPER_RULE * scale;
  const notes = useMemo(() => placed.map((p) => p.note), [placed]);
  const decor = useMemo(() => decorOf(paper, drawing, placed, stuck), [paper, drawing, placed, stuck]);
  const kept = decor.notes;
  const writing = scale > 0 ? written / scale - WRITING_FOOT : 0;
  const length = pagesFor(writing, drawing.strokes, notes, decor.stickers) * PAPER_H;
  const room = useMemo(() => canDrawMore(decor), [decor]);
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
  useTypewriterFeel(body, font, { keys: focused, typingOut: typeOut.typing });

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
    // Brings the tools and the sheet into sight together, to draw, stick on or choose a paper.
    if (next === 'draw' || next === 'stickers' || next === 'paper') host?.reveal(canvas.current, { once: true });
  };

  const chooseNow = useRef(choose);
  chooseNow.current = choose;
  useEffect(() => {
    if (asked) chooseNow.current(asked.tool);
  }, [asked]);

  // ── drawing

  const hand = useRef<Hand | null>(null);
  const [, setFrame] = useState(0);
  const frame = useRef<unknown>(null);
  // A moving finger is drawn once a frame, however often the phone reports it.
  const redraw = (): void => {
    if (frame.current !== null) return;
    frame.current = nextFrame(() => {
      frame.current = null;
      setFrame((f) => f + 1);
    });
  };
  useEffect(
    () => () => {
      if (frame.current !== null) dropFrame(frame.current);
    },
    [],
  );

  // Lines under the eraser, shown faint while it is on them and faded out as it lifts.
  const [rubbed, setRubbed] = useState<ReadonlySet<number>>(NONE_RUBBED);
  const fade = useRef(new Animated.Value(RUBBED)).current;
  // A pass of the eraser fading out: the lines it took, from the drawing as it was when the pass began.
  const going = useRef<{ touched: ReadonlySet<number>; strokes: readonly PaperStroke[] } | null>(null);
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
    setDrawing((d) => (sameLines(d.strokes, g.strokes) ? eraseStrokes(d, g.touched) : d));
    return g.strokes.filter((_, i) => !g.touched.has(i));
  };

  // The responder is created once; this keeps what it reads current.
  const now = useRef({ drawingOn, pen, scale, length, decor, host, finishRub });
  now.current = { drawingOn, pen, scale, length, decor, host, finishRub };
  const lift = useRef<() => void>(() => undefined);
  lift.current = () => {
    const h = hand.current;
    hand.current = null;
    if (h?.line && !h.page) {
      const stroke = h.line.done();
      setDrawing((d) => addStroke(d, stroke));
    }
    if (h?.rub && !h.page && h.rub.touched.size > 0) {
      going.current = { touched: new Set(h.rub.touched), strokes: h.rub.strokes };
      if (reduce) finishRub();
      else
        timing(fade, 0, duration.base).start(({ finished }) => {
          if (finished) finishRub();
        });
    } else if (h?.rub) {
      setRubbed(NONE_RUBBED);
    }
    redraw();
  };

  /** A pass of the eraser over `strokes` from where a finger is, in page units. */
  const rubFrom = (strokes: readonly PaperStroke[], x: number, y: number): Rub => {
    const rub = new Rub(strokes, RUB_REACH[now.current.pen.size], x, y);
    setRubbed(rub.touched.size > 0 ? new Set(rub.touched) : NONE_RUBBED);
    return rub;
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => now.current.drawingOn,
      onMoveShouldSetPanResponder: () => now.current.drawingOn,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const n = now.current;
        const ev = e.nativeEvent;
        const s = n.scale || 1;
        // A pass still fading out is done with before the next begins.
        const strokes = n.finishRub();
        const tool = n.pen.tool;
        const left = pointsLeft(n.decor);
        const line =
          tool !== 'eraser' && left >= 2 ? new PenLine(tool, n.pen.paint, widthFor(tool, n.pen.size), ev.locationX / s, ev.locationY / s, n.length, left) : null;
        const rub = tool === 'eraser' ? rubFrom(strokes, ev.locationX / s, ev.locationY / s) : null;
        const seen = new Map<string, { x: number; y: number }>();
        for (const touch of (ev.touches ?? []) as Touch[]) seen.set(nameOf(touch), { x: touch.pageX, y: touch.pageY });
        // The sheet's screen offset, from where the finger landed; every later point is measured from it.
        hand.current = { line, rub, id: nameOf(ev), ox: ev.pageX - ev.locationX, oy: ev.pageY - ev.locationY, page: false, y: 0, seen };
        redraw();
      },
      onPanResponderMove: (e: GestureResponderEvent) => {
        const h = hand.current;
        if (!h) return;
        const n = now.current;
        const s = n.scale || 1;
        const reported = (e.nativeEvent.touches ?? []) as Touch[];
        const touches = reported.length > 0 ? reported : [e.nativeEvent as Touch];
        const remember = (): void => {
          for (const touch of touches) h.seen.set(nameOf(touch), { x: touch.pageX, y: touch.pageY });
        };
        if (h.page) {
          if (touches.length >= 2) {
            const y = between(touches);
            n.host?.by(h.y - y);
            h.y = y;
          }
          return;
        }
        if (touches.length >= 2 && !h.line?.moved && !h.rub?.moved) {
          // Two touches before anything is drawn: two fingers scrolling, or a resting hand and the drawing finger.
          const moved = (touch: Touch): boolean => {
            const was = h.seen.get(nameOf(touch));
            return was !== undefined && Math.hypot(touch.pageX - was.x, touch.pageY - was.y) > STILL;
          };
          const own = touches.find((touch) => nameOf(touch) === h.id);
          const other = touches.find((touch) => nameOf(touch) !== h.id && moved(touch));
          if (other && own && moved(own)) {
            h.page = true;
            h.line = null;
            if (h.rub) {
              h.rub = null;
              setRubbed(NONE_RUBBED);
            }
            h.y = between(touches);
            remember();
            redraw();
            return;
          }
          if (other && h.line) {
            // The first touch was a resting hand, so the pen is the finger that moves.
            h.id = nameOf(other);
            h.line = new PenLine(h.line.tool, h.line.color, h.line.width, (other.pageX - h.ox) / s, (other.pageY - h.oy) / s, n.length, pointsLeft(n.decor));
            remember();
            redraw();
            return;
          }
          if (other && h.rub) {
            // As with the pen: the eraser is the finger that moves, and what the resting hand lay on is left alone.
            h.id = nameOf(other);
            h.rub = rubFrom(h.rub.strokes, (other.pageX - h.ox) / s, (other.pageY - h.oy) / s);
            remember();
            return;
          }
          // Only the pen's finger moved, beside a resting hand, so it draws on.
        }
        // Once a line is under way, other touches are a resting hand and are ignored.
        const own = touches.find((touch) => nameOf(touch) === h.id);
        if (own && h.line?.to((own.pageX - h.ox) / s, (own.pageY - h.oy) / s)) redraw();
        if (own && h.rub?.to((own.pageX - h.ox) / s, (own.pageY - h.oy) / s)) setRubbed(new Set(h.rub.touched));
        remember();
      },
      onPanResponderRelease: () => lift.current(),
      onPanResponderTerminate: () => lift.current(),
    }),
  ).current;

  const inHand = hand.current?.line && !hand.current.page ? hand.current.line : null;
  const liveLine = inHand ? { tool: inHand.tool, color: inHand.color, width: inHand.width, points: inHand.points } : null;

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
  const stickerArea = { width: PAPER_W, height: Math.min(length, DRAWING_DEEPEST) };
  /** Slaps a sticker on the middle of the part of the sheet in sight. */
  const addSticker = (kind: StickerKind): void => {
    if (stuck.length >= STICKERS_MAX) return;
    const area = stickerArea;
    const place = (top: number, height: number): void => {
      const centre = middleInSight(top, height || length * scale, Dimensions.get('window').height, scale, area);
      setStuck((list) => (list.length >= STICKERS_MAX ? list : [...list, { key: nextStickerKey(list), sticker: placeSticker(kind, centre, area, list.length) }]));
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
  const keepCaretInSight = (): void => {
    if (typing.current) host?.reveal(caret.current);
  };
  // A new line feeds the paper up a line at once, as a platen turns, so the line being written stays in sight.
  useEffect(() => {
    if (typing.current) host?.reveal(caret.current);
  }, [caretLine, host]);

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

  let panel: React.JSX.Element | null = null;
  if (tool === 'draw' && !canDraw) {
    panel = (
      <View style={[styles.reason, { flexDirection: dir.row }]} accessibilityLiveRegion="polite" testID={id('draw-locked')}>
        <Icon name="lock" size={15} color={colors.textSecondary} />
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
    // Each face shown in the script the writing is in, or will be: the course's, until the first word says.
    const arabic = body.trim() ? hasArabic(body) : dialect === 'ckb';
    panel = (
      <View style={[styles.writeRow, { flexDirection: dir.row }]}>
        <View style={styles.writeFaces}>
          <FontChips value={font} onChange={(next) => changePaper(withFont(paper, next))} arabic={arabic} colors={sheet} testID={id('fonts')} />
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
    panel = <StickerTray onPick={addSticker} full={stuck.length >= STICKERS_MAX} fullSaid={t(words.stickersFull, { max: STICKERS_MAX })} testID={id('stickers')} />;
  } else if (tool === 'paper') {
    panel = (
      <View style={styles.panel}>
        <SwatchRow label={t('letters.paper.lines')} shown testID={id('styles')}>
          {PAPER_STYLES.map((style) => (
            <Choice key={style} label={t(STYLE_NAME[style])} checked={paper.style === style} onPress={() => changePaper({ ...paper, style })} testID={id(`style-${style}`)}>
              <MiniSheet paper={{ ...paper, style }} />
            </Choice>
          ))}
        </SwatchRow>
        <SwatchRow label={t('letters.paper.sheet')} shown testID={id('tones')}>
          {PAPER_TONES.map((tone) => (
            <Choice key={tone} label={t(TONE_NAME[tone])} checked={paper.tone === tone} onPress={() => changePaper({ ...paper, tone })} testID={id(`tone-${tone}`)}>
              <MiniSheet paper={{ ...paper, tone }} />
            </Choice>
          ))}
        </SwatchRow>
        <SwatchRow label={t('letters.paper.ink')} shown testID={id('inks')}>
          {INKS.map((ink) => (
            <Choice key={ink} label={t(inkName(ink))} checked={paper.ink === ink} onPress={() => changePaper({ ...paper, ink })} testID={id(`ink-${ink}`)}>
              <InkSample ink={ink} tone={paper.tone} />
            </Choice>
          ))}
        </SwatchRow>
      </View>
    );
  }

  // ── the writing and its carriage

  // The face's half for the script of what the field holds, or of its placeholder while it is empty.
  const type = writingType(scale, font, body || placeholder);
  const direction = writingDirection(body, rtl);
  const inset = writingInsets(paper.style);
  const lineFrame = { top: WRITING_TOP * scale, step, start: direction.writingDirection === 'rtl' ? width - inset.right * scale : inset.left * scale };
  const empty = body.length === 0;
  const offerFirst = tool === 'write' && empty && !typeOut.typing;
  // The carriage rides the page while it is written on, waits at the start of an empty one, and stays with its lamp
  // while the lights are out, so the room does not light up whenever the keyboard goes.
  const showCarriage = tool === 'write' && (focused || empty || typeOut.typing || lightsOut) && !offering;
  // The caret's line, the one above it and the carriage under it are kept above the keyboard; until the caret is
  // measured, the last written line and the two under it.
  const caretTop = caretLine !== null ? lineFrame.top + Math.max(0, caretLine - 1) * step : Math.max(0, written - (WRITING_FOOT + PAPER_RULE * 2) * scale);
  const caretHeight = caretLine !== null ? step * 3.4 : PAPER_RULE * 3 * scale;

  return (
    <View ref={canvas} collapsable={false} style={styles.block}>
      <ToolBar tool={tool} onTool={choose} canDraw={canDraw} label={t(words.tools)} drawLocked={drawLocked} />
      {panel}

      {/* The sheet and its curved top together, the curve beside the sheet rather than in it so it can cover the sheet's own edge at the corners. */}
      <View style={styles.sheetHolder}>
        <View
          ref={sheetView}
          collapsable={false}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[styles.sheet, { height: length * scale, backgroundColor: sheet.sheet, borderColor: sheet.edge }]}
          testID={id('sheet')}
        >
          <PaperPicture paper={paper} length={length} width={width} />
          <StrokeLines strokes={drawing.strokes} live={liveLine} tone={paper.tone} length={length} width={width} rubbed={rubbed} fade={fade} />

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
                onSelectionChange={(e) => {
                  const end = e.nativeEvent.selection.end;
                  setCaretAt(end < bodyNow.current.length ? end : null);
                }}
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
                style={[styles.writing, type, writingFrame(paper.style, scale), direction, { paddingBottom: WRITING_FOOT * scale, minHeight: PAPER_H * scale, color: sheet.ink }]}
              />
              <View ref={caret} collapsable={false} pointerEvents="none" onLayout={keepCaretInSight} style={[styles.caret, { top: caretTop, height: caretHeight }]} />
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
              The writing's hidden twin in the same type and width, measured to know how far down the writing reaches. A
              field's content size is not reliable across platforms, and the sheet length and new-note placement use this.
            */}
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              allowFontScaling={false}
              onLayout={(e) => {
                setWritten(e.nativeEvent.layout.height + WRITING_FOOT * scale);
                keepCaretInSight();
              }}
              style={[styles.twin, type, writingFrame(paper.style, scale), direction]}
            >
              {body.endsWith('\n') || body.length === 0 ? `${body} ` : body}
            </Text>
          </ArabicScript.Provider>
          {offerFirst ? (
            <FirstLine
              open={offering}
              onOpen={setOffering}
              onPick={(line) => typeOut.type(line)}
              font={font}
              colors={sheet}
              size={PAPER_TEXT * scale}
              style={[styles.firstLine, { top: Math.max(2, lineFrame.top - FIRST_LINE_ABOVE), left: inset.left * scale, right: inset.right * scale }]}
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

          {placed.map((p) => (
            <NoteOnSheet
              key={p.key}
              note={p.note}
              scale={scale}
              tone={paper.tone}
              active={tool === 'text'}
              selected={tool === 'text' && chosen === p.key}
              host={host}
              onPick={() => pickNote(p.key)}
              onMove={(x, y) => changeNote(p.key, (n) => moveNote(n, x, y, length))}
              testID={id(`note-${p.key}`)}
            />
          ))}

          <StickerBoard
            stuck={stuck}
            onStuck={setStuck}
            area={stickerArea}
            frame={{ scale, left: 0, top: 0 }}
            active={tool === 'stickers'}
            host={host}
            ring={sheet.muted}
            testID={id('sticker')}
          />

          {/* Over everything on the sheet, so with the lights out the room's dark falls on the notes and stickers too. */}
          {showCarriage ? (
            <Carriage caret={carriage.caret} move={carriage.move} font={font} frame={lineFrame} width={width} colors={sheet} lamp={lightsOut} />
          ) : null}

          {drawingOn ? (
            <View {...responder.panHandlers} accessible accessibilityRole="image" accessibilityLabel={sheetLabel} style={StyleSheet.absoluteFill} testID={id('canvas')} />
          ) : null}
        </View>
        <SheetTop width={width} edge={sheet.edge} />
      </View>
    </View>
  );
}

/** How far above the first line "Need a first line?" sits, in points: its own height and a little air. */
const FIRST_LINE_ABOVE = 34;

/** The size of the "A" each note size shows as, in points. */
const LETTER_A: Readonly<Record<PaperNote['size'], number>> = { s: 13, m: 17, l: 23 };

/**
 * A note on the sheet being written. With the Text tool, a touch selects it and a drag moves it while the page holds
 * still; screen readers select and move it with actions instead, a step at a time.
 */
function NoteOnSheet({
  note,
  scale,
  tone,
  active,
  selected,
  host,
  onPick,
  onMove,
  testID,
}: {
  note: PaperNote;
  scale: number;
  tone: PaperTone;
  active: boolean;
  selected: boolean;
  host?: PaperHost;
  onPick: () => void;
  onMove: (x: number, y: number) => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const now = useRef({ note, scale, active, host, onPick, onMove });
  now.current = { note, scale, active, host, onPick, onMove };
  const from = useRef({ x: 0, y: 0 });
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => now.current.active,
      onMoveShouldSetPanResponder: () => now.current.active,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        from.current = { x: now.current.note.x, y: now.current.note.y };
        now.current.host?.lock(true);
        now.current.onPick();
      },
      onPanResponderMove: (_e, g) => {
        const s = now.current.scale || 1;
        now.current.onMove(from.current.x + g.dx / s, from.current.y + g.dy / s);
      },
      onPanResponderRelease: () => now.current.host?.lock(false),
      onPanResponderTerminate: () => now.current.host?.lock(false),
    }),
  ).current;
  const moves = [
    { name: 'up', label: t('letters.paper.move.up'), dx: 0, dy: -NUDGE.y },
    { name: 'down', label: t('letters.paper.move.down'), dx: 0, dy: NUDGE.y },
    { name: 'left', label: t('letters.paper.move.left'), dx: -NUDGE.x, dy: 0 },
    { name: 'right', label: t('letters.paper.move.right'), dx: NUDGE.x, dy: 0 },
  ];
  return (
    <View pointerEvents={active ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
      <NoteMark
        note={note}
        tone={tone}
        scale={scale}
        selected={selected}
        handlers={active ? responder.panHandlers : undefined}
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
    </View>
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
  twin: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  firstLine: { position: 'absolute' },
});
