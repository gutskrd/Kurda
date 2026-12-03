/**
 * The press the book is printed on: one PDF being written, with the book's type, measure, and the app's drawings as
 * reusable stamps.
 *
 * Three things the PDF writer does not provide:
 * - Text measured before it is set: paragraphs are broken here (`wrap`), in mixed type where a grammar note marks
 *   Kurdish, so heights are known in advance and pages break by rule (flow.ts).
 * - Each drawing written once: a character is thirty kilobytes of curves and Hamo appears two hundred times, so each
 *   drawing becomes a form on first use (`art`) and is only placed after that.
 * - The same few shapes everywhere: rounded panel, speech bubble, dotted writing line.
 *
 * Headings are set in Fraunces and text in Literata; Arabic script, for the Arabic and Soranî editions, in Scheherazade
 * New, a Naskh that covers Soranî and draws each letter form as a glyph of its own, so a reader's search and copying
 * find the letters printed. All three are under the SIL Open Font Licence and shipped by their packages.
 *
 * An edition written right to left is printed as the mirror image of the book: every page is drawn through a mirror,
 * with each run of text and each drawing turned back the right way round where it lands, so bars, bullets, columns and
 * page furniture all stand on the other side. A paragraph with Arabic script in it is laid out by the Unicode
 * bidirectional algorithm, so a Kurmanji word inside it keeps its own order, and its Arabic is shaped by the font. In
 * such a book a line with right-to-left text is written into the file as one piece of text, left to right as it stands
 * on paper, with a space between its words: the form PDF readers put back into reading order when a line is copied or
 * searched.
 */
import { createRequire } from 'node:module';
import * as bidiJs from 'bidi-js';
import type { Bidi } from 'bidi-js';
import PDFDocument from 'pdfkit';
import { svgToPdf } from './svg-to-pdf.js';
import { ENGLISH, type Wording } from './wording.js';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string): string => require.resolve(`@expo-google-fonts/${pkg}/${file}`);

/** The book's type: Fraunces for what is announced, Literata for what is read. */
const FONTS = {
  display: font('fraunces', '600SemiBold/Fraunces_600SemiBold.ttf'),
  heavy: font('fraunces', '800ExtraBold/Fraunces_800ExtraBold.ttf'),
  displayItalic: font('fraunces', '400Regular_Italic/Fraunces_400Regular_Italic.ttf'),
  body: font('literata', '400Regular/Literata_400Regular.ttf'),
  italic: font('literata', '400Regular_Italic/Literata_400Regular_Italic.ttf'),
  semi: font('literata', '600SemiBold/Literata_600SemiBold.ttf'),
  bold: font('literata', '700Bold/Literata_700Bold.ttf'),
} as const;
export type FontKey = keyof typeof FONTS;

/** Each face's partner for Arabic script, nearest in weight: Arabic has no italics, so the italics take the regular. */
const naskh = (weight: string): string => font('scheherazade-new', `${weight}/ScheherazadeNew_${weight}.ttf`);
const ARABIC_FONTS: Readonly<Record<FontKey, string>> = {
  display: naskh('700Bold'),
  heavy: naskh('700Bold'),
  displayItalic: naskh('500Medium'),
  body: naskh('400Regular'),
  italic: naskh('400Regular'),
  semi: naskh('600SemiBold'),
  bold: naskh('700Bold'),
};
const arabicFace = (face: FontKey): string => `arabic-${face}`;

/** How much larger Arabic script is set than the Latin beside it, whose letters stand taller at the same size. */
const ARABIC_SCALE = 1.14;

/** A character of Arabic script, letters and signs alike: what the Arabic faces set. */
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
/** A character of a script written right to left. */
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
/** A letter or mark of no one script, and one of a script the font engine sets right to left. */
const COMMON = /[\p{Script=Common}\p{Script=Inherited}]/u;
const ENGINE_RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
/** A character with a direction of its own: a letter. */
const LETTER = /\p{L}/u;
const ARABIC_LETTER = /\p{Script=Arabic}/u;

// the package is a CommonJS module whose whole export is its factory, which an ES import sees as its default
const bidi = (bidiJs.default as unknown as () => Bidi)();

/** Whether the font engine reverses a run it is given: it reads the run's script from its first character of a script, and sets that script's way. */
function engineReverses(text: string): boolean {
  for (const ch of text) if (!COMMON.test(ch)) return ENGINE_RTL.test(ch);
  return false;
}

/**
 * A run as it is handed to the writer: a right-to-left run with its brackets and quotation marks mirrored, and reversed
 * here wherever the font engine will not reverse it (a run of figures or marks only), or would wrongly.
 */
export function shapedRun(text: string, rtl: boolean): string {
  const mirrored = rtl ? [...text].map((ch) => bidi.getMirroredCharacter(ch) ?? ch).join('') : text;
  return rtl === engineReverses(text) ? mirrored : [...mirrored].reverse().join('');
}

/** Latin script, and marks that close a quotation or a bracket straight after it (“Ez sêvê dixwim.”). */
const LATIN = /\p{Script=Latin}/u;
const QUOTE_CLOSED = /(\p{Script=Latin})([.!?…,]+)(?=[”»’"')\]])/gu;
/** What a stretch set apart ends on that belongs to the sentence around it rather than to the stretch: a space, a comma, a colon, a dot or a dash between items. A hyphen is the stretch's own (a prefix, bi-). */
const SEPARATOR = /[\s,;:،؛·–—]/;

/** What the paragraph's spans are: of Latin script only (Kurmanji, a name), or of no letters at all (a mark, a space). */
type SpanKind = 'latin' | 'neutral' | 'other';

/**
 * The bidirectional level of each character of a paragraph: right to left where it has a letter of such a script. A run
 * of spans of Latin script (Kurmanji, a name), with nothing but spaces and marks between them, is set apart, so it keeps
 * its own order and the marks that end its sentence, though not a comma or colon after it; `spanAt` says which span a
 * character is of (none for a space between two spans). In running text the marks that close a quotation round Latin
 * script are the quotation's own.
 */
function paragraphLevels(text: string, spanAt: (i: number) => number, kind: (span: number) => SpanKind): Uint8Array {
  if (!RIGHT_TO_LEFT.test(text)) return bidi.getEmbeddingLevels(text, 'ltr').levels;
  const latin = (i: number): boolean => spanAt(i) >= 0 && kind(spanAt(i)) === 'latin';
  const joins = (i: number): boolean => latin(i) || spanAt(i) < 0 || kind(spanAt(i)) === 'neutral';
  let isolated = '';
  const at: number[] = [];
  const plain = (from: number, to: number): void => {
    for (let k = from; k < to; k++) at.push(isolated.length + k - from);
    isolated += text.slice(from, to);
  };
  for (let i = 0; i < text.length; ) {
    if (!latin(i)) {
      plain(i, i + 1);
      i++;
      continue;
    }
    let end = i;
    while (end < text.length && joins(end)) end++;
    let stop = end;
    while (stop > i && SEPARATOR.test(text[stop - 1]!)) stop--;
    isolated += '\u2066';
    plain(i, stop);
    isolated += '\u2069';
    plain(stop, end);
    i = end;
  }
  const { levels } = bidi.getEmbeddingLevels(isolated, 'rtl');
  const out = Uint8Array.from(at, (k) => levels[k]!);
  for (const m of text.matchAll(QUOTE_CLOSED)) for (let k = 1; k <= m[2]!.length; k++) out[m.index + k] = out[m.index]!;
  return out;
}

/**
 * How a run of Arabic script is shaped: whole, and with the letters that carry a hamza or a madda kept as the letters
 * they are, rather than taken apart into a bare letter and a mark, which a reader's search and copying would read as the
 * bare letter. The font draws them the same either way.
 */
const SHAPED = { ccmp: false } as unknown as PDFKit.Mixins.OpenTypeFeatures[];

/** Whether a text needs the bidirectional layout and the Arabic faces. */
const isComplex = (text: string): boolean => RIGHT_TO_LEFT.test(text) || ARABIC.test(text);

/** A text cut where it changes script, each piece knowing whether the Arabic face sets it; what belongs to no script goes with the piece before it. */
function scriptPieces(text: string): Array<{ text: string; arabic: boolean }> {
  const pieces: Array<{ text: string; arabic: boolean }> = [];
  const first = [...text].find((ch) => ARABIC.test(ch) || LETTER.test(ch));
  let arabic = first !== undefined && ARABIC.test(first);
  for (const ch of text) {
    if (ARABIC.test(ch)) arabic = true;
    else if (LETTER.test(ch)) arabic = false;
    const last = pieces[pieces.length - 1];
    if (last && last.arabic === arabic) last.text += ch;
    else pieces.push({ text: ch, arabic });
  }
  return pieces;
}

/** A5, in points, and the margins the text keeps: the head and the foot of a page hold its running title and its number. */
export const PAGE = { w: 419.53, h: 595.28 } as const;
export const MARGIN = { side: 36, top: 48, bottom: 44 } as const;
/** The measure: how wide the text runs, where it starts, and how much of a page's height it may take. */
export const TEXT = { x: MARGIN.side, w: PAGE.w - MARGIN.side * 2, top: MARGIN.top, room: PAGE.h - MARGIN.top - MARGIN.bottom } as const;

/**
 * The paper and the inks: a warm cream that prints, the app's deep indigo to write in, its softer grey for what is said
 * about the Kurdish, a darker grey for what the Kurdish means (read as often as the Kurdish, so it must read as easily),
 * and the app's own violet.
 */
export const INK = { paper: '#fbf6ec', ink: '#14112e', soft: '#595870', meaning: '#3f3d57', violet: '#862be2', line: '#e6dcc8', card: '#fffdf8' } as const;

/** A colour part of the way from `a` to `b` (0 is `a`, 1 is `b`): the hill under a sky of the same hue, a shade for the night. */
export function blend(a: string, b: string, t: number): string {
  const at = (hex: string, i: number): number => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** A way of setting text: its face, its size, its colour, and how far apart its lines sit. */
export interface Type {
  font: FontKey;
  size: number;
  color: string;
  lead: number;
  /** extra space between letters, for small capitals */
  tracking?: number;
}

/** A piece of a paragraph that is set differently from the rest of it. */
export interface Span {
  text: string;
  font?: FontKey;
  color?: string;
  /** a soft colour behind it, as a highlighter marks the piece of an example a note is about */
  back?: string;
}

/**
 * A run of one line: text in one face, one colour and one direction. `x` is where it starts from the line's left as the
 * line is read on paper; the runs themselves are in reading order.
 */
export interface Run {
  text: string;
  font: FontKey;
  color: string;
  x: number;
  /** the colour behind it, where its span has one */
  back?: string;
  /** how wide it is, where the press measured it in laying the line out */
  w?: number;
  /** set right to left: the text is in reading order, and reversed on paper */
  rtl?: boolean;
  /** whether a word space comes before it in reading order */
  spaced?: boolean;
  /** an Arabic word that runs on into the run before or after it in another colour or face, so its letters stay joined across the change */
  joinBefore?: boolean;
  joinAfter?: boolean;
}

/** The zero-width joiner: what keeps Arabic letters joined across a change of colour or face. */
const JOINER = '\u200d';
const joined = (run: Pick<Run, 'text' | 'joinBefore' | 'joinAfter'>): string => `${run.joinBefore ? JOINER : ''}${run.text}${run.joinAfter ? JOINER : ''}`;

/** One line of a broken paragraph: its runs, and how wide the line is. */
export interface Line {
  runs: Run[];
  width: number;
}

/** A drawing written into the file once, to be placed any number of times. */
export interface Stamp {
  name: string;
  w: number;
  h: number;
  /** the form in the file */
  ref: unknown;
}

type Doc = InstanceType<typeof PDFDocument>;

/** What a press prints other than the book: its page size, the language tag and subject in the file's details, and whether pages are mirrored. */
export interface PressOptions {
  size?: { w: number; h: number };
  lang?: string;
  subject?: string;
  mirror?: boolean;
}

/** The parts of the PDF writer the press reaches into: the page being written, and the matrix the writer keeps beside it. */
interface Raw {
  _ctm: number[];
  page: unknown;
  ref(data?: Record<string, unknown>): { data: Record<string, unknown>; write(chunk: string): void; end(): void };
  addContent(data: string): void;
}

/** A narrow no-break space as a plain space: the Latin faces have no glyph for it, and a line set whole never breaks there. */
const plainNarrow = (text: string): string => text.replace(/\u202f/g, ' ');

/** Where a baseline sits in a line box of `lead` for type of `size`: the capitals stand in the middle of the box. */
const baselineIn = (lead: number, size: number): number => lead / 2 + size * 0.35;

export class Press {
  readonly doc: Doc;
  private readonly raw: Raw;
  /** the width of each word in each face at a size of one point: text is measured far more often than it is set */
  private readonly widths = new Map<string, number>();
  private readonly stamps = new Map<string, Stamp>();
  /** how many pages have been started */
  pages = 0;
  /** the language the book explains the Kurdish in, and its words */
  readonly words: Wording;
  /** whether the edition's language is written right to left */
  readonly rtl: boolean;
  /** whether each page is printed as its mirror image: a book in a language written right to left, not a single sheet */
  private readonly mirror: boolean;
  /** the size of every page, in points */
  readonly size: { readonly w: number; readonly h: number };
  /** whether what is drawn now lands mirrored: on a mirrored page, outside an upright stretch */
  private mirrored = false;

  /**
   * `author` is who the file's details name as its author: the book's own author where the book has one, and Hevalo
   * where not. `words` is the edition's language: what the pages say about the Kurdish, and which way they read.
   * `options` print something other than the book (a certificate): its own page size, language tag and subject, and
   * pages that are never mirrored.
   */
  constructor(title: string, author = 'Hevalo', words: Wording = ENGLISH, options: PressOptions = {}) {
    this.words = words;
    this.rtl = words.dir === 'rtl';
    this.mirror = options.mirror ?? this.rtl;
    this.size = options.size ?? PAGE;
    this.doc = new PDFDocument({
      size: [this.size.w, this.size.h],
      autoFirstPage: false,
      margin: 0,
      lang: options.lang ?? words.lang,
      info: { Title: title, Author: author, Subject: options.subject ?? words.say('subject') },
    });
    this.raw = this.doc as unknown as Raw;
    for (const [name, file] of Object.entries(FONTS)) this.doc.registerFont(name, file);
    for (const [name, file] of Object.entries(ARABIC_FONTS)) this.doc.registerFont(arabicFace(name as FontKey), file);
    // a reader shows the spreads of a book written right to left from the right
    if (this.mirror) (this.raw as unknown as { _root: { data: Record<string, unknown> } })._root.data.ViewerPreferences = this.raw.ref({ Direction: 'R2L' });
    // the drawings' dotted lines are dashes of no length with round caps, which the PDF writer refuses: a hair of length draws the same dot
    const dash = this.doc.dash.bind(this.doc);
    const hair = (v: number): number => (v > 0 ? v : 0.01);
    this.doc.dash = ((length: number | number[], options?: { space?: number; phase?: number }) =>
      dash((Array.isArray(length) ? length.map(hair) : hair(length)) as number, options)) as typeof this.doc.dash;
  }

  /** A new page of paper: seen through the mirror, in a book written right to left. */
  page(paper: string = INK.paper): void {
    this.doc.addPage();
    this.pages += 1;
    this.doc.save().rect(0, 0, this.size.w, this.size.h).fill(paper).restore();
    this.mirrored = this.mirror;
    if (this.mirror) this.doc.transform(-1, 0, 0, 1, this.size.w, 0);
  }

  /**
   * What `draw` draws in the box from `x`, `w` wide, drawn as it is written, not mirrored, where the mirror puts the
   * box: a scene composed as a picture, a Kurmanji line set in pieces. On a page that is not mirrored, just drawn.
   */
  upright(x: number, w: number, draw: () => void): void {
    if (!this.mirrored) {
      draw();
      return;
    }
    this.doc.save();
    this.doc.transform(-1, 0, 0, 1, 2 * x + w, 0);
    this.mirrored = false;
    try {
      draw();
    } finally {
      this.mirrored = true;
      this.doc.restore();
    }
  }

  // ───────────────────────────────────────────────────────────── text

  /** How wide `text` is in a registered face at a size of one point. */
  private unit(text: string, face: string): number {
    const key = `${face}|${text}`;
    let unit = this.widths.get(key);
    if (unit === undefined) {
      // a run of a script set right to left is shaped whole, as it is set
      unit = this.doc.font(face).fontSize(100).widthOfString(text, isComplex(text) ? { features: SHAPED } : {}) / 100;
      this.widths.set(key, unit);
    }
    return unit;
  }

  /** How wide `text` is in a face at a size: Arabic script in the face's Arabic partner, which is never spaced out. */
  measure(text: string, face: FontKey, size: number, tracking = 0): number {
    if (!ARABIC.test(text)) return this.unit(text, face) * size + tracking * Math.max(0, text.length - 1);
    return scriptPieces(text).reduce(
      (w, p) => w + (p.arabic ? this.unit(p.text, arabicFace(face)) * size * ARABIC_SCALE : this.unit(p.text, face) * size + tracking * Math.max(0, p.text.length - 1)),
      0,
    );
  }

  /**
   * A paragraph broken into lines no wider than `width`. Words are never split; a space between spans may break, a join
   * without one may not (so a comma stays with the bold word before it); a paragraph's last line takes a companion word
   * down rather than ending on one short word.
   *
   * A no-break space (U+00A0) keeps what it joins on one line (an option's letter and text, an answer's number and
   * answer), as does the narrow one (U+202F) French sets before ! ? : ; and inside « »; both are written as a plain
   * space after breaking, so no face needs their glyphs. An en or em space (U+2002, U+2003) may break, but keeps its
   * width within a line, which is how a run-in list holds its items apart; other runs of spaces collapse to one.
   *
   * `balance` evens the lines instead of filling each (for speech bubbles): the paragraph keeps its line count at the
   * narrowest width that still holds it.
   */
  wrap(text: string | readonly Span[], width: number, type: Type, maxLines = Infinity, balance = false): Line[] {
    if (balance && Number.isFinite(width)) {
      const count = this.wrap(text, width, type).length;
      if (count > 1 && count <= maxLines) {
        // the narrowest width that keeps the count, to a quarter of a point: each line then runs about as long as the others
        let [lo, hi] = [width * 0.5, width];
        while (hi - lo > 0.25) {
          const mid = (lo + hi) / 2;
          if (this.wrap(text, mid, type).length <= count) hi = mid;
          else lo = mid;
        }
        return this.wrap(text, hi, type, maxLines);
      }
    }
    const spans: readonly Span[] = typeof text === 'string' ? [{ text }] : text;
    // a word is one or more pieces with no space between them, each in its own face, and of the span it came from
    interface Piece {
      text: string;
      font: FontKey;
      color: string;
      back?: string;
      w: number;
      span: number;
    }
    // a word, and the space set before it when it is not the first of its line: one space of the face before it, unless the text gives a wider one
    interface Word {
      pieces: Piece[];
      w: number;
      gap?: number;
    }
    const space = (face: FontKey): number => this.measure(' ', face, type.size) + (type.tracking ?? 0);
    // the space after Arabic is the Arabic face's own, never spaced out
    const spaceAfter = (piece: Piece): number => (ARABIC.test(piece.text.at(-1) ?? '') ? this.unit(' ', arabicFace(piece.font)) * type.size * ARABIC_SCALE : space(piece.font));
    const words: Word[] = [];
    let open = false;
    let wide: number | undefined;
    for (const [index, span] of spans.entries()) {
      const face = span.font ?? type.font;
      const color = span.color ?? type.color;
      // JavaScript's \s takes in the no-break spaces, so the break is on any space but those
      for (const part of span.text.split(/([^\S\u00a0\u202f]+)/)) {
        if (part === '') continue;
        if (/^[^\S\u00a0\u202f]+$/.test(part)) {
          open = false;
          if (/[\u2002\u2003]/.test(part)) wide = [...part].reduce((w, ch) => w + (ch === '\u2003' ? type.size : ch === '\u2002' ? type.size / 2 : space(face)), 0);
          continue;
        }
        const set = part.replace(/[\u00a0\u202f]/g, ' ');
        const piece: Piece = { text: set, font: face, color, ...(span.back ? { back: span.back } : {}), w: this.measure(set, face, type.size, type.tracking), span: index };
        if (open && words.length > 0) {
          const last = words[words.length - 1]!;
          last.pieces.push(piece);
          last.w += piece.w;
        } else {
          words.push(wide === undefined ? { pieces: [piece], w: piece.w } : { pieces: [piece], w: piece.w, gap: wide });
          wide = undefined;
        }
        open = true;
      }
    }
    const gapOf = (line: readonly Word[], i: number): number => (i === 0 ? 0 : (line[i]!.gap ?? spaceAfter(line[i - 1]!.pieces.at(-1)!)));
    const rows: Word[][] = [];
    let row: Word[] = [];
    let used = 0;
    for (const word of words) {
      const gap = row.length > 0 ? (word.gap ?? spaceAfter(row[row.length - 1]!.pieces.at(-1)!)) : 0;
      if (row.length > 0 && used + gap + word.w > width + 0.01) {
        rows.push(row);
        row = [];
        used = 0;
      }
      used += (row.length > 0 ? gap : 0) + word.w;
      row.push(word);
    }
    if (row.length > 0) rows.push(row);
    // no widow: a last line of one short word is given the word before it, when the line above can spare it
    if (rows.length > 1) {
      const last = rows[rows.length - 1]!;
      const above = rows[rows.length - 2]!;
      if (last.length === 1 && last[0]!.w < width * 0.16 && above.length > 2) last.unshift(above.pop()!);
    }
    const kept = rows.slice(0, maxLines);
    if (rows.length > kept.length && kept.length > 0) {
      // a paragraph cut short ends its last line on an ellipsis, measured with the line, so nothing set after the line runs into it
      const tail = kept[kept.length - 1]!;
      const trail = (): void => {
        const word = tail[tail.length - 1]!;
        const end = word.pieces.at(-1)!;
        const text = `${end.text.replace(/[.,;:!?]+$/, '')}…`;
        const w = this.measure(text, end.font, type.size, type.tracking);
        word.w += w - end.w;
        end.text = text;
        end.w = w;
      };
      const across = (): number => tail.reduce((x, word, i) => x + word.w + gapOf(tail, i), 0);
      trail();
      while (tail.length > 1 && across() > width + 0.01) {
        tail.pop();
        trail();
      }
    }
    if (spans.some((span) => isComplex(span.text))) {
      const kinds = spans.map((span): SpanKind => (RIGHT_TO_LEFT.test(span.text) ? 'other' : LATIN.test(span.text) ? 'latin' : /\p{L}/u.test(span.text) ? 'other' : 'neutral'));
      return this.bidiLines(kept, gapOf, type, (i) => kinds[i] ?? 'other');
    }
    return kept.map((r) => {
      const runs: Run[] = [];
      let x = 0;
      r.forEach((word, i) => {
        x += gapOf(r, i);
        word.pieces.forEach((piece, k) => {
          const before = runs[runs.length - 1];
          // words in one face run on as one string, so the writer sets them in one go; a word after a wide space starts a run of its own, where the space ends
          const joins = k > 0 || (i > 0 && word.gap === undefined);
          if (before && before.font === piece.font && before.color === piece.color && before.back === piece.back && joins) before.text += (k === 0 ? ' ' : '') + piece.text;
          else runs.push({ text: piece.text, font: piece.font, color: piece.color, x, spaced: k === 0 && i > 0, ...(piece.back ? { back: piece.back } : {}) });
          x += piece.w;
        });
      });
      return { runs, width: x };
    });
  }

  /**
   * A paragraph with Arabic script in it, its lines already broken, laid out by the Unicode bidirectional algorithm over
   * the whole paragraph: right to left where it has Arabic script, so a Kurmanji word or line inside keeps its own order.
   * Each line's runs are of one face, colour, script and direction, in reading order, placed where they are read on
   * paper; the spaces between words are left between runs.
   */
  private bidiLines(
    rows: ReadonlyArray<ReadonlyArray<{ pieces: ReadonlyArray<{ text: string; font: FontKey; color: string; back?: string; span: number }> }>>,
    gapOf: (row: readonly never[], i: number) => number,
    type: Type,
    kind: (span: number) => SpanKind,
  ): Line[] {
    // the paragraph as one string, a space between words and between lines, with what each character is; a space is of a span where the span runs on across it
    type Mark = { gap: number; span: number } | { font: FontKey; color: string; back?: string; span: number };
    let text = '';
    const marks: Mark[] = [];
    const lines: Array<[number, number]> = [];
    let before = -1;
    const space = (gap: number, next: number): void => {
      text += ' ';
      marks.push({ gap, span: before === next ? next : -1 });
    };
    rows.forEach((row, r) => {
      if (r > 0) space(0, row[0]!.pieces[0]!.span);
      const from = text.length;
      row.forEach((word, i) => {
        if (i > 0) space(gapOf(row as never[], i), word.pieces[0]!.span);
        for (const piece of word.pieces) {
          for (let k = 0; k < piece.text.length; k++) marks.push({ font: piece.font, color: piece.color, back: piece.back, span: piece.span });
          text += piece.text;
          before = piece.span;
        }
      });
      lines.push([from, text.length]);
    });
    const levels = paragraphLevels(text, (i) => marks[i]?.span ?? -1, kind);
    return lines.map(([from, to]) => {
      // the line's runs in reading order: a space between words is a run of its own, of its width and no text
      interface Piece extends Run {
        level: number;
        gap?: number;
        arabic: boolean;
      }
      const pieces: Piece[] = [];
      let arabic = false;
      for (let i = from; i < to; i++) {
        const mark = marks[i]!;
        const ch = text[i]!;
        const level = levels[i]!;
        if ('gap' in mark) {
          pieces.push({ text: '', font: type.font, color: type.color, x: 0, level, gap: mark.gap, arabic: false });
          continue;
        }
        if (ARABIC.test(ch)) arabic = true;
        else if (LETTER.test(ch)) arabic = false;
        const last = pieces[pieces.length - 1];
        if (last && last.gap === undefined && last.level === level && last.font === mark.font && last.color === mark.color && last.back === mark.back && last.arabic === arabic) last.text += ch;
        else {
          pieces.push({ text: ch, font: mark.font, color: mark.color, x: 0, level, arabic, ...(mark.back ? { back: mark.back } : {}), ...(pieces.at(-1)?.gap !== undefined ? { spaced: true } : {}) });
        }
      }
      // a word in two colours or faces is one word: its letters join across the change
      pieces.forEach((p, i) => {
        const next = pieces[i + 1];
        if (!next || p.gap !== undefined || next.gap !== undefined) return;
        if (ARABIC_LETTER.test(p.text.at(-1) ?? '') && ARABIC_LETTER.test(next.text.at(0) ?? '')) {
          p.joinAfter = true;
          next.joinBefore = true;
        }
      });
      // the order they stand in on paper: each stretch at a level or deeper turned round, from the deepest level up
      const order = pieces.map((_, i) => i);
      const deepest = Math.max(0, ...pieces.map((p) => p.level));
      const shallowestOdd = Math.min(...pieces.map((p) => (p.level % 2 === 1 ? p.level : p.level + 1)));
      for (let level = deepest; level >= shallowestOdd; level--) {
        for (let i = 0; i < order.length; ) {
          if (pieces[order[i]!]!.level < level) {
            i++;
            continue;
          }
          let j = i;
          while (j < order.length && pieces[order[j]!]!.level >= level) j++;
          order.splice(i, j - i, ...order.slice(i, j).reverse());
          i = j;
        }
      }
      let x = 0;
      for (const i of order) {
        const p = pieces[i]!;
        const w = p.gap ?? this.measure(joined(p), p.font, type.size, type.tracking);
        p.x = x;
        p.w = w;
        x += w;
      }
      const runs: Run[] = pieces
        .filter((p) => p.gap === undefined)
        .map((p) => ({
          text: p.text,
          font: p.font,
          color: p.color,
          x: p.x,
          w: p.w,
          ...(p.back ? { back: p.back } : {}),
          ...(p.level % 2 === 1 ? { rtl: true } : {}),
          ...(p.spaced ? { spaced: true } : {}),
          ...(p.joinBefore ? { joinBefore: true } : {}),
          ...(p.joinAfter ? { joinAfter: true } : {}),
        }));
      return { runs, width: x };
    });
  }

  /** One run set at `x` on a baseline; on a mirrored page it lands where the mirror puts it, the right way round. */
  private setRun(run: Run, at: number, base: number, type: Type): void {
    const arabic = ARABIC.test(run.text);
    const w = run.w ?? this.measure(run.text, run.font, type.size, type.tracking);
    const doc = this.doc;
    if (this.mirrored) {
      doc.save();
      doc.transform(-1, 0, 0, 1, 2 * at + w, 0);
    }
    doc
      .font(arabic ? arabicFace(run.font) : run.font)
      .fontSize(arabic ? type.size * ARABIC_SCALE : type.size)
      .fillColor(run.color)
      .text(run.rtl || isComplex(run.text) ? shapedRun(joined(run), run.rtl === true) : run.text, at, base, {
        lineBreak: false,
        baseline: 'alphabetic',
        // Arabic letters are joined, and spacing them out would break them apart
        characterSpacing: arabic ? 0 : (type.tracking ?? 0),
        ...(isComplex(run.text) ? { features: SHAPED } : {}),
      });
    if (this.mirrored) doc.restore();
  }

  /**
   * A line's runs in the order they are drawn, each with its place among the line's runs (-1 for a space). In a book
   * written right to left, a line with right-to-left text is drawn as it stands on paper, left to right, with a space at
   * the start of each gap between words, which is how a reader copying it takes it in; any other line, and every line of
   * a book written left to right, is drawn in its runs' order. A run further right on paper has a larger `x`, on a
   * mirrored page too.
   */
  drawOrder(line: Line, type: Type): Array<{ run: Run; index: number }> {
    const runs = line.runs.map((run, index) => ({ run, index }));
    if (!this.onPaperOrder(line)) return runs;
    const w = (run: Run): number => run.w ?? this.measure(run.text, run.font, type.size, type.tracking);
    const space = this.measure(' ', type.font, type.size);
    const out: Array<{ run: Run; index: number }> = [];
    runs
      .sort((a, b) => a.run.x - b.run.x)
      .forEach((drawn, i, order) => {
        const before = order[i - 1]?.run;
        const from = before ? before.x + w(before) : 0;
        // a gap of a word space or more, not the seam inside a word in two colours
        if (before && drawn.run.x - from >= space / 2) out.push({ run: { text: ' ', font: type.font, color: type.color, x: from, w: space }, index: -1 });
        out.push(drawn);
      });
    return out;
  }

  /** Whether a line is written as it stands on paper (`drawOrder`): a line with right-to-left text, in a book written right to left. */
  private onPaperOrder(line: Line): boolean {
    return this.rtl && line.runs.some((run) => RIGHT_TO_LEFT.test(run.text));
  }

  /** Lines set from their top left; on a mirrored page each line's runs are placed in the mirror of where they are read. */
  private setLines(lines: readonly Line[], x: number, y: number, type: Type, align: 'left' | 'center' | 'right', width: number): void {
    lines.forEach((line, i) => {
      const dx = align === 'center' ? (width - line.width) / 2 : align === 'right' ? width - line.width : 0;
      const base = y + i * type.lead + baselineIn(type.lead, type.size);
      const place = (run: Run): { run: Run; w: number; at: number } => {
        const w = run.w ?? this.measure(run.text, run.font, type.size, type.tracking);
        return { run, w, at: this.mirrored ? x + dx + line.width - run.x - w : x + dx + run.x };
      };
      // a run's own colour behind it goes down first, so it never covers a neighbour's letters; it is a box, the same either way round
      for (const { run, w, at } of line.runs.map(place)) if (run.back) this.box(at - 1.6, base - type.size * 0.8, w + 3.2, type.size * 1.08, 2.2, run.back);
      const drawn = this.drawOrder(line, type).map(({ run }) => place(run));
      const draw = (): void => drawn.forEach(({ run, at }) => this.setRun(run, at, base, type));
      if (this.onPaperOrder(line)) this.oneText(draw);
      else draw();
    });
  }

  /**
   * What `draw` sets, as one text object. The writer opens and closes one for every run, and a reader copying text takes
   * each apart from the rest, so a line set word by word comes back a word to a line, and a line of right-to-left text
   * is put in reading order only when it is one piece. On a mirrored page each run's own turn back is a shift along the
   * line, which moves into where the text is set, since nothing may turn the page inside a text object.
   */
  private oneText(draw: () => void): void {
    const doc = this.doc;
    const add = doc.addContent.bind(doc);
    if (this.mirrored) doc.save().transform(-1, 0, 0, 1, this.size.w, 0);
    let shift = 0;
    let flip: string | null = null;
    let begun = false;
    doc.addContent = ((data: string) => {
      if (data === 'q' || data === 'Q' || data === 'ET') return doc;
      const turn = /^-1 0 0 1 (\S+) 0 cm$/.exec(data);
      if (turn) shift = this.size.w - Number(turn[1]);
      else if (data.endsWith(' cm')) flip ??= data;
      else if (data === 'BT') {
        // the first run opens the text, and each after it starts with no spacing between its letters, as its own would
        if (begun) return add('0 Tc');
        begun = true;
        add('q');
        if (flip) add(flip);
        return add('BT');
      } else {
        const at = /^1 0 0 1 (\S+) (\S+) Tm$/.exec(data);
        return add(at ? `1 0 0 1 ${Math.round((Number(at[1]) + shift) * 1e6) / 1e6} ${at[2]} Tm` : data);
      }
      return doc;
    }) as typeof doc.addContent;
    try {
      draw();
    } finally {
      doc.addContent = add;
    }
    if (begun) {
      add('ET');
      add('Q');
    }
    if (this.mirrored) doc.restore();
  }

  /** Lines set from their top left corner; `width` and `align` place each line in a column. */
  set(lines: readonly Line[], x: number, y: number, type: Type, align: 'left' | 'center' | 'right' = 'left', width = 0): void {
    this.setLines(lines, x, y, type, align, width);
  }

  /** One line of text that is never broken, set from its top left; returns its width. */
  line(said: string, x: number, y: number, type: Type, align: 'left' | 'center' | 'right' = 'left', width = 0): number {
    const text = plainNarrow(said);
    if (isComplex(text)) {
      const [line] = this.wrap(text, Infinity, type);
      if (!line) return 0;
      this.setLines([line], x, y, type, align, width);
      return line.width;
    }
    const w = this.measure(text, type.font, type.size, type.tracking);
    const dx = align === 'center' ? (width - w) / 2 : align === 'right' ? width - w : 0;
    this.setRun({ text, font: type.font, color: type.color, x: 0, w }, x + dx, y + baselineIn(type.lead, type.size), type);
    return w;
  }

  /**
   * The type a one-line text is set in to fit `width`: the type itself where it fits, else a smaller size of it, down to
   * `least` of its size, the lines keeping their place.
   */
  fit(text: string, width: number, type: Type, least = 0.78): Type {
    let size = type.size;
    while (size > type.size * least && this.measure(plainNarrow(text), type.font, size, type.tracking) > width) size -= 0.1;
    return size === type.size ? type : { ...type, size };
  }

  /** A paragraph, measured: its lines and the height they take; `balance` evens its lines out, as `wrap` does. */
  para(text: string | readonly Span[], width: number, type: Type, maxLines = Infinity, balance = false): { lines: Line[]; height: number } {
    const lines = this.wrap(text, width, type, maxLines, balance);
    return { lines, height: lines.length * type.lead };
  }

  // ───────────────────────────────────────────────────────────── drawings

  /**
   * A drawing as a reusable form in the file: made from its SVG the first time `key` is asked for, reused after. `w` by
   * `h` is its box in the form's own points; it can be placed at any size.
   */
  art(key: string, w: number, h: number, svg: () => string): Stamp {
    const made = this.stamps.get(key);
    if (made) return made;
    const raw = this.raw;
    const resources = raw.ref();
    const form = raw.ref({ Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: [0, 0, w, h], Resources: resources });
    form.write('');
    const page = { width: w, height: h, write: (data: string) => form.write(data), fonts: {}, xobjects: {}, ext_gstates: {}, patterns: {} };
    const [savedPage, savedMatrix] = [raw.page, raw._ctm];
    raw.page = page;
    // a page is written top-down by a flip the writer puts at its head; a form needs the same, and the writer has to know of it, since it places gradients by its own copy of the matrix
    raw.addContent(`1 0 0 -1 0 ${h} cm`);
    raw._ctm = [1, 0, 0, -1, 0, h];
    try {
      svgToPdf(this.doc, svg(), 0, 0, { width: w, height: h, preserveAspectRatio: 'xMidYMid meet' });
    } finally {
      raw.page = savedPage;
      raw._ctm = savedMatrix;
    }
    for (const [name, held] of [['Font', page.fonts], ['XObject', page.xobjects], ['ExtGState', page.ext_gstates], ['Pattern', page.patterns]] as const) {
      if (Object.keys(held).length > 0) resources.data[name] = held;
    }
    resources.end();
    form.end();
    const stamp = { name: `Bk${this.stamps.size + 1}`, w, h, ref: form };
    this.stamps.set(key, stamp);
    return stamp;
  }

  /**
   * Place a drawing with its top left at (x, y), `w` wide (height from its shape), mirrored with `flip` and rotated
   * `turn` degrees about its centre.
   */
  place(stamp: Stamp, x: number, y: number, w: number, options: { flip?: boolean; turn?: number } = {}): void {
    const k = w / stamp.w;
    const h = stamp.h * k;
    const doc = this.doc;
    doc.save();
    if (options.turn) doc.rotate(options.turn, { origin: [x + w / 2, y + h / 2] });
    // on a mirrored page a drawing is turned back the right way round where it lands
    if ((options.flip ?? false) !== this.mirrored) doc.transform(-1, 0, 0, 1, 2 * x + w, 0);
    // the form is written bottom-up in its own box: turned over again to stand on the page
    doc.transform(k, 0, 0, -k, x, y + h);
    (this.raw.page as { xobjects: Record<string, unknown> }).xobjects[stamp.name] = stamp.ref;
    this.raw.addContent(`/${stamp.name} Do`);
    doc.restore();
  }

  // ───────────────────────────────────────────────────────────── shapes

  /** A filled box with rounded corners. */
  box(x: number, y: number, w: number, h: number, r: number, fill: string): void {
    this.doc.save().roundedRect(x, y, w, h, r).fill(fill).restore();
  }

  /** What `draw` draws, kept inside a rounded box. */
  within(x: number, y: number, w: number, h: number, r: number, draw: () => void): void {
    this.doc.save();
    this.doc.roundedRect(x, y, w, h, r).clip();
    draw();
    this.doc.restore();
  }

  disc(cx: number, cy: number, r: number, fill: string): void {
    this.doc.save().circle(cx, cy, r).fill(fill).restore();
  }

  ring(cx: number, cy: number, r: number, stroke: string, width = 0.8, dash = 0): void {
    this.doc.save().circle(cx, cy, r).lineWidth(width);
    if (dash > 0) this.doc.dash(dash, { space: dash * 1.4 });
    this.doc.strokeColor(stroke).stroke().restore();
  }

  /** A hairline across. */
  rule(x: number, y: number, w: number, color: string, width = 0.6): void {
    this.doc.save().moveTo(x, y).lineTo(x + w, y).lineWidth(width).strokeColor(color).stroke().restore();
  }

  /** A dotted line to write on. */
  dots(x: number, y: number, w: number, color: string): void {
    this.doc.save().moveTo(x, y).lineTo(x + w, y).lineWidth(0.7).lineCap('round').dash(0.1, { space: 2.6 }).strokeColor(color).stroke().undash().restore();
  }

  /**
   * A speech bubble: a rounded box with a small tail on its left or right edge (`tail.at` is how far down it points
   * out), or underneath.
   */
  bubble(x: number, y: number, w: number, h: number, fill: string, tail: { side: 'left' | 'right' | 'down'; at: number } | null = null, r = 6): void {
    const doc = this.doc;
    doc.save().roundedRect(x, y, w, h, Math.min(r, h / 2)).fill(fill);
    if (tail) {
      if (tail.side === 'down') doc.moveTo(x + tail.at - 4, y + h - 0.5).lineTo(x + tail.at - 1, y + h + 5.5).lineTo(x + tail.at + 5, y + h - 0.5).fill(fill);
      else {
        const edge = tail.side === 'left' ? x + 0.5 : x + w - 0.5;
        const out = tail.side === 'left' ? -6 : 6;
        doc.moveTo(edge, y + tail.at - 3.6).lineTo(edge + out, y + tail.at + 1.2).lineTo(edge, y + tail.at + 3.8).fill(fill);
      }
    }
    doc.restore();
  }

  /** The finished file. */
  finish(): Promise<Buffer> {
    const chunks: Buffer[] = [];
    this.doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve, reject) => {
      this.doc.on('end', () => resolve(Buffer.concat(chunks)));
      this.doc.on('error', reject);
    });
    this.doc.end();
    return done;
  }
}
