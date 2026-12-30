/**
 * The paper a letter is written on (letters.ts), what is drawn on it, the notes stuck to it, and the phone's letter widget.
 * Everything is in page units (`PAPER_W` wide) so every app and the server's widget picture lay a letter out alike;
 * art/letter-paper.ts draws the page but never its text, which each app sets so Kurdish shapes properly, and
 * `paperColors` is the one source of the colours.
 *
 * `checkLetterDecor` is the one check, run by the apps before sending and the server before storing. Drawings travel only
 * between pen pals: a first letter to a stranger may choose its paper and carry notes but nothing drawn. Notes follow the
 * letter's rules (`letterProblem`) and are word-filtered like the body. The widget shows the newest or pinned letter from
 * a pen pal and reads with its own token (`Authorization: Widget <token>`) that can see nothing else of the account.
 */
import { drawPass, inkPasses, isPress, pathText, type InkPass, type InkStroke } from './ink.js';
import { letterProblem } from './letters.js';
import { normalizeKurdish } from './kurdish-text.js';
import { isRecord, stripControlChars } from './sanitize.js';
import { mix } from './art/svg.js';
import { DEFAULT_WRITING_FONT, isWritingFont, type WritingFont } from './writing-fonts.js';
import type { PostSides } from './post-composer.js';
import { isAnySticker, isOwnSticker, type AnySticker } from './own-stickers.js';
import { stickerSays } from './stickers.js';

// ───────────────────────────────────────────────────────────── the page

/** The page's width in its own units, whatever size it is shown at. */
export const PAPER_W = 1000;
/** One page's height: 1 : √2, as real writing paper. */
export const PAPER_H = 1414;
/** How many pages a letter's drawing may cover; a long letter continues onto a second sheet. */
export const PAPER_PAGES = 2;
/** The distance between ruled lines, which is the body's line height. */
export const PAPER_RULE = 56;
/** Where the first line of writing sits (its baseline). */
export const PAPER_TOP = 150;
/** The writing's inset from the left and right edges. */
export const PAPER_SIDE = 90;
/** Where the 'margin' style draws its red line; the writing starts a little after it. */
export const PAPER_MARGIN_X = 140;
/** The body's type size in page units where a paper names none. */
export const PAPER_TEXT = 34;
/** The sizes a post's words are written in: a few words fill the sheet, a long text is set as small as is easily read. */
export const PAPER_TEXTS = [104, 86, 72, 60, 50, 44] as const;
/** A typewriter writes in one size, a little smaller for Arabic script, whose letters stand taller in their line. */
export const TYPED_TEXT = { latin: 56, arabic: 54 } as const;
const TYPED_LEADING: Readonly<Record<number, number>> = { [TYPED_TEXT.latin]: 1, [TYPED_TEXT.arabic]: 1.6 };
/** The wide margins it leaves, in page units. */
const TYPED_SIDE = 185;
/** Whether words of this size were typed, with a typewriter's margins and close lines. */
export const isTypedText = (text: number | undefined): boolean => text !== undefined && text in TYPED_LEADING;


/** The first five are ruled, or not; the rest carry a print at the head or the foot (art/paper-page.ts). */
export const PAPER_STYLES = ['plain', 'lined', 'margin', 'grid', 'dotted', 'kilim', 'mountains', 'pomegranate', 'tulips'] as const;
export type PaperStyle = (typeof PAPER_STYLES)[number];

export const PAPER_TONES = ['cream', 'white', 'rose', 'sky', 'sage', 'lavender', 'kraft', 'clay', 'pomegranate', 'forest', 'sea', 'night', 'azure'] as const;
export type PaperTone = (typeof PAPER_TONES)[number];
/** The deep sheets, written on in light ink. */
const DARK_TONES: readonly PaperTone[] = ['clay', 'pomegranate', 'forest', 'sea', 'night'];
export const isDarkTone = (tone: PaperTone): boolean => DARK_TONES.includes(tone);

/** What the paper is made of, beside smooth: a painted layer over the sheet (`PAPER_FEEL`), which an app may leave out. */
export const PAPER_FEELS = ['rough', 'fibre', 'linen', 'petals', 'flecks', 'clouds', 'aged', 'chalk'] as const;
export type PaperFeel = (typeof PAPER_FEELS)[number];

/** How the sheet ends at its head and foot, beside straight (art/paper-page.ts draws them). */
export const PAPER_EDGES = ['torn', 'holes', 'stamp', 'taped'] as const;
export type PaperEdge = (typeof PAPER_EDGES)[number];

/** The writing colours. */
export const INKS = ['navy', 'charcoal', 'sepia', 'forest', 'crimson', 'plum', 'teal', 'gold'] as const;
export type Ink = (typeof INKS)[number];

/** The drawing colours: the inks, so a line can match the writing, and paints. */
export const PAINTS = [
  ...INKS, 'sun', 'leaf', 'rosehip', 'sea', 'sand', 'white', 'poppy', 'orange', 'pink', 'violet', 'sky', 'spring', 'grey', 'apricot', 'honey', 'brown',
] as const;
export type Paint = (typeof PAINTS)[number];

/**
 * pen: a fine, even line; pencil: graphite that catches on the paper; crayon: broad wax that lets the paper through; marker:
 * a slanted felt tip, clear enough to darken where it crosses itself; brush: paint that covers, swelling with the hand;
 * watercolour: a broad, clear wash. ink.ts says how each is laid down.
 */
export const DRAW_TOOLS = ['pen', 'brush', 'marker', 'pencil', 'crayon', 'watercolour'] as const;
export type DrawTool = (typeof DRAW_TOOLS)[number];
/**
 * Everything a drawing is made of: the tools' lines; `fill`, the shapes poured from the bucket (bucket.ts), whose points go
 * round them; and `eraser`, which takes away what was drawn before it, there where it went and no further.
 */
export const STROKE_TOOLS = [...DRAW_TOOLS, 'fill', 'eraser'] as const;
export type StrokeTool = (typeof STROKE_TOOLS)[number];

export interface LetterPaper {
  style: PaperStyle;
  tone: PaperTone;
  ink: Ink;
  /** The face the words are set in (writing-fonts.ts); left out for the app's own face, so older apps read it unchanged. */
  font?: WritingFont;
  /** The size the words are written in, one of `PAPER_TEXTS` or `TYPED_TEXT`; left out for a letter's (`PAPER_TEXT`). */
  text?: number;
  /** Left out for smooth paper with straight edges. */
  feel?: PaperFeel;
  edge?: PaperEdge;
}

/** The paper a letter is on until its writer chooses another. */
export const DEFAULT_PAPER: LetterPaper = { style: 'lined', tone: 'cream', ink: 'navy' };

/** How much of the sheet's head and foot each print takes from the words, in page units; they may stand over the mountains' faint peaks. */
export const PAPER_PRINT: Readonly<Partial<Record<PaperStyle, { head: number; foot: number }>>> = {
  kilim: { head: 128, foot: 0 },
  mountains: { head: 0, foot: 120 },
  pomegranate: { head: 186, foot: 0 },
  tulips: { head: 0, foot: 170 },
};

/** How far in from the head and the foot each edge ends the sheet, in page units. */
export const PAPER_EDGE: Readonly<Record<PaperEdge, { head: number; foot: number }>> = {
  torn: { head: 50, foot: 50 },
  holes: { head: 74, foot: 30 },
  stamp: { head: 46, foot: 46 },
  taped: { head: 56, foot: 34 },
};

/** How far each edge reaches into the sheet itself, in page units: the tears, the holes, the tape's lower half. Words stand clear of it. */
export const EDGE_DEEP: Readonly<Record<PaperEdge, { head: number; foot: number }>> = {
  torn: { head: 24, foot: 24 },
  holes: { head: 50, foot: 0 },
  stamp: { head: 20, foot: 20 },
  taped: { head: 48, foot: 0 },
};

/**
 * How far under a sheet's head its print begins, in page units: a pad's holes are punched above a woven band, not through
 * it.
 */
export const printBelow = ({ style, edge }: Pick<LetterPaper, 'style' | 'edge'>): number => (edge === 'holes' && PAPER_PRINT[style]?.head ? EDGE_DEEP.holes.head : 0);

/** The painted layers a feel is made of: the light and shade in the paper, tinted to its tone, and what lies on it in its own colours. */
export const PAPER_FEEL: Readonly<Record<PaperFeel, { shade?: 'rough' | 'fibre' | 'linen' | 'handmade'; laid?: 'petals' | 'flecks' | 'clouds' | 'aged' | 'chalk' }>> = {
  rough: { shade: 'rough' },
  fibre: { shade: 'fibre' },
  linen: { shade: 'linen' },
  petals: { shade: 'handmade', laid: 'petals' },
  flecks: { laid: 'flecks' },
  clouds: { shade: 'linen', laid: 'clouds' },
  aged: { shade: 'fibre', laid: 'aged' },
  chalk: { laid: 'chalk' },
};
/** How strongly what is laid on a sheet shows: pale clouds and dust stay faint under light ink. */
const LAID_FAINT: Readonly<Partial<Record<PaperFeel, number>>> = { clouds: 0.3 };
export const feelLaid = (feel: PaperFeel, tone: PaperTone): number => (isDarkTone(tone) ? (LAID_FAINT[feel] ?? 1) : 1);
/** The shade in a sheet's paper: brown on a pale one; light on a deep one, and fainter, under light ink. */
export const feelShade = (tone: PaperTone): { colour: string; opacity: number } => (isDarkTone(tone) ? { colour: '#ebf0ff', opacity: 0.55 } : { colour: '#3c2816', opacity: 1 });

/** Whether words may be written in this size. */
export const isPaperText = (size: unknown): size is number => typeof size === 'number' && ((PAPER_TEXTS as readonly number[]).includes(size) || isTypedText(size));

/** Where the writing goes on a sheet, in page units. */
export interface PaperLay {
  /** The type size and the distance between lines. */
  text: number;
  rule: number;
  /** The top of the first line, and the rule it stands on. */
  top: number;
  first: number;
  /** What is left free under the last line. */
  foot: number;
}

/** Between a print at the head and the first line, where a letter says who it is from. */
const HEAD_LINE = 72;
/** Text is centred in its line, so its baseline is half a line and about a third of its size under the line's top. */
const BASELINE = 0.35;
/** The top of a letter's first line. */
const FIRST_TOP = Math.round(PAPER_TOP - PAPER_RULE / 2 - PAPER_TEXT * BASELINE);
/** Larger words stand closer together, as a share of their size. */
const LARGE_LEADING = 1.4;

export function paperLay({ style, text = PAPER_TEXT, edge }: Pick<LetterPaper, 'style' | 'text' | 'edge'>): PaperLay {
  const print = PAPER_PRINT[style] ?? { head: 0, foot: 0 };
  const cut = edge ? PAPER_EDGE[edge] : { head: 0, foot: 0 };
  const rule = text === PAPER_TEXT ? PAPER_RULE : Math.round(text * (TYPED_LEADING[text] ?? LARGE_LEADING));
  const top = print.head > 0 ? Math.max(FIRST_TOP, print.head + printBelow({ style, edge }) + HEAD_LINE) : FIRST_TOP;
  const first = top === FIRST_TOP && text === PAPER_TEXT ? PAPER_TOP : Math.round(top + rule / 2 + text * BASELINE);
  return { text, rule, top: top + cut.head, first: first + cut.head, foot: rule * 2 + print.foot + cut.foot };
}

/** The writing's margins on a sheet; on 'margin' paper it starts a little after the red line. */
export function paperInsets({ style, text }: Pick<LetterPaper, 'style' | 'text'>): { left: number; right: number } {
  const side = isTypedText(text) ? TYPED_SIDE : PAPER_SIDE;
  return { left: style === 'margin' ? Math.max(side, PAPER_MARGIN_X + 30) : side, right: side };
}

/** One line drawn on the page; `points` is x,y,x,y… in whole page units. */
export interface PaperStroke {
  tool: StrokeTool;
  color: Paint;
  width: number;
  points: number[];
  /** How hard the brush was pressed at each point (ink.ts), a digit a point; left out for a line as wide all along. */
  press?: string;
  /** Which of the people who drew on the sheet together this is by, where there is more than one: an eraser takes away its own hand's lines only. */
  hand?: number;
}

export const NOTE_SIZES = ['s', 'm', 'l'] as const;
export type NoteSize = (typeof NOTE_SIZES)[number];

/** A short note stuck on the page: its centre in page units, turned −15…15 degrees. */
export interface PaperNote {
  text: string;
  x: number;
  y: number;
  size: NoteSize;
  color: Paint;
  turn: number;
}

/**
 * A sticker on the page: its centre and width in page units, turned −45…45 degrees. One stuck on a post's picture says
 * which (`on`, counting from 0 in the post's order), and its centre and width are then in the picture's own units:
 * `PICTURE_W` across it and the same units down, so it keeps its place and shape at any size the picture is shown.
 */
export interface PaperSticker {
  kind: AnySticker;
  x: number;
  y: number;
  size: number;
  turn: number;
  on?: number;
}

/**
 * One of a post's pictures laid on the paper as a print, under everything drawn, noted and stuck there: which one, counted
 * from 0 in the post's order, its centre and its width with the white edge in page units, and how it leans. It is as high as
 * the picture makes it.
 */
export interface PaperPhoto {
  picture: number;
  x: number;
  y: number;
  size: number;
  turn: number;
}

/**
 * A letter's paper, drawing, notes and stickers; a letter without one (null) is on `DEFAULT_PAPER` with nothing drawn.
 * `stickers` is left out when there are none, so a decor reads the same to an app from before stickers.
 */
export interface LetterDecor extends PageHold {
  paper: LetterPaper;
  strokes: PaperStroke[];
  notes: PaperNote[];
  stickers?: PaperSticker[];
  /** Only on a post with pictures: its words stand on a side of their own (post-composer.ts). */
  sides?: PostSides;
  /** Only on a text of several pages: what is on the paper of each page after the first (post-pages.ts). */
  pages?: PaperPage[];
}

/**
 * What stands on a page of a post whose pages are of several kinds (post-pages.ts), with the page's words as its caption or
 * its question: one of the post's pictures, counted from 0, or its poll. A page made by several people (joint.ts) has the
 * pictures laid on its paper instead, among what they drew.
 */
export interface PageHold {
  picture?: number;
  poll?: true;
  photos?: PaperPhoto[];
}

/** What is on one page's paper: the size its words are written in, everything drawn, noted and stuck on it, and what the page holds. */
export type PaperPage = Pick<LetterPaper, 'text'> & Pick<LetterDecor, 'strokes' | 'notes' | 'stickers'> & PageHold;

// ───────────────────────────────────────────────────────────── limits

/** Lines drawn on one letter. */
export const DECOR_STROKES_MAX = 500;
/** Points in all the lines of one letter together. */
export const DECOR_POINTS_MAX = 8000;
/** How wide each tool draws, in page units, at its thinnest and widest. */
export const STROKE_WIDTHS: Readonly<Record<StrokeTool, readonly [min: number, max: number]>> = {
  pen: [2, 24],
  brush: [10, 90],
  marker: [8, 60],
  pencil: [2, 14],
  crayon: [8, 70],
  watercolour: [16, 120],
  fill: [1, 1],
  eraser: [8, 160],
};
/** Notes on one letter. */
export const NOTES_MAX = 8;
/** A note's length in characters, after it is trimmed. */
export const NOTE_MIN = 1;
export const NOTE_MAX = 80;
/** How far a note may be turned either way, in degrees. */
export const NOTE_TURN_MAX = 15;
/** A note's type size in page units, for each of its sizes. */
export const NOTE_TEXT: Readonly<Record<NoteSize, number>> = { s: 30, m: 42, l: 58 };
/** Stickers on one sheet. */
export const STICKERS_MAX = 12;
/** A sticker's width in page units: as first placed, larger where it is to be read, and at its smallest and largest. */
export const STICKER_SIZE = 300;
const WORDED_SIZE = 380;
export const STICKER_SIZES: readonly [min: number, max: number] = [80, 640];
/** The width a sticker lands at. */
export const stickerSize = (kind: AnySticker): number => (stickerSays(kind) ? WORDED_SIZE : STICKER_SIZE);
/** How far a sticker may be turned either way, in degrees. */
export const STICKER_TURN_MAX = 45;
/** How far apart new stickers land on their spiral, as a share of a sticker, and how each leans as first stuck on. */
const STICKER_SPREAD = 0.65;
const GOLDEN_ANGLE = 2.39996;
const STICKER_LEANS = [-6, 5, -3, 8, -8, 3, 7, -5, 2, -7, 6, -2] as const;

/**
 * Where the `count`th sticker stuck on a surface lands near `centre`, in the surface's own units: each one further out
 * on a spiral, so a few taps leave every sticker in sight rather than one pile; each leaning its own way, as stickers
 * slapped on by hand do; and kept whole inside the area where it fits. The website and the phone place them alike.
 */
export function stickerSpot(centre: { x: number; y: number }, area: { width: number; height: number }, count: number, size = STICKER_SIZE): { x: number; y: number; turn: number } {
  const reach = STICKER_SPREAD * size * Math.sqrt(count);
  const angle = count * GOLDEN_ANGLE;
  const half = size / 2;
  const within = (v: number, length: number): number => (length > size ? Math.max(half, Math.min(length - half, v)) : length / 2);
  return {
    x: Math.round(within(centre.x + Math.cos(angle) * reach, area.width)),
    y: Math.round(within(centre.y + Math.sin(angle) * reach, area.height)),
    turn: STICKER_LEANS[count % STICKER_LEANS.length] ?? 0,
  };
}
/** A picture's width in its own units, for the stickers on it; the tallest picture a sticker reaches down is 1 : 4. */
export const PICTURE_W = 1000;
const PICTURE_DEEP = PICTURE_W * 4;
/**
 * The whole decor as compact JSON, in bytes. A point costs up to thirteen bytes, so a drawing may reach this before the
 * points limit; the apps show either as a full page.
 */
export const DECOR_BYTES_MAX = 96 * 1024;

/** How much one sheet may carry, or all the sheets of a post together. */
export interface DecorLimits {
  strokes: number;
  points: number;
  notes: number;
  stickers: number;
  bytes: number;
  /** How many people may have drawn on it; one where nothing is said. */
  hands?: number;
}
/** What one person writes: a letter, or a post, whose pages share its lines, points and bytes. */
export const ONE_HAND: DecorLimits = { strokes: DECOR_STROKES_MAX, points: DECOR_POINTS_MAX, notes: NOTES_MAX, stickers: STICKERS_MAX, bytes: DECOR_BYTES_MAX };

/** A print's width in page units: as first laid, and at its smallest and largest. */
export const PHOTO_SIZE = 520;
export const PHOTO_SIZES: readonly [min: number, max: number] = [240, 960];
/** How far a print may be turned either way, in degrees. */
export const PHOTO_TURN_MAX = 45;
/** The white edge round a print's picture, as a share of the print's width. */
export const PHOTO_EDGE = 0.035;
/** A print's picture, width by height: its own shape, a very tall or very wide one cut to these; 4:3 where its size is unknown. */
const PHOTO_RATIOS: readonly [min: number, max: number] = [0.8, 1.91];
export const photoRatio = ({ width, height }: { width: number | null; height: number | null }): number =>
  width && height ? Math.min(PHOTO_RATIOS[1], Math.max(PHOTO_RATIOS[0], width / height)) : 4 / 3;
/** Prints on one sheet. */
export const PHOTOS_MAX = 6;

// ───────────────────────────────────────────────────────────── colours

/** The sheets: real paper colours, the pale ones never loud, the deep ones as dyed paper is. */
const SHEETS: Readonly<Record<PaperTone, string>> = {
  cream: '#fbf3e1',
  white: '#fcfcf9',
  rose: '#fbeae6',
  sky: '#e9f1f9',
  sage: '#eaf0e1',
  lavender: '#f0ebf7',
  kraft: '#dcc29b',
  clay: '#a34a30',
  pomegranate: '#7b2531',
  forest: '#1f4a3a',
  sea: '#1d5360',
  night: '#161d33',
  azure: '#a4c6dd',
};

/** The typewriter's own cream sheet, a little greyer, and what its black ribbon leaves on pale paper. */
export const TYPED_SHEET = '#f4efe5';
export const TYPED_INK = '#241f1c';

/** The colour of each sheet's faint lines before it is mixed into the sheet. */
const RULE_TINT: Readonly<Record<PaperTone, string>> = {
  cream: '#6f86ad',
  white: '#6f86ad',
  rose: '#9a7590',
  sky: '#5f82b3',
  sage: '#6f8a72',
  lavender: '#7d74ad',
  kraft: '#6b4f2c',
  clay: '#ffd9c2',
  pomegranate: '#ffc9c4',
  forest: '#bfe3cd',
  sea: '#b9dfe6',
  night: '#a8b8e6',
  azure: '#2f5877',
};

/** The inks on pale paper; on kraft and azure they are darkened until they read well (`inkOn`). */
const INK_DAY: Readonly<Record<Ink, string>> = {
  navy: '#1f3a6e',
  charcoal: '#34373d',
  sepia: '#6a4322',
  forest: '#2a5938',
  crimson: '#9e2230',
  plum: '#5c2a63',
  teal: '#125d63',
  gold: '#7d5810',
};

/** The inks on the deep sheets, lightened there until they read well. */
const INK_NIGHT: Readonly<Record<Ink, string>> = {
  navy: '#b8d6f2',
  charcoal: '#e4e7ee',
  sepia: '#ecc9a2',
  forest: '#a6dcb4',
  crimson: '#ffa3ab',
  plum: '#e2b6ec',
  teal: '#8fded9',
  gold: '#f3d37c',
};

/** The paints that are not inks, the same on every sheet. */
const PAINT_FIXED: Readonly<Record<Exclude<Paint, Ink>, string>> = {
  sun: '#f5c33f',
  leaf: '#5aa84c',
  rosehip: '#de4459',
  sea: '#3b8bd0',
  sand: '#d8b886',
  white: '#ffffff',
  poppy: '#df3b2c',
  orange: '#ef8a35',
  pink: '#f09ab5',
  violet: '#8468b8',
  sky: '#8dc6ea',
  spring: '#b2cf55',
  grey: '#9a9c9b',
  apricot: '#f5cba9',
  honey: '#cf9462',
  brown: '#7d4e32',
};

/** The least contrast writing has against its sheet: the WCAG AA level for body text. */
export const INK_CONTRAST_MIN = 4.5;

function channel(hex: string, at: number): number {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** A colour's relative luminance, as the WCAG contrast formula defines it. */
export function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** The contrast between two colours, from 1 (the same) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Moves `hex` toward black or white step by step until it has `min` contrast with `against`, keeping its hue. */
function readableOn(hex: string, against: string, min: number, toward: '#000000' | '#ffffff'): string {
  let c = hex;
  for (let t = 0.06; contrastRatio(c, against) < min && t <= 1; t += 0.06) c = mix(hex, toward, t);
  return c;
}

/** An ink as written on a tone of paper. */
export function inkOn(ink: Ink, tone: PaperTone): string {
  const sheet = SHEETS[tone];
  return isDarkTone(tone) ? readableOn(INK_NIGHT[ink], sheet, INK_CONTRAST_MIN, '#ffffff') : readableOn(INK_DAY[ink], sheet, INK_CONTRAST_MIN, '#000000');
}

/** A drawing colour on a tone of paper; an ink matches the writing there. */
export function paintColor(paint: Paint, tone: PaperTone = DEFAULT_PAPER.tone): string {
  return (INKS as readonly string[]).includes(paint) ? inkOn(paint as Ink, tone) : PAINT_FIXED[paint as Exclude<Paint, Ink>];
}

/** Every colour a sheet of letter paper is drawn with. */
export interface PaperColors {
  /** the paper itself */
  sheet: string;
  /** the ruled lines, faint */
  rule: string;
  /** the squares of 'grid', fainter still, there being more of them */
  grid: string;
  /** the dots of 'dotted', a little stronger, being small */
  dot: string;
  /** the margin line of 'margin', a soft red */
  margin: string;
  /** the writing */
  ink: string;
  /** secondary writing such as the date or a placeholder, at least 3 : 1 against the sheet */
  muted: string;
  /** a hairline round the sheet where it meets the screen */
  edge: string;
}

/**
 * The colours of a sheet. Paper keeps its tone on a dark screen, so `scheme` only changes the hairline round it: a pale
 * sheet needs one on a white screen, the night sheet on a dark one.
 */
export function paperColors(paper: LetterPaper, scheme: 'light' | 'dark' = 'light'): PaperColors {
  const tone = PAPER_TONES.includes(paper.tone) ? paper.tone : DEFAULT_PAPER.tone;
  const ink = INKS.includes(paper.ink) ? paper.ink : DEFAULT_PAPER.ink;
  const typed = paper.font === 'typewriter';
  // A painted or torn sheet is painted in its tone's own colour.
  const sheet = typed && tone === 'cream' && !paper.feel && !paper.edge ? TYPED_SHEET : SHEETS[tone];
  const tint = RULE_TINT[tone];
  const night = isDarkTone(tone);
  const written = typed && ink === 'charcoal' && !night ? TYPED_INK : inkOn(ink, tone);
  return {
    sheet,
    rule: mix(sheet, tint, night ? 0.2 : tone === 'kraft' ? 0.3 : 0.27),
    grid: mix(sheet, tint, night ? 0.14 : tone === 'kraft' ? 0.2 : 0.18),
    dot: mix(sheet, tint, night ? 0.36 : 0.52),
    margin: mix(sheet, night ? '#ef8a8a' : '#d9534f', night ? 0.41 : tone === 'kraft' ? 0.55 : 0.45),
    ink: written,
    muted: readableOn(mix(written, sheet, 0.4), sheet, 3, night ? '#ffffff' : '#000000'),
    edge: night ? mix(sheet, '#ffffff', scheme === 'dark' ? 0.18 : 0.1) : mix(sheet, '#000000', scheme === 'dark' ? 0.04 : 0.1),
  };
}

/**
 * How a mentioned name is written on a paper: the app's green, as deep or as light as it takes to be read there, and
 * underlined among words that are green themselves.
 */
export function mentionInk(paper: LetterPaper): { color: string; underlined: boolean } {
  const night = isDarkTone(PAPER_TONES.includes(paper.tone) ? paper.tone : DEFAULT_PAPER.tone);
  const color = readableOn(night ? '#5fe08a' : '#00753a', paperColors(paper).sheet, 4.5, night ? '#ffffff' : '#000000');
  return { color, underlined: paper.ink === 'forest' || paper.ink === 'teal' };
}

// ───────────────────────────────────────────────────────────── checking a decor

/** Why a letter's paper, drawing or notes cannot be sent as they are. */
export type DecorProblem =
  /** not a decor: a missing or unknown paper, tool or colour, a non-number, or an odd count of coordinates */
  | 'shape'
  /** more than `DECOR_BYTES_MAX` as JSON */
  | 'too-big'
  | 'too-many-strokes'
  | 'too-many-points'
  /** a line wider or thinner than its tool draws (`STROKE_WIDTHS`) */
  | 'stroke-width'
  /** a point or a note off the page (`simplifyStroke` keeps lines on it) */
  | 'off-page'
  | 'too-many-notes'
  | 'too-many-stickers'
  | 'too-many-photos'
  | 'note-empty'
  | 'note-long'
  /** a note, or all notes read together, hold a way to be reached */
  | 'note-contact'
  | 'note-link'
  /** a first letter to a stranger, which may not carry a drawing; or a post with pictures, which carries only its paper */
  | 'drawing-not-here';

export type DecorCheck = { ok: true; value: LetterDecor } | { ok: false; problem: DecorProblem };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/** The bytes a string takes as UTF-8, counted by hand since not every phone's engine has an encoder. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** How many bytes a decor takes as sent and stored, the measure `DECOR_BYTES_MAX` is held to. */
export function decorBytes(decor: LetterDecor): number {
  return utf8Length(JSON.stringify(decor));
}

/** A note's text as kept: control characters removed, one spelling of each letter, spaces collapsed, trimmed. */
export function cleanNoteText(text: string): string {
  return normalizeKurdish(stripControlChars(text));
}

const PAGE_BOTTOM = PAPER_H * PAPER_PAGES;
/** A point of a line as it is kept: to a tenth of a page unit, for what is drawn from close. */
const fine = (v: number): number => Math.round(v * 10) / 10 || 0;
const onPage = (x: number, y: number): boolean => x >= 0 && x <= PAPER_W && y >= 0 && y <= PAGE_BOTTOM;

/**
 * Checks a decor as received and returns it as it will be kept: only known fields, whole-unit numbers (a line's points and
 * a turn to a tenth), notes' text cleaned. `strokes: false` is a first letter to a stranger, which may carry no drawing;
 * `pictures` is how many pictures stickers may be stuck on (none on a letter), and `own` whether the stickers may be ones
 * people made (not on a letter; whose they are is the caller's to ask). The cheap counts run before the walks over every
 * point, so an oversized decor is refused at once.
 */
export function checkLetterDecor(raw: unknown, opts: { strokes: boolean; pictures?: number; own?: boolean; limits?: DecorLimits }): DecorCheck {
  const { limits = ONE_HAND } = opts;
  const fail = (problem: DecorProblem): DecorCheck => ({ ok: false, problem });
  if (!isRecord(raw) || !isRecord(raw.paper)) return fail('shape');
  const { style, tone, ink, font, text: size, feel, edge } = raw.paper;
  if (!oneOf(PAPER_STYLES, style) || !oneOf(PAPER_TONES, tone) || !oneOf(INKS, ink)) return fail('shape');
  if (font !== undefined && font !== null && !isWritingFont(font)) return fail('shape');
  if (size !== undefined && size !== null && !isPaperText(size)) return fail('shape');
  if (feel !== undefined && feel !== null && !oneOf(PAPER_FEELS, feel)) return fail('shape');
  if (edge !== undefined && edge !== null && !oneOf(PAPER_EDGES, edge)) return fail('shape');
  const rawStrokes = raw.strokes ?? [];
  const rawNotes = raw.notes ?? [];
  const rawStickers = raw.stickers ?? [];
  if (!Array.isArray(rawStrokes) || !Array.isArray(rawNotes) || !Array.isArray(rawStickers)) return fail('shape');
  if (rawStrokes.length > limits.strokes) return fail('too-many-strokes');
  if (rawStrokes.length > 0 && !opts.strokes) return fail('drawing-not-here');
  if (rawNotes.length > limits.notes) return fail('too-many-notes');
  if (rawStickers.length > limits.stickers) return fail('too-many-stickers');

  const strokes: PaperStroke[] = [];
  let total = 0;
  for (const s of rawStrokes) {
    if (!isRecord(s) || !oneOf(STROKE_TOOLS, s.tool) || !oneOf(PAINTS, s.color) || !isNum(s.width) || !Array.isArray(s.points)) return fail('shape');
    const pts = s.points as unknown[];
    if (pts.length < (s.tool === 'fill' ? 6 : 2) || pts.length % 2 !== 0) return fail('shape');
    const press = s.press ?? undefined;
    if (press !== undefined && (s.tool !== 'brush' || !isPress(press, pts.length / 2))) return fail('shape');
    const hand = s.hand ?? undefined;
    if (hand !== undefined && !(isNum(hand) && Number.isInteger(hand) && hand >= 0 && hand < (limits.hands ?? 1))) return fail('shape');
    total += pts.length / 2;
    if (total > limits.points) return fail('too-many-points');
    const width = Math.round(s.width);
    const [min, max] = STROKE_WIDTHS[s.tool];
    if (width < min || width > max) return fail('stroke-width');
    const points: number[] = new Array<number>(pts.length);
    for (let i = 0; i < pts.length; i += 2) {
      const [x, y] = [pts[i], pts[i + 1]];
      if (!isNum(x) || !isNum(y)) return fail('shape');
      const [rx, ry] = [fine(x), fine(y)];
      if (!onPage(rx, ry)) return fail('off-page');
      points[i] = rx;
      points[i + 1] = ry;
    }
    strokes.push({ tool: s.tool, color: s.color, width, points, ...(press !== undefined ? { press } : {}), ...(hand ? { hand } : {}) });
  }

  const notes: PaperNote[] = [];
  for (const m of rawNotes) {
    if (!isRecord(m) || typeof m.text !== 'string' || !oneOf(NOTE_SIZES, m.size) || !oneOf(PAINTS, m.color) || !isNum(m.x) || !isNum(m.y) || !isNum(m.turn)) {
      return fail('shape');
    }
    if (Math.abs(m.turn) > NOTE_TURN_MAX) return fail('shape');
    // Measured before cleaning too: a megabyte of spaces is not a note.
    if (m.text.length > NOTE_MAX * 8) return fail('note-long');
    const text = cleanNoteText(m.text);
    if ([...text].length < NOTE_MIN) return fail('note-empty');
    // Contact details and links are reported before length, as for a letter, so the writer knows what to take out.
    const problem = letterProblem(text);
    if (problem === 'contact') return fail('note-contact');
    if (problem === 'link') return fail('note-link');
    if ([...text].length > NOTE_MAX) return fail('note-long');
    const [x, y] = [Math.round(m.x), Math.round(m.y)];
    if (!onPage(x, y)) return fail('off-page');
    notes.push({ text, x, y, size: m.size, color: m.color, turn: Math.round(m.turn * 10) / 10 || 0 });
  }
  // A number split across several notes is still a number.
  const together = letterProblem(notes.map((n) => n.text).join(' '));
  if (notes.length > 1 && together === 'contact') return fail('note-contact');
  if (notes.length > 1 && together === 'link') return fail('note-link');

  const stickers: PaperSticker[] = [];
  for (const k of rawStickers) {
    if (!isRecord(k) || !isAnySticker(k.kind) || (isOwnSticker(k.kind) && !opts.own) || !isNum(k.x) || !isNum(k.y) || !isNum(k.size) || !isNum(k.turn)) return fail('shape');
    const size = Math.round(k.size);
    if (size < STICKER_SIZES[0] || size > STICKER_SIZES[1] || Math.abs(k.turn) > STICKER_TURN_MAX) return fail('shape');
    const [x, y] = [Math.round(k.x), Math.round(k.y)];
    const turn = Math.round(k.turn * 10) / 10 || 0;
    if (k.on === undefined || k.on === null) {
      if (!onPage(x, y)) return fail('off-page');
      stickers.push({ kind: k.kind, x, y, size, turn });
      continue;
    }
    if (!Number.isInteger(k.on) || (k.on as number) < 0 || (k.on as number) >= (opts.pictures ?? 0)) return fail('shape');
    if (x < 0 || x > PICTURE_W || y < 0 || y > PICTURE_DEEP) return fail('off-page');
    stickers.push({ kind: k.kind, x, y, size, turn, on: k.on as number });
  }

  // The app's own face is kept as no face at all, so a decor reads the same to an app from before faces.
  const paper: LetterPaper = { style, tone, ink, ...(font && font !== DEFAULT_WRITING_FONT ? { font } : {}), ...(size ? { text: size as number } : {}), ...(feel ? { feel } : {}), ...(edge ? { edge } : {}) };
  const value: LetterDecor = stickers.length > 0 ? { paper, strokes, notes, stickers } : { paper, strokes, notes };
  if (decorBytes(value) > limits.bytes) return fail('too-big');
  return { ok: true, value };
}

/** The prints on one sheet as received, in the order the post counts its pictures from `from` on; null when they are not that. */
export function readPhotos(raw: unknown, from: number): PaperPhoto[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > PHOTOS_MAX) return null;
  const photos: PaperPhoto[] = [];
  for (const p of raw as unknown[]) {
    if (!isRecord(p) || p.picture !== from + photos.length || !isNum(p.x) || !isNum(p.y) || !isNum(p.size) || !isNum(p.turn)) return null;
    const [x, y, size] = [Math.round(p.x), Math.round(p.y), Math.round(p.size)];
    if (!onPage(x, y) || size < PHOTO_SIZES[0] || size > PHOTO_SIZES[1] || Math.abs(p.turn) > PHOTO_TURN_MAX) return null;
    photos.push({ picture: from + photos.length, x, y, size, turn: Math.round(p.turn * 10) / 10 || 0 });
  }
  return photos;
}

/** The error code the server answers a decor problem with: 'note-contact' is DECOR_NOTE_CONTACT. */
export function decorErrorCode(problem: DecorProblem): string {
  return `DECOR_${problem.toUpperCase().replace(/-/g, '_')}`;
}

/**
 * Whether a decor adds nothing to no decor at all (default paper, nothing drawn or stuck on); such a decor is stored as
 * none. A paper with a size of its own was chosen for its post, whatever it is.
 */
export function isPlainDecor(decor: LetterDecor): boolean {
  const p = decor.paper;
  return (
    decor.strokes.length === 0 &&
    decor.notes.length === 0 &&
    (decor.stickers?.length ?? 0) === 0 &&
    !decor.sides &&
    !decor.pages?.length &&
    decor.picture === undefined &&
    !decor.poll &&
    !decor.photos?.length &&
    p.style === DEFAULT_PAPER.style &&
    p.tone === DEFAULT_PAPER.tone &&
    p.ink === DEFAULT_PAPER.ink &&
    p.text === undefined &&
    !p.feel &&
    !p.edge &&
    (p.font ?? DEFAULT_WRITING_FONT) === DEFAULT_WRITING_FONT
  );
}

/** The paper a letter is on, from its decor or the default. */
export const paperOf = (decor: LetterDecor | null | undefined): LetterPaper => decor?.paper ?? DEFAULT_PAPER;

// ───────────────────────────────────────────────────────────── drawing a line

/** One pass of a stroke's paint with its path: a line to be drawn `width` wide with round ends, or a shape to be filled. */
export interface StrokeLayer extends Omit<InkPass, 'shape'> {
  d: string;
  filled?: true;
}

/** Every pass that draws `stroke`, bottom first, so the website, the phone and the server's picture draw each alike. */
export function strokeLayers(stroke: InkStroke): StrokeLayer[] {
  return inkPasses(stroke).flatMap(({ shape, ...pass }) => {
    const d = pathText((to) => drawPass(to, { shape, ...pass }, stroke));
    return d ? [{ ...pass, d, ...(shape === 'line' ? {} : { filled: true as const }) }] : [];
  });
}

/** The distance from point p to the segment a–b. */
function offSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** The least two kept points lie apart, and how far the line may come to lie from where the hand went, in page units. */
export interface Thinning {
  minStep?: number;
  tolerance?: number;
}

/**
 * Which of a line's points to keep: as few as draw it again, curves and all, within `tolerance` of where the hand went. A
 * line is drawn round through its points, so a corner keeps some close beside it and a straight run none along it.
 */
export function pointsKept(points: readonly number[], { minStep = 4, tolerance = 1.2 }: Thinning = {}): number[] {
  const count = Math.floor(points.length / 2);
  const x = (i: number): number => points[i * 2]!;
  const y = (i: number): number => points[i * 2 + 1]!;
  const spaced = [0];
  for (let i = 1; i < count; i++) {
    const last = spaced[spaced.length - 1]!;
    if (Math.hypot(x(i) - x(last), y(i) - y(last)) >= minStep) spaced.push(i);
  }
  // The line ends where the finger lifted, even a hair from the last point kept.
  const last = spaced[spaced.length - 1]!;
  if (count > 1 && (x(last) !== x(count - 1) || y(last) !== y(count - 1))) {
    if (spaced.length > 1 && Math.hypot(x(last) - x(count - 1), y(last) - y(count - 1)) < minStep) spaced.pop();
    spaced.push(count - 1);
  }
  if (spaced.length <= 2) return spaced;
  // Straight runs: Ramer–Douglas–Peucker, iteratively, so a long line cannot overflow the stack.
  const keep = new Set([0, spaced.length - 1]);
  const spans: [number, number][] = [[0, spaced.length - 1]];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    let [far, at] = [tolerance, -1];
    for (let i = a + 1; i < b; i++) {
      const d = offSegment(x(spaced[i]!), y(spaced[i]!), x(spaced[a]!), y(spaced[a]!), x(spaced[b]!), y(spaced[b]!));
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) continue;
    keep.add(at);
    spans.push([a, at], [at, b]);
  }
  // Then the points where the round line would leave the hand's: the farthest between two kept ones each time.
  for (;;) {
    const kept = [...keep].sort((a, b) => a - b);
    const curve = kept.map((k) => [x(spaced[k]!), y(spaced[k]!)] as const);
    const off = (i: number, span: number): number => {
      let least = Infinity;
      for (let piece = Math.max(1, span - 1); piece <= Math.min(curve.length - 1, span + 2); piece++) {
        const [from, by, to] = curvePiece(curve, piece);
        let [ax, ay] = from;
        for (let step = 1; step <= CURVE_STEPS; step++) {
          const t = step / CURVE_STEPS;
          const u = 1 - t;
          const [bx, by2] = [u * u * from[0] + 2 * u * t * by[0] + t * t * to[0], u * u * from[1] + 2 * u * t * by[1] + t * t * to[1]];
          least = Math.min(least, offSegment(x(spaced[i]!), y(spaced[i]!), ax, ay, bx, by2));
          [ax, ay] = [bx, by2];
        }
      }
      return least;
    };
    const missed: number[] = [];
    for (let span = 0; span + 1 < kept.length; span++) {
      let [far, at] = [tolerance, -1];
      for (let i = kept[span]!; i <= kept[span + 1]!; i++) {
        const d = off(i, span);
        if (d > far && !keep.has(i)) [far, at] = [d, i];
        // A corner that is itself kept is reached by keeping what lies beside it.
        else if (d > far && i > 0 && i < spaced.length - 1) [far, at] = [d, keep.has(i + 1) ? (keep.has(i - 1) ? -1 : i - 1) : i + 1];
      }
      if (at >= 0) missed.push(at);
    }
    if (missed.length === 0) return kept.map((k) => spaced[k]!);
    for (const at of missed) keep.add(at);
  }
}

/** The part of a line's curve that a kept point draws, from halfway before it to halfway after, as every tool curves (ink.ts). */
function curvePiece(curve: readonly (readonly [number, number])[], i: number): readonly [readonly [number, number], readonly [number, number], readonly [number, number]] {
  const at = curve[i]!;
  const half = (other: readonly [number, number] | undefined): readonly [number, number] => (other ? [(at[0] + other[0]) / 2, (at[1] + other[1]) / 2] : at);
  return [i === 1 ? curve[0]! : half(curve[i - 1]), at, half(curve[i + 1])];
}
const CURVE_STEPS = 6;

/** A drawn line with as few points as draw it again (`pointsKept`), each on the page and to a tenth of its units. */
export function simplifyStroke(points: readonly number[], thinning?: Thinning): number[] {
  const real: number[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) {
    const [x, y] = [points[i]!, points[i + 1]!];
    if (Number.isFinite(x) && Number.isFinite(y)) real.push(Math.max(0, Math.min(PAPER_W, fine(x))), Math.max(0, Math.min(PAGE_BOTTOM, fine(y))));
  }
  return pointsKept(real, thinning).flatMap((i) => [real[i * 2]!, real[i * 2 + 1]!]);
}

// ───────────────────────────────────────────────────────────── the widget

/** Phones one account may have a widget on; a new one replaces the one unused longest. */
export const WIDGET_TOKENS_MAX = 5;
/** The longest excerpt a widget is sent, in characters. */
export const WIDGET_EXCERPT_MAX = 240;
/** Requests one widget may make in an hour across its routes; a widget refreshes a few times an hour. */
export const WIDGET_HITS_PER_HOUR = 120;
/** The widget picture's size in points per side, and the pixel density it may be asked at. */
export const WIDGET_IMAGE = { minSide: 40, maxSide: 800, maxScale: 4, maxPixels: 1600 } as const;
/** The four skies the empty widget's window can show, by the phone's hour. */
export const WIDGET_SKIES = ['day', 'dawn', 'dusk', 'night'] as const;
export type WidgetSky = (typeof WIDGET_SKIES)[number];

/** The letter a widget shows: whose it is, its opening and its paper. The widget sets the text itself over the picture. */
export interface WidgetLetter {
  id: string;
  threadId: string;
  from: { name: string; bird: number };
  /** the letter's opening, at most `WIDGET_EXCERPT_MAX` characters cut at a word; '' when words are hidden */
  excerpt: string;
  sentAt: string;
  paper: LetterPaper;
  /** the letter is written right to left (Soranî, in Arabic script) */
  rtl: boolean;
  /** something is drawn on it */
  drawn: boolean;
}

/** What a widget is told each time it refreshes. */
export interface WidgetFeed {
  /** null when no pen pal's letter has come yet */
  letter: WidgetLetter | null;
  /** the letter is the one pinned, not the newest */
  pinned: boolean;
  showWords: boolean;
  /** seconds until the widget should ask again; the app reloads it sooner when a letter comes */
  refreshAfter: number;
}

/** What the account chooses for its widgets: a pinned letter, or null for the newest, and whether they show the words. */
export interface WidgetPrefs {
  pinnedLetterId: string | null;
  showWords: boolean;
}

/** The widget page in letter settings: the choices, the letter shown now, and how many phones have one. */
export interface WidgetSettings extends WidgetPrefs {
  letter: WidgetLetter | null;
  pinned: boolean;
  widgets: number;
}

/** A widget token, shown once when made; the phone keeps it where its widget can read it. */
export interface WidgetTokenResult {
  token: string;
}

/** People a text calls and addresses in it: Latin letters in every language, so they don't say which way it is written. */
const CALLED = /(?<![\p{L}\d])@[\p{L}\d._]+|https?:\/\/\S+/gu;

/** Whether text is written right to left: its first letter of its own is in Arabic or Hebrew script. */
export function isRtlText(text: string): boolean {
  const first = /\p{L}/u.exec(text.replace(CALLED, ' '));
  return first !== null && /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u.test(first[0]);
}

/**
 * A letter's opening for a widget: all of it when short, else up to the last space before `max` with an ellipsis, cutting
 * a word only when one is longer than half the room.
 */
export function widgetExcerpt(body: string, max: number = WIDGET_EXCERPT_MAX): string {
  const text = body.trim();
  const chars = [...text];
  if (chars.length <= max) return text;
  const room = chars.slice(0, max - 1).join('');
  const space = room.search(/\s\S*$/);
  const cut = space > room.length / 2 ? room.slice(0, space) : room;
  return `${cut.trimEnd()}…`;
}
