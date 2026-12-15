/**
 * The press a certificate is printed on: one PDF being written, with Hevalo's type and lines of text set whole.
 *
 * Headings are set in Fraunces and text in Literata; Arabic script, for Arabic and Soranî, in Scheherazade New, a Naskh
 * that covers Soranî and draws each letter form as a glyph of its own, so a reader's search and copying find the letters
 * printed. All three are under the SIL Open Font Licence and shipped by their packages.
 *
 * A line with Arabic script in it is laid out by the Unicode bidirectional algorithm, so a Kurmanji name inside it keeps
 * its own order, and its Arabic is shaped by the font. In a language written right to left such a line is written into
 * the file as one piece of text, left to right as it stands on paper, with a space between its words: the form PDF
 * readers put back into reading order when a line is copied or searched.
 */
import { createRequire } from 'node:module';
import * as bidiJs from 'bidi-js';
import type { Bidi } from 'bidi-js';
import PDFDocument from 'pdfkit';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string): string => require.resolve(`@expo-google-fonts/${pkg}/${file}`);

/** Hevalo's type: Fraunces for what is announced, Literata for what is read. */
const FONTS = {
  display: font('fraunces', '600SemiBold/Fraunces_600SemiBold.ttf'),
  displayItalic: font('fraunces', '400Regular_Italic/Fraunces_400Regular_Italic.ttf'),
  body: font('literata', '400Regular/Literata_400Regular.ttf'),
  italic: font('literata', '400Regular_Italic/Literata_400Regular_Italic.ttf'),
  semi: font('literata', '600SemiBold/Literata_600SemiBold.ttf'),
} as const;
export type FontKey = keyof typeof FONTS;

/** Each face's partner for Arabic script, nearest in weight: Arabic has no italics, so the italics take the regular. */
const naskh = (weight: string): string => font('scheherazade-new', `${weight}/ScheherazadeNew_${weight}.ttf`);
const ARABIC_FONTS: Readonly<Record<FontKey, string>> = {
  display: naskh('700Bold'),
  displayItalic: naskh('500Medium'),
  body: naskh('400Regular'),
  italic: naskh('400Regular'),
  semi: naskh('600SemiBold'),
};
const arabicFace = (face: FontKey): string => `arabic-${face}`;

/** How much larger Arabic script is set than the Latin beside it, whose letters stand taller at the same size. */
const ARABIC_SCALE = 1.14;

/** A character of Arabic script, letters and signs alike: what the Arabic faces set. */
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
/** A character of a script written right to left. */
const RIGHT_TO_LEFT = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
/** A letter or mark of no one script, and one of a script the font engine sets right to left. */
const COMMON = /[\p{Script=Common}\p{Script=Inherited}]/u;
const ENGINE_RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
/** A character with a direction of its own: a letter. */
const LETTER = /\p{L}/u;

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

/** Marks that close a quotation or a bracket straight after Latin script (“Ez sêvê dixwim.”): the quotation's own. */
const QUOTE_CLOSED = /(\p{Script=Latin})([.!?…,]+)(?=[”»’"')\]])/gu;

/** The bidirectional level of each character of a line: right to left where it has a letter of such a script. */
function lineLevels(text: string): Uint8Array {
  if (!RIGHT_TO_LEFT.test(text)) return bidi.getEmbeddingLevels(text, 'ltr').levels;
  const levels = Uint8Array.from(bidi.getEmbeddingLevels(text, 'rtl').levels);
  for (const m of text.matchAll(QUOTE_CLOSED)) for (let k = 1; k <= m[2]!.length; k++) levels[m.index + k] = levels[m.index]!;
  return levels;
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

/** A way of setting text: its face, its size, its colour, and how far apart its lines sit. */
export interface Type {
  font: FontKey;
  size: number;
  color: string;
  lead: number;
  /** extra space between letters, for small capitals */
  tracking?: number;
}

/**
 * A run of one line: text in one direction. `x` is where it starts from the line's left as the line is read on paper;
 * the runs themselves are in reading order.
 */
export interface Run {
  text: string;
  x: number;
  /** how wide it is */
  w: number;
  /** set right to left: the text is in reading order, and reversed on paper */
  rtl?: boolean;
}

/** One line laid out: its runs, and how wide the line is. */
export interface Line {
  runs: Run[];
  width: number;
}

type Doc = InstanceType<typeof PDFDocument>;

/** What a press prints: its page size, and the title, subject and language in the file's details. */
export interface PressOptions {
  title: string;
  subject: string;
  size: { w: number; h: number };
  lang: string;
  /** whether that language is written right to left */
  rtl: boolean;
}

/** A narrow no-break space as a plain space: the Latin faces have no glyph for it, and a line set whole never breaks there. */
const plainNarrow = (text: string): string => text.replace(/ /g, ' ');

/** Where a baseline sits in a line box of `lead` for type of `size`: the capitals stand in the middle of the box. */
const baselineIn = (lead: number, size: number): number => lead / 2 + size * 0.35;

export class Press {
  readonly doc: Doc;
  /** the width of each word in each face at a size of one point */
  private readonly widths = new Map<string, number>();
  /** whether the language is written right to left */
  readonly rtl: boolean;
  /** the size of every page, in points */
  readonly size: { readonly w: number; readonly h: number };

  constructor(options: PressOptions) {
    this.rtl = options.rtl;
    this.size = options.size;
    this.doc = new PDFDocument({
      size: [this.size.w, this.size.h],
      autoFirstPage: false,
      margin: 0,
      lang: options.lang,
      info: { Title: options.title, Author: 'Hevalo', Subject: options.subject },
    });
    for (const [name, file] of Object.entries(FONTS)) this.doc.registerFont(name, file);
    for (const [name, file] of Object.entries(ARABIC_FONTS)) this.doc.registerFont(arabicFace(name as FontKey), file);
  }

  /** A new page of paper. */
  page(paper: string): void {
    this.doc.addPage();
    this.doc.save().rect(0, 0, this.size.w, this.size.h).fill(paper).restore();
  }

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
   * A line with Arabic script in it laid out by the Unicode bidirectional algorithm: right to left where it has Arabic
   * script, so a Kurmanji word inside keeps its own order. Its runs are of one script and direction, in reading order,
   * placed where they are read on paper; the spaces between words are left between runs, each as wide as a space of the
   * script before it. A no-break space is written as a plain one.
   */
  layout(said: string, type: Type): Line {
    const space = (after: string): number =>
      ARABIC.test(after.at(-1) ?? '') ? this.unit(' ', arabicFace(type.font)) * type.size * ARABIC_SCALE : this.measure(' ', type.font, type.size) + (type.tracking ?? 0);
    // the line as one string, a space between words, with each space's width; JavaScript's \s takes in the no-break spaces, so words part at any space but those
    const words = said.split(/[^\S  ]+/).filter((word) => word !== '').map((word) => word.replace(/[  ]/g, ' '));
    const gaps = new Map<number, number>();
    let text = '';
    words.forEach((word, i) => {
      if (i > 0) {
        gaps.set(text.length, space(words[i - 1]!));
        text += ' ';
      }
      text += word;
    });
    const levels = lineLevels(text);
    // the line's pieces in reading order: a space between words is a piece of its own, of its width and no text
    interface Piece {
      text: string;
      level: number;
      gap?: number;
      arabic: boolean;
      x: number;
      w: number;
    }
    const pieces: Piece[] = [];
    let arabic = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      const level = levels[i]!;
      const gap = gaps.get(i);
      if (gap !== undefined) {
        pieces.push({ text: '', level, gap, arabic: false, x: 0, w: gap });
        continue;
      }
      if (ARABIC.test(ch)) arabic = true;
      else if (LETTER.test(ch)) arabic = false;
      const last = pieces[pieces.length - 1];
      if (last && last.gap === undefined && last.level === level && last.arabic === arabic) last.text += ch;
      else pieces.push({ text: ch, level, arabic, x: 0, w: 0 });
    }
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
      p.x = x;
      if (p.gap === undefined) p.w = this.measure(p.text, type.font, type.size, type.tracking);
      x += p.w;
    }
    const runs = pieces.filter((p) => p.gap === undefined).map((p): Run => ({ text: p.text, x: p.x, w: p.w, ...(p.level % 2 === 1 ? { rtl: true } : {}) }));
    return { runs, width: x };
  }

  /** One run set at `x` on a baseline. */
  private setRun(run: Run, at: number, base: number, type: Type): void {
    const arabic = ARABIC.test(run.text);
    this.doc
      .font(arabic ? arabicFace(type.font) : type.font)
      .fontSize(arabic ? type.size * ARABIC_SCALE : type.size)
      .fillColor(type.color)
      .text(run.rtl || isComplex(run.text) ? shapedRun(run.text, run.rtl === true) : run.text, at, base, {
        lineBreak: false,
        baseline: 'alphabetic',
        // Arabic letters are joined, and spacing them out would break them apart
        characterSpacing: arabic ? 0 : (type.tracking ?? 0),
        ...(isComplex(run.text) ? { features: SHAPED } : {}),
      });
  }

  /**
   * A line's runs in the order they are drawn, each with its place among the line's runs (-1 for a space). In a language
   * written right to left, a line with right-to-left text is drawn as it stands on paper, left to right, with a space at
   * the start of each gap between words, which is how a reader copying it takes it in; any other line is drawn in its
   * runs' order.
   */
  drawOrder(line: Line, type: Type): Array<{ run: Run; index: number }> {
    const runs = line.runs.map((run, index) => ({ run, index }));
    if (!this.onPaperOrder(line)) return runs;
    const space = this.measure(' ', type.font, type.size);
    const out: Array<{ run: Run; index: number }> = [];
    runs
      .sort((a, b) => a.run.x - b.run.x)
      .forEach((drawn, i, order) => {
        const before = order[i - 1]?.run;
        const from = before ? before.x + before.w : 0;
        if (before && drawn.run.x - from >= space / 2) out.push({ run: { text: ' ', x: from, w: space }, index: -1 });
        out.push(drawn);
      });
    return out;
  }

  /** Whether a line is written as it stands on paper (`drawOrder`): a line with right-to-left text, in a language written right to left. */
  private onPaperOrder(line: Line): boolean {
    return this.rtl && line.runs.some((run) => RIGHT_TO_LEFT.test(run.text));
  }

  /**
   * What `draw` sets, as one text object. The writer opens and closes one for every run, and a reader copying text takes
   * each apart from the rest, so a line of right-to-left text is put in reading order only when it is one piece. The
   * writer turns the page over for each run; that turn is made once, before the text object opens.
   */
  private oneText(draw: () => void): void {
    const doc = this.doc;
    const add = doc.addContent.bind(doc);
    let flip: string | null = null;
    let begun = false;
    doc.addContent = ((data: string) => {
      if (data === 'q' || data === 'Q' || data === 'ET') return doc;
      if (data.endsWith(' cm')) flip ??= data;
      else if (data === 'BT') {
        // the first run opens the text, and each after it starts with no spacing between its letters, as its own would
        if (begun) return add('0 Tc');
        begun = true;
        add('q');
        if (flip) add(flip);
        return add('BT');
      } else return add(data);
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
  }

  /** One line of text that is never broken, set from its top left; `width` and `align` place it in a column. Returns its width. */
  line(said: string, x: number, y: number, type: Type, align: 'left' | 'center' | 'right' = 'left', width = 0): number {
    const text = plainNarrow(said);
    const base = y + baselineIn(type.lead, type.size);
    const indent = (w: number): number => (align === 'center' ? (width - w) / 2 : align === 'right' ? width - w : 0);
    if (!isComplex(text)) {
      const w = this.measure(text, type.font, type.size, type.tracking);
      this.setRun({ text, x: 0, w }, x + indent(w), base, type);
      return w;
    }
    const line = this.layout(text, type);
    const dx = x + indent(line.width);
    const draw = (): void => this.drawOrder(line, type).forEach(({ run }) => this.setRun(run, dx + run.x, base, type));
    if (this.onPaperOrder(line)) this.oneText(draw);
    else draw();
    return line.width;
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
