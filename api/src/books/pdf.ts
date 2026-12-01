/**
 * The book as a PDF: an illustrated A5 coursebook of the Kurmanji Road on warm paper, made on request from the course's
 * files (road-book.ts gathers them; this file sets the book in order).
 *
 * Order: cover; Hamo's letter and how to read the book; contents; the road passport with a stamp per chapter; the
 * alphabet in pictures; the people of the road; each chapter (chapter.ts); Hevalo's goodbye after the last; then the
 * answers, the numbers, months and little words, the word list and the author's note. The book's own prose is in
 * prose.ts.
 *
 * Each chapter wears one of the app's hues (pictures.ts), with a corner apple that loses a bite every few pages.
 *
 * Pages break by rule (flow.ts). The whole book is measured before anything is drawn, so the contents and each
 * chapter's opening page can give page numbers.
 *
 * Every edition is the same book: the Kurdish as the course writes it, and what is said about it in the edition's
 * language (`RoadBookOptions.words`), its pages mirrored where that language is written right to left.
 */
import {
  HUES,
  LATIN_LETTERS,
  bookAppleSvg,
  bookPostmarkSvg,
  compareLocaleOf,
  letterBirdSvg,
  likeFor,
  parseTip,
  pathLandmarkSvg,
  stampBox,
  stampShapeFor,
  stampSvg,
  BOOK_APPLE_BITES,
  type BookPose,
  type CharacterId,
  type SoundLikeness,
} from '@kurda/shared';
import { chapterSheets, genderText } from './chapter.js';
import { keepList, paginate } from './flow.js';
import { LEAST, STAMP, T, VIOLET, appleArt, castArt, display, displayItalic, drawPicture, drawStamp, furnish, heavy, hueOf, label, runSheets, squareArt, type Block, type Places, type Sheet } from './page.js';
import { chapterHue, pictureForName, pictureForWord, type BookPicture } from './pictures.js';
import { AUTHOR, FRIENDS, LETTER } from './prose.js';
import { NO_EXTRAS, chapterWords, roadBookAlphabet, roadBookWordList, type BookChapter, type BookExtras, type BookName, type BookPair, type BookWord } from './road-book.js';
import { INK, PAGE, Press, TEXT, blend, type Line, type Span, type Type } from './sheet.js';
import { ENGLISH, markedSpans, markedText, type BookStringName, type Wording } from './wording.js';

/** How many chapters the whole road has: a book of fewer is a book still growing, and says so on its last page. */
const ROAD_CHAPTERS = 12;

export interface RoadBookOptions {
  chapters: readonly BookChapter[];
  /** everyone the chapters speak of, in the plan's words (`roadBookCast`) */
  people?: readonly BookName[];
  /** the address printed on the cover and the last page */
  site?: string;
  /** the edition's language: English where not given */
  words?: Wording;
  /** what the reference page before the word list holds: none where not given */
  extras?: BookExtras;
}

/** A line of the plan's that this book teaches, with its meaning, or null when these chapters do not have it. */
function taught(chapters: readonly BookChapter[], ku: string): BookWord | null {
  for (const c of chapters) for (const w of chapterWords(c)) if (w.ku === ku) return w;
  return null;
}

// ───────────────────────────────────────────────────────────── the cover

function coverSheet(press: Press, chapters: readonly BookChapter[], site: string): Sheet {
  const words = press.words;
  return {
    furniture: null,
    // the cover is one picture with its Kurdish title, and stands the same way round in every edition
    draw: (): void => press.upright(0, PAGE.w, () => drawCover(press, chapters, site, words)),
  };
}

function drawCover(press: Press, chapters: readonly BookChapter[], site: string, words: Wording): void {
  const doc = press.doc;
  // the hill the three of them stand on, in the app's own violet
  doc.save().ellipse(PAGE.w / 2 + 30, PAGE.h + 150, 420, 340).fill(VIOLET.wash).restore();
  doc.save().ellipse(PAGE.w / 2 - 60, PAGE.h + 196, 400, 330).fill(VIOLET.tint).restore();
  press.line(words.caps('bookLabel'), TEXT.x, 46, label(VIOLET.deep, 7.4));
  const title = heavy(41, INK.ink);
  press.line('Rêya', TEXT.x, 62, title);
  press.line('Kurmancî', TEXT.x, 62 + 43, title);
  const subtitle = words.say('subtitle');
  press.line(subtitle, TEXT.x, 158, press.fit(subtitle, 226, displayItalic(15.5, VIOLET.deep), 0.7));
  const about = press.para(words.say('coverAbout'), 168, { ...T.body, color: INK.soft }, 4);
  press.set(about.lines, TEXT.x, 185, { ...T.body, color: INK.soft });

  // the stamp a letter from Sêvan would carry, a little askew, its postmark, and the bird that brought it
  const first = chapters[0]?.number ?? 1;
  const k = 1.02;
  const [sx, sy] = [274, 50];
  doc.save();
  doc.rotate(6, { origin: [sx + 50 * k, sy + 63 * k] });
  // on paper a stamp's light is a faint halo: the shelf's glow, made for a screen, prints as a heavy coloured blur
  const box = stampBox(STAMP.w, STAMP.h, 0.2);
  const paper = press.art('stamp|cover', box.width, box.height, () => stampSvg({ width: STAMP.w, height: STAMP.h, paper: VIOLET.tint, glow: VIOLET.base, strength: 0.2, edge: VIOLET.base, ...stampShapeFor(STAMP.w) }));
  press.place(paper, sx - box.inset * k, sy - box.inset * k, box.width * k);
  // the deer in the stamp's picture window, which his chest runs out of at the foot, as a portrait on a stamp does, rather than ending in a cut
  const deer = castArt(press, 'hevalo', 'caught');
  const win = { x: sx + 9 * k, y: sy + 9 * k, w: 82 * k, h: 86 * k };
  const dw = 80 * k;
  press.box(win.x, win.y, win.w, win.h, 4 * k, VIOLET.wash);
  press.within(win.x, win.y, win.w, win.h, 4 * k, () => press.place(deer, sx + 50 * k - dw / 2, win.y + win.h + 4 * k - (dw * deer.h) / deer.w, dw));
  press.line('SÊVAN', sx, sy + 102 * k, label(VIOLET.deep, 8.4), 'center', STAMP.w * k);
  doc.restore();
  press.place(squareArt(press, `postmark|${chapterHue(first)}`, () => bookPostmarkSvg({ ink: HUES.light[chapterHue(first)].deep })), 226, 24, 88, { turn: -12 });
  press.place(squareArt(press, 'bird|letter', () => letterBirdSvg({ bird: 2, pose: 'wings-up', letter: true })), 196, 196, 68);

  // the three friends a few steps in front of the blue gate: the gate stands further up the hill and larger, so a door is a door beside them
  const ground = 502;
  press.place(squareArt(press, 'landmark|gate|orchard', () => pathLandmarkSvg({ landmark: 'gate', ground: 'orchard' })), 132, ground - 300, 300);
  const stand = (who: CharacterId, pose: string, x: number, h: number, forward = 0): void => {
    const art = castArt(press, who, pose, 'full');
    press.place(art, x, ground + forward - h, (h * art.w) / art.h);
  };
  stand('xezo', 'smiling', 40, 160, 6);
  stand('hamo', 'proud', 108, 190, 8);
  // the deer a step nearer than the gate, so its tree is behind his antlers and not round his shoulders
  stand('hevalo', 'caught', 346, 130, 22);

  const span =
    chapters.length === 0
      ? ''
      : chapters.length === 1
        ? words.say('coverChapter', { n: chapters[0]!.number, title: chapters[0]!.titleKu })
        : words.say('coverChapters', { from: chapters[0]!.number, to: chapters.at(-1)!.number });
  const pill = display(10.5, VIOLET.deep);
  const w = press.measure(span, pill.font, pill.size) + 28;
  press.box((PAGE.w - w) / 2, 526, w, 22, 11, INK.card);
  press.line(span, (PAGE.w - w) / 2, 526 + 11 - pill.lead / 2, pill, 'center', w);
  press.line(site, TEXT.x, 557, { ...T.tiny, color: VIOLET.deep }, 'center', TEXT.w);
}

// ───────────────────────────────────────────────────────────── a letter from Hamo

const HOW: ReadonlyArray<readonly [BookPicture | 'bubble' | 'words' | 'pairs', BookStringName]> = [
  [{ kind: 'cast', who: 'hevalo', pose: 'curious' }, 'howScene'],
  ['bubble', 'howBubble'],
  ['words', 'howWords'],
  ['pairs', 'howPairs'],
  [{ kind: 'spot', spot: 'notebook' }, 'howEnd'],
];

/** How far the letter page's type may shrink, a step at a time, for a language that takes more room than English. */
const LETTER_STEPS = [1, 0.96, 0.92, 0.88, 0.84] as const;

/** How far down the letter page its notes may run: to just above the page's number, as the English does. */
const LETTER_ROOM = PAGE.h - TEXT.top - 28;

function letterSheet(press: Press, chapters: readonly BookChapter[]): Sheet {
  const hello = taught(chapters, 'silav');
  const welcome = taught(chapters, 'Bi xêr hatî!');
  const words = press.words;
  const paragraphs = LETTER.map((p) => markedSpans(words.text(markedText(p))));
  const notes = HOW.map(([icon, name]) => [icon, words.say(name)] as const);
  // the letter and the notes share one page: in a language that runs longer, their type is a little smaller
  const sized = (k: number): { letter: Type; note: Type; height: number } => {
    const letter: Type = { ...T.body, size: 10 * k, lead: 13.8 * k };
    const note: Type = { ...T.note, size: T.note.size * k, lead: T.note.lead * k };
    const height =
      97 +
      paragraphs.reduce((h, p) => h + press.para(p, TEXT.w, letter).height + 6.5, 0) +
      56 +
      notes.reduce((h, [, text]) => h + Math.max(28, press.para(text, TEXT.w - 44, note).height) + 5, 0);
    return { letter, note, height };
  };
  const type = LETTER_STEPS.map(sized).find((t) => t.height <= LETTER_ROOM) ?? sized(LETTER_STEPS.at(-1)!);
  return {
    furniture: { chapter: null, section: words.say('letterSection'), bites: null, plain: true },
    draw: (): void => {
      let y = TEXT.top + 6;
      press.disc(TEXT.x + TEXT.w - 44, y + 44, 44, VIOLET.wash);
      press.within(TEXT.x + TEXT.w - 88, y, 88, 88, 44, () => press.place(castArt(press, 'hamo', 'proud'), TEXT.x + TEXT.w - 85, y + 8, 84));
      press.line(hello ? 'Silav!' : words.say('hello'), TEXT.x, y + 14, heavy(31, INK.ink));
      if (welcome) {
        const w = press.line(welcome.ku, TEXT.x, y + 53, displayItalic(13.5, VIOLET.deep));
        press.line(words.say('welcome'), TEXT.x + w + 8, y + 57, T.english);
      }
      // the letter and how to read the book share one page, so the letter runs close under its greeting
      y += 97;
      const letter = type.letter;
      for (const p of paragraphs) {
        const para = press.para(p, TEXT.w, letter);
        press.set(para.lines, TEXT.x, y, letter);
        y += para.height + 6.5;
      }
      press.line(words.name('Hamo'), TEXT.x, y, displayItalic(18, VIOLET.deep), 'right', TEXT.w - 6);
      y += 36;

      press.line(words.caps('howTo'), TEXT.x, y, label(VIOLET.deep));
      press.rule(TEXT.x, y + 12.5, TEXT.w, VIOLET.wash, 0.9);
      y += 20;
      for (const [icon, text] of notes) {
        const para = press.para(text, TEXT.w - 44, type.note);
        const h = Math.max(28, para.height);
        const [ix, iy] = [TEXT.x + 2, y + (h - 28) / 2];
        if (icon === 'bubble') {
          press.bubble(ix + 2, iy + 5, 26, 16, VIOLET.wash, { side: 'left', at: 9 });
          press.rule(ix + 8, iy + 11, 14, VIOLET.deep, 1.1);
          press.rule(ix + 8, iy + 15.5, 9, VIOLET.deep, 1.1);
        } else if (icon === 'words') {
          press.box(ix, iy + 3, 28, 22, 6, VIOLET.wash);
          press.line(genderText(words, 'm'), ix + 4.5, iy + 8.5, { font: 'bold', size: 8, color: VIOLET.deep, lead: 11 });
          press.line(genderText(words, 'f'), ix + 18, iy + 8.5, { font: 'bold', size: 8, color: VIOLET.deep, lead: 11 });
        } else if (icon === 'pairs') {
          press.box(ix, iy + 4, 13, 20, 3, INK.ink);
          press.box(ix + 15, iy + 4, 13, 20, 3, VIOLET.wash);
        } else drawPicture(press, icon, ix, iy, 28, VIOLET);
        press.set(para.lines, TEXT.x + 42, y + (h - para.height) / 2, type.note);
        y += h + 5;
      }
    },
  };
}

// ───────────────────────────────────────────────────────────── the contents

function contentsSheet(press: Press, chapters: readonly BookChapter[], places: Places): Sheet {
  const words = press.words;
  return {
    furniture: { chapter: null, section: words.say('contentsSection'), bites: null, plain: true },
    draw: (): void => {
      let y = TEXT.top + 2;
      press.line(words.say('contents'), TEXT.x, y, display(22));
      y += 38;
      const number = display(9, INK.ink);
      const entry = (text: string, x: number, at: number, page: number | undefined, after = 0): void => {
        const w = after > 0 ? after : press.line(text, x, at, { ...T.body, font: 'semi' });
        const pw = page === undefined ? 0 : press.measure(String(page), number.font, number.size);
        if (page !== undefined) press.line(String(page), TEXT.x, at + 1, number, 'right', TEXT.w);
        press.dots(x + w + 6, at + 9.6, TEXT.x + TEXT.w - pw - 6 - (x + w + 6), INK.line);
      };
      const front = [['passport', 'passport'], ['alphabet', 'alphabet'], ['people', 'people']] as const;
      const back = ([['answers', 'answers'], ['reference', 'reference'], ['wordList', 'words'], ['author', 'author']] as const).filter(([, key]) => places.has(key));
      // with few chapters there is room to name each one's parts under it at leisure
      const roomy = chapters.length <= 8;
      const parts = chapters.map((c) => press.para(c.parts.map((p) => p.titleKu).join('\u00a0·\u2003'), TEXT.w - 24, T.tiny, roomy ? 2 : 1));
      // a book with more pages to list than the page was set for draws its entries a little closer together
      const need = 38 + (front.length + back.length) * 15.5 + 14 + parts.reduce((h, para) => h + 16.5 + para.height + (roomy ? 10 : 4.6), 0);
      const squeeze = Math.max(0, need - (TEXT.room - 4)) / (front.length + back.length + chapters.length);
      const step = 15.5 - squeeze;
      for (const [name, key] of front) {
        entry(words.say(name), TEXT.x, y, places.get(key));
        y += step;
      }
      y += 8;
      for (const [i, c] of chapters.entries()) {
        const hue = hueOf(c);
        press.disc(TEXT.x + 8, y + 8, 8, hue.wash);
        press.line(String(c.number), TEXT.x, y + 2.6, { font: 'bold', size: 8, color: hue.deep, lead: 10.8 }, 'center', 16);
        const w = press.line(c.titleKu, TEXT.x + 24, y + 1, display(11.2, INK.ink));
        const ew = press.line(c.titleEn, TEXT.x + 24 + w + 7, y + 3.4, press.fit(c.titleEn, TEXT.w - 24 - w - 7 - 30, T.english));
        entry('', TEXT.x + 24, y + 2, places.get(`${c.number}:opener`), w + 7 + ew);
        y += 16.5;
        const para = parts[i]!;
        press.set(para.lines, TEXT.x + 24, y, T.tiny);
        y += para.height + (roomy ? 10 : 4.6) - squeeze;
      }
      y += 6;
      for (const [name, key] of back) {
        entry(words.say(name), TEXT.x, y, places.get(key));
        y += step;
      }
    },
  };
}

// ───────────────────────────────────────────────────────────── the passport

function passportSheet(press: Press, chapters: readonly BookChapter[], places: Places): Sheet {
  const have = new Map(chapters.map((c) => [c.number, c]));
  const words = press.words;
  return {
    furniture: { chapter: null, section: words.say('passport'), bites: null, plain: true },
    draw: (): void => {
      let y = TEXT.top + 2;
      press.place(squareArt(press, 'bird|hello', () => letterBirdSvg({ bird: 2, pose: 'hello' })), TEXT.x + TEXT.w - 52, y - 10, 56);
      press.line(words.say('passport'), TEXT.x, y, press.fit(words.say('passport'), TEXT.w - 60, display(22)));
      y += 33;
      const intro = press.para(words.say('passportAbout'), TEXT.w - 62, T.body);
      press.set(intro.lines, TEXT.x, y, T.body);
      y += intro.height + 16;
      const cols = 4;
      const w = 72;
      const h = (w * STAMP.h) / STAMP.w;
      const cell = TEXT.w / cols;
      const rowH = (TEXT.top + TEXT.room - y - 4) / 3;
      for (let n = 1; n <= 12; n++) {
        const [col, row] = [(n - 1) % cols, Math.floor((n - 1) / cols)];
        const x = TEXT.x + col * cell + (cell - w) / 2;
        const top = y + row * rowH;
        const chapter = have.get(n);
        drawStamp(press, x, top, w, chapter ?? n);
        const hue = HUES.light[chapterHue(n)];
        // the ring the reader's own postmark goes in, over the stamp's corner; under the stamp where the chapter is, and a line for the date
        press.ring(x + w - 5, top + 7, 11.5, chapter ? hue.deep : '#b9ad96', 0.8, 1.6);
        const page = chapter ? places.get(`${n}:opener`) : undefined;
        const under = chapter ? (page === undefined ? '' : words.say('passportPage', { page })) : words.say('passportLater');
        press.line(under, x - 10, top + h + 5, press.fit(under, cell - 4, { ...T.tiny, color: chapter ? hue.deep : INK.soft }), 'center', w + 20);
        press.dots(x + 4, top + h + 26, w - 8, chapter ? hue.base : INK.line);
      }
    },
  };
}

// ───────────────────────────────────────────────────────────── a word's meaning, short

/**
 * A word's meaning shortened to what `fits` allows, only at its joints: first a trailing bracketed note, then the last
 * clause after a semicolon, then after a comma. Never cut mid-clause or left empty; an opening bracket ("(not) at all")
 * is part of the meaning.
 */
export function glossFor(en: string, fits: (text: string) => boolean): string {
  let text = en.trim();
  for (let cut = shortened(text); !fits(text) && cut !== null; cut = shortened(text)) text = cut;
  return text;
}

/** A meaning one step shorter at a joint: without a closing note in brackets, or else without its last clause after a semicolon or a comma outside brackets (Latin or Arabic); null where it has no joint left. */
function shortened(text: string): string | null {
  const note = /^(.*[^\s(])\s*\([^()]*\)$/.exec(text);
  if (note) return note[1]!;
  for (const mark of [';', '؛', ',', '،']) {
    let depth = 0;
    for (let i = text.length - 1; i > 0; i--) {
      const ch = text[i];
      if (ch === ')') depth += 1;
      else if (ch === '(') depth -= 1;
      else if (ch === mark && depth === 0) return text.slice(0, i).trim();
    }
  }
  return null;
}

// ───────────────────────────────────────────────────────────── the alphabet

/**
 * What a letter's sound is like for the reader: a word of their own language with the sound in it, or a few words on how
 * to make it; for a reader of Soranî, the letter Soranî writes the sound with.
 */
function likeness(words: Wording, letter: string): SoundLikeness | null {
  if (words.lang === 'ckb') {
    const sorani = LATIN_LETTERS.find((l) => l.id === letter)?.sorani;
    return sorani ? { before: '', sound: sorani, after: '' } : null;
  }
  return compareLocaleOf(words.lang) ? likeFor(letter, words.lang) : null;
}

function alphabetSheets(press: Press, chapters: readonly BookChapter[]): Sheet[] {
  // a letter is best shown by a thing that can be drawn: a word with a picture of its own before a number or a colour
  const drawn = roadBookAlphabet(chapters, (w) => pictureForWord(w)?.kind === 'word');
  const any = roadBookAlphabet(chapters, (w) => pictureForWord(w) !== null);
  const letters = drawn.map((l, i) => (l.word && pictureForWord(l.word) ? l : any[i]!));
  const words = press.words;
  const intro = press.para(markedSpans(words.say('alphabetAbout')), TEXT.w, T.body);
  const cols = 3;
  const rows = [5, 6];
  const head = 35 + intro.height + 14;
  // the cells are as tall as lets the two pages hold them all: five rows under the introduction, six on the page after
  const cell = { w: TEXT.w / cols, h: Math.min(86, (TEXT.room - head) / rows[0]!, TEXT.room / rows[1]!) };
  const hintType: Type = { ...T.tiny, size: 7, lead: 8.9 };
  const drawCell = (index: number, x: number, y: number): void => {
    const l = letters[index]!;
    const inner = cell.w - 18;
    press.box(x + 2, y, cell.w - 4, cell.h - 6, 9, index % 2 === 0 ? VIOLET.tint : INK.card);
    press.line(`${l.upper}${l.id}`, x + 9, y + 5, heavy(25, VIOLET.deep));
    const like = likeness(words, l.id);
    if (like) {
      // a sound the reader's language has no word for is described instead, and a description needs no "as in" before it
      const plain = !like.sound || like.before.length > 8;
      const said: Span[] = [
        { text: plain ? like.before : `${words.say('asIn')} ${like.before}` },
        ...(like.sound ? [{ text: like.sound, font: 'bold' as const, color: VIOLET.deep }, { text: like.after }] : []),
      ];
      const hint = press.para(said, inner, hintType, 3);
      press.set(hint.lines, x + 9, y + 49.5, hintType);
    }
    if (!l.word) return;
    const picture = pictureForWord(l.word);
    if (picture) drawPicture(press, picture, x + cell.w - 47, y + 3, 36, VIOLET);
    // the word with its letter marked in the app's violet, and what it means after it; the word reads left to right in every edition
    const at = l.at;
    const pieces = [[l.word.ku.slice(0, at), INK.ink], [l.word.ku.slice(at, at + l.id.length), INK.violet], [l.word.ku.slice(at + l.id.length), INK.ink]] as const;
    const wordW = pieces.reduce((w, [text]) => w + (text === '' ? 0 : press.measure(text, T.word.font, T.word.size)), 0);
    let wx = x + 9;
    press.upright(x + 9, wordW, () => {
      for (const [text, color] of pieces) if (text !== '') wx += press.line(text, wx, y + 36, { ...T.word, color });
    });
    // its meaning shortened to what fits the line, at a clause, and never cut off in the middle
    const room = x + 9 + inner - wx - 5;
    const gloss = press.wrap(glossFor(l.word.en, (text) => press.measure(text, T.gloss.font, T.gloss.size) <= room), room, T.gloss, 1);
    press.set(gloss, wx + 5, y + 37.6, T.gloss);
  };
  const sheets: Sheet[] = [];
  let from = 0;
  rows.forEach((count, pageIndex) => {
    const start = from;
    const end = Math.min(letters.length, from + count * cols);
    from = end;
    sheets.push({
      furniture: { chapter: null, section: words.say('alphabet'), bites: null, plain: pageIndex === 0 },
      draw: (): void => {
        let y = TEXT.top;
        if (pageIndex === 0) {
          press.line(words.say('alphabet'), TEXT.x, y + 2, display(22));
          press.set(intro.lines, TEXT.x, y + 35, T.body);
          y += head;
        }
        for (let i = start; i < end; i++) drawCell(i, TEXT.x + ((i - start) % cols) * cell.w, y + Math.floor((i - start) / cols) * cell.h);
        const rest = end - start;
        if (pageIndex === 1 && rest % cols !== 0) {
          // the cells the alphabet leaves over are Hevalo's
          const [x, top] = [TEXT.x + (rest % cols) * cell.w, y + Math.floor(rest / cols) * cell.h];
          const free = (cols - (rest % cols)) * cell.w;
          // his portrait in a round of the book's violet, as the people of the road have theirs, so his tilted head is not cut at the ear
          const r = Math.min(33, (cell.h - 6) / 2);
          const [cx, cy] = [x + free - r - 8, top + (cell.h - 6) / 2];
          press.disc(cx, cy, r, VIOLET.wash);
          press.within(cx - r, cy - r, r * 2, r * 2, r, () => press.place(castArt(press, 'hevalo', 'curious'), cx - r + 3, cy - r + 7, r * 2 - 6));
          const aside = press.para(words.say('alphabetAside'), free - r * 2 - 30, T.caption);
          press.set(aside.lines, x + 10, top + (cell.h - 6 - aside.height) / 2, T.caption);
        }
      },
    });
  });
  return sheets;
}

// ───────────────────────────────────────────────────────────── the people of the road

/**
 * Bust width of each friend in an 80-point round portrait (Xezo slightly smaller so her hair and chin fit). Each bust
 * stands on the round's foot and runs out of it, so it never ends in a cut.
 */
const PORTRAIT: Readonly<Record<CharacterId, number>> = { hamo: 76, hevalo: 76, xezo: 68 };

function peopleSheets(press: Press, people: readonly BookName[]): Sheet[] {
  const named = new Set(people.map((p) => p.name));
  const words = press.words;
  const friends: Array<[CharacterId, string, string, BookPose]> = [
    ['hamo', 'Hamo', words.text(FRIENDS.hamo), 'proud'],
    ['hevalo', 'Hevalo', words.text(FRIENDS.hevalo), 'caught'],
    ['xezo', 'Xezo', words.text(FRIENDS.xezo), 'smiling'],
  ];
  // a book that has not met Xezo yet does not introduce her
  const shown = friends.filter(([id, name]) => id !== 'xezo' || named.has(name) || people.length === 0);
  const others = people.filter((p) => !friends.some(([, name]) => name === p.name));
  const blocks: Block[] = [{ height: 30, gap: 0, keep: true, draw: (y) => void press.line(words.say('people'), TEXT.x, y + 2, display(22)) }];
  shown.forEach(([id, name, about, pose], i) => {
    const text = press.para(about, TEXT.w - 94, T.body);
    const height = Math.max(80, text.height + 24);
    blocks.push({
      height,
      gap: 14,
      draw: (y) => {
        const x = i % 2 === 0 ? TEXT.x : TEXT.x + TEXT.w - 80;
        press.disc(x + 40, y + 40, 40, VIOLET.wash);
        const bust = castArt(press, id, pose);
        const bw = PORTRAIT[id];
        press.within(x, y, 80, 80, 40, () => press.place(bust, x + (80 - bw) / 2, Math.min(y + 8, y + 82 - (bw * bust.h) / bust.w), bw));
        const tx = i % 2 === 0 ? TEXT.x + 94 : TEXT.x;
        press.line(words.name(name), tx, y, display(15));
        press.set(text.lines, tx, y + 21, T.body);
      },
    });
  });
  if (others.length > 0) {
    blocks.push({
      height: 14,
      gap: 20,
      keep: true,
      draw: (y) => {
        const w = press.line(words.caps('alongTheWay'), TEXT.x, y, label(VIOLET.deep));
        if (TEXT.w - w - 8 > 12) press.rule(TEXT.x + w + 8, y + 5, TEXT.w - w - 8, VIOLET.wash, 0.9);
      },
    });
    // two to a row, each by a round with what they are known by, large enough that the page they run on to is a page of people and not a list
    const cols = 2;
    const cw = (TEXT.w - 14) / cols;
    const r = 25;
    const about: Type = { ...T.gloss, size: 9, lead: 11 };
    const cells = others.map((p) => {
      const picture = pictureForName(p.name);
      const text = press.para(p.en, cw - r * 2 - 12, about, 3);
      return { p, picture, text, height: Math.max(r * 2 + 4, 17 + text.height) };
    });
    const rows: Block[] = [];
    for (let i = 0; i < cells.length; i += cols) {
      const row = cells.slice(i, i + cols);
      rows.push({
        height: Math.max(...row.map((c) => c.height)),
        gap: i === 0 ? 12 : 10,
        draw: (y) => {
          row.forEach((c, k) => {
            const x = TEXT.x + k * (cw + 14);
            press.disc(x + r, y + r, r, VIOLET.tint);
            // a person's cut-paper bust fills the round; an animal sits inside it
            if (c.picture?.kind === 'silhouette') press.within(x, y, r * 2, r * 2, r, () => drawPicture(press, c.picture!, x, y, r * 2, VIOLET));
            else if (c.picture) drawPicture(press, c.picture, x + 4, y + 4, r * 2 - 8, VIOLET);
            else press.line([...words.name(c.p.name)][0] ?? '', x, y + r - 9, display(18, VIOLET.deep), 'center', r * 2);
            const tx = x + r * 2 + 12;
            const top = y + Math.max(0, (r * 2 - 15 - c.text.height) / 2);
            press.line(words.name(c.p.name), tx, top, { ...T.word, size: 10.4 });
            press.set(c.text.lines, tx, top + 15, about);
          });
        },
      });
    }
    blocks.push(...keepList(rows));
  }
  return runSheets(press, blocks, (index) => ({ chapter: null, section: words.say('people'), bites: null, plain: index === 0 }));
}

// ───────────────────────────────────────────────────────────── the end of the road

/** Hevalo's last words on the road, as the last chapter's tip has him say them: the whole road in one sentence. */
const LAST_WORDS = 'Tu hatî, tu kurdî fêr bûyî, tu yê vegerî, û tu yê dîsa bêyî!';

/** Hevalo's last words and what they mean in the edition's language, from the last chapter's tip, when the book has that chapter. */
export function lastWords(chapters: readonly BookChapter[]): BookPair | null {
  for (const p of chapters.find((c) => c.number === ROAD_CHAPTERS)?.parts ?? []) {
    for (const card of parseTip(p.grammarMd) ?? []) {
      if (card.who !== 'hevalo') continue;
      const example = card.examples.find((e) => e.kurdish.map((s) => s.text).join('').trim() === LAST_WORDS);
      if (example) return { ku: LAST_WORDS, en: example.meaning.map((s) => s.text).join('').trim() };
    }
  }
  return null;
}

/**
 * The page after the last chapter: Hevalo at the blue gate the road began at, saying the whole road in one sentence,
 * what it means, and the book's goodbye.
 */
function closingSheet(press: Press, last: BookPair): Sheet {
  const words = press.words;
  return {
    furniture: null,
    draw: (): void => {
      const doc = press.doc;
      // the hill everyone stood on at the start, in the app's own violet
      doc.save().ellipse(PAGE.w / 2 - 40, PAGE.h + 170, 430, 330).fill(VIOLET.wash).restore();
      doc.save().ellipse(PAGE.w / 2 + 90, PAGE.h + 214, 400, 320).fill(VIOLET.tint).restore();
      const ground = PAGE.h - 56;
      const shade = blend(VIOLET.wash, VIOLET.deep, 0.16);
      press.place(squareArt(press, 'landmark|gate|orchard', () => pathLandmarkSvg({ landmark: 'gate', ground: 'orchard' })), TEXT.x - 16, ground - 268, 268);
      const deer = castArt(press, 'hevalo', 'pleased', 'full');
      const dh = 212;
      const dw = (dh * deer.w) / deer.h;
      const dx = TEXT.x + TEXT.w - dw + 2;
      doc.save().ellipse(dx + dw * 0.56, ground + 2, dw * 0.44, 3.4).fill(shade).restore();
      press.place(deer, dx, ground - dh + 4, dw);
      press.place(appleArt(press, 0), dx - 22, ground - 20, 24);

      // his words in a bubble that points down at him, what they mean, and the book's own goodbye under them
      const say = display(18, INK.ink);
      const line = press.para(last.ku, TEXT.w - 56, say, 3, true);
      const bw = Math.max(...line.lines.map((l) => l.width)) + 36;
      const bh = line.height + 22;
      const bx = TEXT.x + (TEXT.w - bw) / 2;
      let y = 92;
      press.bubble(bx, y, bw, bh, VIOLET.wash, { side: 'down', at: Math.max(20, Math.min(bw - 20, dx + dw / 2 - bx)) }, 14);
      press.set(line.lines, bx + 18, y + 11, say, 'center', bw - 36);
      y += bh + 18;
      const means = displayItalic(13, VIOLET.deep);
      const meaning = press.para(last.en, TEXT.w - 40, means, 3);
      press.set(meaning.lines, TEXT.x + 20, y, means, 'center', TEXT.w - 40);
      y += meaning.height + 20;
      const type: Type = { ...T.body, size: 11, lead: 15, color: INK.soft };
      const goodbye = press.para(words.say('closing'), TEXT.w - 70, type);
      press.set(goodbye.lines, TEXT.x + 35, y, type, 'center', TEXT.w - 70);
    },
  };
}

// ───────────────────────────────────────────────────────────── the answers

/** The answers, chapter by chapter, as a run of blocks. */
function answerBlocks(press: Press, chapters: readonly BookChapter[]): Block[] {
  const words = press.words;
  const blocks: Block[] = [
    {
      height: 58,
      gap: 0,
      keep: true,
      anchor: 'answers',
      section: words.say('answers'),
      draw: (y) => {
        press.line(words.say('answers'), TEXT.x, y + 2, display(22));
        const first = words.say('answersFirst');
        press.line(first, TEXT.x, y + 31, press.fit(first, TEXT.w, T.english));
        // the key to the conversations' answers, which are named by the lesson they close
        const key = words.say('answersKey');
        press.line(key, TEXT.x, y + 43, press.fit(key, TEXT.w, T.english));
      },
    },
  ];
  const type: Type = { ...T.note, size: 9.2, lead: 12.2 };
  // items an en space apart, and never broken from their number
  const apart = '\u2002';
  const option = (a: number): string => words.letter('optionLetters', a);
  const letters = (answers: readonly number[]): string => answers.map((a, i) => `${i + 1}${option(a)}`).join(apart);
  // the rows' names in the book's own column, or in one wide enough for the longest of them, with room after it
  const rowLabel = label(INK.ink);
  const names = (['answersTalks', 'hamosStory', 'answersJoin', 'answersGaps', 'answersSay', 'answersInto', 'answersPictures', 'answersAlone'] as const).map((n) => words.caps(n));
  const widest = Math.max(...names.map((n) => press.measure(n, rowLabel.font, rowLabel.size, rowLabel.tracking)));
  // a clear space between the longest name and its answers, however long the edition's names run
  const column = Math.max(84, widest + 10);
  for (const c of chapters) {
    const hue = hueOf(c);
    blocks.push({
      height: 18,
      gap: 15,
      keep: true,
      draw: (y) => {
        press.disc(TEXT.x + 8, y + 9, 8, hue.wash);
        press.line(String(c.number), TEXT.x, y + 3.6, { font: 'bold', size: 8, color: hue.deep, lead: 10.8 }, 'center', 16);
        press.line(c.titleKu, TEXT.x + 23, y + 1.4, display(11.6));
      },
    });
    const rows: Array<[string, Span[]]> = [];
    const talks = c.parts.flatMap((p) => p.lessons.filter((l) => l.dialogue?.question).map((l) => `${p.position}.${l.position}\u00a0${option(l.dialogue!.question!.answer)}`));
    if (talks.length > 0) rows.push([words.caps('answersTalks'), [{ text: talks.join(apart) }]]);
    if (c.tale && c.tale.questions.length > 0) rows.push([words.caps('hamosStory'), [{ text: letters(c.tale.questions.map((q) => q.answer)) }]]);
    const pr = c.practice;
    // each answer held to its number by a no-break space, so a number never ends a line without its answer
    const kurdish = (list: readonly string[]): Span[] =>
      list.flatMap((text, i): Span[] => [...(i > 0 ? [{ text: apart }] : []), { text: `${i + 1}`, font: 'bold', color: hue.deep }, { text: `\u00a0${text}`, font: 'semi' }]);
    if (pr.match.length >= 4) {
      rows.push([words.caps('answersJoin'), pr.match.flatMap((m, i): Span[] => [...(i > 0 ? [{ text: '\u00a0·\u2002', font: 'italic' as const, color: INK.soft }] : []), { text: m.ku, font: 'semi' }, { text: `\u00a0${m.en}`, font: 'italic', color: INK.meaning }])]);
    }
    if (pr.gaps.length > 0) rows.push([words.caps('answersGaps'), kurdish(pr.gaps.map((g) => g.answer))]);
    // what you might say is one answer of many: the reader's own country, name or age is as right
    if (pr.replies.length > 0) {
      rows.push([words.caps('answersSay'), [{ text: words.say('answersExample'), font: 'italic', color: INK.soft }, { text: apart }, ...kurdish(pr.replies.map((r) => r.answer))]]);
    }
    if (pr.toKurdish.length > 0) rows.push([words.caps('answersInto'), kurdish(pr.toKurdish.map((t) => t.ku))]);
    if (pr.pictures.length >= 3) rows.push([words.caps('answersPictures'), kurdish(pr.pictures.map((p) => p.ku))]);
    // the lines read with no English beside them, with what each means
    if (pr.alone.length > 0) {
      rows.push([
        words.caps('answersAlone'),
        pr.alone.flatMap((l, i): Span[] => [...(i > 0 ? [{ text: apart }] : []), { text: `${i + 1}`, font: 'bold', color: hue.deep }, { text: `\u00a0${l.en}`, font: 'italic', color: INK.meaning }]),
      ]);
    }
    const made: Block[] = rows.map(([name, spans], i) => {
      const para = press.para(spans, TEXT.w - column, type);
      return {
        height: para.height,
        gap: i === 0 ? 5 : 4,
        draw: (y: number) => {
          press.line(name, TEXT.x, y + 2.2, label(hue.deep));
          press.set(para.lines, TEXT.x + column, y, type);
        },
      };
    });
    blocks.push(...keepList(made));
  }
  return blocks;
}

// ───────────────────────────────────────────────────────────── numbers, months and little words

/** A label in small capitals with a hairline running on from it, over one of the reference page's lists. */
function referenceLabel(press: Press, text: string): Block {
  return {
    height: 13,
    gap: 16,
    keep: true,
    draw: (y) => {
      const w = press.line(text, TEXT.x, y + 2.6, label(VIOLET.deep));
      if (TEXT.w - w - 8 > 12) press.rule(TEXT.x + w + 8, y + 7.4, TEXT.w - w - 8, VIOLET.wash, 0.9);
    },
  };
}

/**
 * The reference page: the numbers as a table, the twelve months as a calendar, and the little words in a box of their
 * own with Hevalo, each list whole on its page. Each meaning is the edition's own; the Kurdish is the file's.
 */
function referenceBlocks(press: Press, extras: BookExtras): Block[] {
  const words = press.words;
  if (extras.numbers.length + extras.months.length + extras.littleWords.length === 0) return [];
  const blocks: Block[] = [
    {
      height: 30,
      gap: 30,
      keep: true,
      section: words.say('reference'),
      anchor: 'reference',
      draw: (y) => void press.line(words.say('reference'), TEXT.x, y + 2, press.fit(words.say('reference'), TEXT.w, display(22))),
    },
  ];
  const pad = 12;
  const inner = TEXT.w - pad * 2;
  if (extras.numbers.length > 0) {
    // the figures in a column of their own, flush right, so the words after them line up; read down each column
    const figure: Type = { font: 'bold', size: T.kurdish.size * 0.92, color: VIOLET.deep, lead: T.kurdish.lead };
    const figureW = Math.max(...extras.numbers.map((x) => press.measure(String(x.n), figure.font, figure.size)));
    const widest = Math.max(...extras.numbers.map((x) => press.measure(x.ku, T.kurdish.font, T.kurdish.size)));
    let cols = 4;
    while (cols > 2 && figureW + 7 + widest > (inner - (cols - 1) * 10) / cols) cols -= 1;
    const cw = (inner - (cols - 1) * 10) / cols;
    const rows = Math.ceil(extras.numbers.length / cols);
    const row = T.kurdish.lead + 3;
    const note = press.para(markedSpans(words.say('numbersAbout')), inner, T.caption);
    const height = pad * 2 + rows * row - 3 + 8 + note.height;
    blocks.push(referenceLabel(press, words.caps('numbers')), {
      height,
      gap: 7,
      draw: (y) => {
        press.box(TEXT.x, y, TEXT.w, height, 10, INK.card);
        extras.numbers.forEach((x, i) => {
          const [col, line] = [Math.floor(i / rows), i % rows];
          const cx = TEXT.x + pad + col * (cw + 10);
          const cy = y + pad + line * row;
          if (line % 2 === 0) press.box(cx - 4, cy - 1.5, cw + 8, row, 4, VIOLET.tint);
          press.line(String(x.n), cx, cy + 0.6, figure, 'right', figureW);
          press.line(x.ku, cx + figureW + 7, cy, T.kurdish);
        });
        press.set(note.lines, TEXT.x + pad, y + pad + rows * row - 3 + 8, T.caption);
      },
    });
  }
  if (extras.months.length > 0) {
    // a calendar of three rows of four, each month with its number, its Kurdish and what it is called in the edition's language
    const cols = 4;
    const cw = TEXT.w / cols;
    const badge = 7;
    const tw = cw - badge * 2 - 9;
    const cells = extras.months.map((m) => ({ m, en: press.para(words.meaning(m.ku, m.en), tw, T.gloss, 2) }));
    const rows: Array<typeof cells> = [];
    for (let i = 0; i < cells.length; i += cols) rows.push(cells.slice(i, i + cols));
    const rowH = (r: typeof cells): number => T.word.lead + Math.max(...r.map((c) => c.en.height)) + 6;
    const height = rows.reduce((h, r) => h + rowH(r), 0);
    blocks.push(referenceLabel(press, words.caps('months')), {
      height,
      gap: 8,
      draw: (y) => {
        let top = y;
        rows.forEach((r, k) => {
          r.forEach((c, i) => {
            const x = TEXT.x + i * cw;
            press.disc(x + badge, top + badge, badge, VIOLET.wash);
            press.line(String(k * cols + i + 1), x, top + badge - 4.7, { font: 'bold', size: 7, color: VIOLET.deep, lead: 9.4 }, 'center', badge * 2);
            press.line(c.m.ku, x + badge * 2 + 5, top, T.word);
            press.set(c.en.lines, x + badge * 2 + 5, top + T.word.lead, T.gloss);
          });
          top += rowH(r);
        });
      },
    });
  }
  if (extras.littleWords.length > 0) {
    // two columns, each word with its meaning beside it, in a tinted box Hevalo looks into
    const cols = 2;
    const cw = (inner - 14) / cols;
    const kw = Math.max(...extras.littleWords.map((w) => press.measure(w.ku, T.kurdish.font, T.kurdish.size))) + 8;
    const half = Math.ceil(extras.littleWords.length / cols);
    const cells = extras.littleWords.map((w) => ({ w, en: press.para(words.meaning(w.ku, w.en), cw - kw, T.english, 2) }));
    const rowH = (i: number): number => Math.max(T.kurdish.lead, ...[cells[i], cells[i + half]].map((c) => (c ? c.en.height + 1.6 : 0))) + 3;
    const art = 46;
    const about = press.para(words.say('littleWordsAbout'), inner - art - 8, T.caption);
    const head = 16 + about.height + 10;
    const list = Array.from({ length: half }, (_, i) => rowH(i)).reduce((a, b) => a + b, 0);
    const height = Math.max(head + list + pad - 3, art + pad * 2);
    blocks.push({
      height,
      gap: 18,
      draw: (y) => {
        press.box(TEXT.x, y, TEXT.w, height, 12, VIOLET.tint);
        press.within(TEXT.x + TEXT.w - art - 8, y + 6, art, art, art / 2, () => {
          press.disc(TEXT.x + TEXT.w - art / 2 - 8, y + 6 + art / 2, art / 2, VIOLET.wash);
          press.place(castArt(press, 'hevalo', 'curious'), TEXT.x + TEXT.w - art - 8 + 3, y + 6 + 5, art - 6);
        });
        press.line(words.caps('littleWords'), TEXT.x + pad, y + pad, label(VIOLET.deep));
        press.set(about.lines, TEXT.x + pad, y + pad + 14, T.caption);
        let top = y + pad + head - 4;
        for (let i = 0; i < half; i++) {
          [cells[i], cells[i + half]].forEach((c, k) => {
            if (!c) return;
            const x = TEXT.x + pad + k * (cw + 14);
            press.line(c.w.ku, x, top, T.kurdish);
            press.set(c.en.lines, x + kw, top + 1.6, T.english);
          });
          top += rowH(i);
        }
      },
    });
  }
  return blocks;
}

/** The answers and the reference page after them, as pages, and how much of the last of them they fill. */
function backSheets(press: Press, blocks: readonly Block[], noted: (anchor: string, index: number) => void): { sheets: Sheet[]; used: number } {
  const words = press.words;
  const sheets = runSheets(press, blocks, (index, section) => ({ chapter: null, section: section || words.say('answers'), bites: null, plain: index === 0 }), noted);
  return { sheets, used: paginate(blocks, TEXT.room).at(-1)?.used ?? 0 };
}

// ───────────────────────────────────────────────────────────── the word list

/** How much of a page the word list needs left to begin on it: its heading and a dozen words. */
const WORDS_BEGIN = 200;

/**
 * The word list, three columns to a page. Each entry is its Kurdish, gender and meaning, run on and wrapped so none is
 * cut; only a long meaning is shortened at a joint (`glossFor`) to keep entries to two lines. It begins `start` points
 * down its first page so it can follow the answers, and its last page is shared evenly among the columns, with Hevalo
 * asleep under them when there is room.
 */
function wordListSheets(press: Press, chapters: readonly BookChapter[], start = 0): Sheet[] {
  const words = roadBookWordList(chapters);
  if (words.length === 0) return [];
  const say = press.words;
  // the introduction under the heading, measured, so the columns start under it however long it runs
  const intro = press.para(say.say('wordListAbout'), TEXT.w, T.english);
  const below = Math.max(58, 31 + intro.height + 7.4);
  const cols = 3;
  const gutter = 10;
  const cw = (TEXT.w - gutter * (cols - 1)) / cols;
  // the entry's own column, right of the chapter's mark: every line of an entry starts here, so a long one hangs under its word
  const indent = 14;
  const type: Type = { font: 'semi', size: 8.2, color: INK.ink, lead: 10.2 };
  const meaning = { font: 'italic' as const, color: INK.meaning };
  const lines = (w: (typeof words)[number], en: string): Line[] =>
    press.wrap([{ text: w.ku }, { text: `\u2002${w.gender ? `${genderText(say, w.gender)}\u00a0·\u00a0` : ''}${en}`, ...meaning }], cw - indent, type);
  // what goes down the columns: a letter at the head of its words, then the words, each measured
  type Entry = { letter: string } | { word: (typeof words)[number]; lines: Line[] };
  const entries: Entry[] = [];
  let letter = '';
  for (const w of words) {
    const first = w.ku.replace(/^[^\p{L}]+/u, '').slice(0, 1).toUpperCase();
    if (first !== letter) {
      letter = first;
      entries.push({ letter });
    }
    // a whole saying or sentence keeps its whole meaning, and so do the thank-yous it tells apart in a note
    const en = /[.!?]$/u.test(w.ku.trim()) ? w.en : glossFor(w.en, (text) => lines(w, text).length <= 2);
    entries.push({ word: w, lines: lines(w, en) });
  }
  const heightOf = (e: Entry): number => ('letter' in e ? 20 : e.lines.length * type.lead + 1.4);
  const favourite = taught(chapters, 'sêv');
  const sheets: Sheet[] = [];
  let at = 0;
  let pageIndex = 0;
  while (at < entries.length) {
    const first = pageIndex === 0;
    const head = first ? TEXT.top + start : TEXT.top;
    const top = first ? head + below : head;
    const room = TEXT.top + TEXT.room - top;
    // the columns filled from `from`, none taller than `limit` but the last, which may run to the foot
    const fill = (from: number, limit: number): { columns: Entry[][]; next: number; foot: number } => {
      const columns: Entry[][] = [];
      let next = from;
      let foot = top;
      for (let col = 0; col < cols && next < entries.length; col++) {
        const column: Entry[] = [];
        let used = 0;
        const most = col === cols - 1 ? Math.max(limit, room) : limit;
        while (next < entries.length) {
          const e = entries[next]!;
          // a letter never ends a column: it needs its first two words under it
          let need = heightOf(e);
          if ('letter' in e) for (const after of entries.slice(next + 1, next + 3)) need += heightOf(after);
          if (used + need > most && column.length > 0) break;
          column.push(e);
          used += heightOf(e);
          next += 1;
        }
        columns.push(column);
        foot = Math.max(foot, top + used);
      }
      return { columns, next, foot };
    };
    // the last page is shared out evenly among its columns: the shortest columns that still hold every word left
    let set = fill(at, room);
    if (set.next >= entries.length) {
      let [lo, hi] = [0, room];
      while (hi - lo > 1) {
        const mid = (lo + hi) / 2;
        const tried = fill(at, mid);
        if (tried.next >= entries.length && tried.foot - top <= mid + 0.01) hi = mid;
        else lo = mid;
      }
      set = fill(at, hi);
    }
    const { columns, foot } = set;
    at = set.next;
    const ends = at >= entries.length;
    sheets.push({
      furniture: { chapter: null, section: say.say('wordList'), bites: null, plain: first },
      draw: (): void => {
        if (first) {
          press.line(say.say('wordListTitle'), TEXT.x, head + 2, display(22));
          press.set(intro.lines, TEXT.x, head + 31, T.english);
        }
        columns.forEach((column, col) => {
          const x = TEXT.x + col * (cw + gutter);
          let y = top;
          for (const e of column) {
            if ('letter' in e) {
              press.line(e.letter, x, y + 3, display(12.5, VIOLET.deep));
              press.rule(x + 14, y + 12.5, cw - 14, VIOLET.wash, 0.8);
            } else {
              const hue = HUES.light[chapterHue(e.word.chapter)];
              press.disc(x + 5.5, y + 5.1, 5.5, hue.wash);
              press.line(String(e.word.chapter), x, y + 0.6, { font: 'bold', size: LEAST, color: hue.deep, lead: 9 }, 'center', 11);
              press.set(e.lines, x + indent, y, type);
            }
            y += heightOf(e);
          }
        });
        // under the last of the words, where there is room: the one who slept through them, in a round of his own
        const free = TEXT.top + TEXT.room - foot;
        if (ends && free >= 120) {
          const mid = foot + free / 2;
          const r = 34;
          press.disc(PAGE.w / 2, mid - 12, r, VIOLET.wash);
          press.within(PAGE.w / 2 - r, mid - 12 - r, r * 2, r * 2, r, () => press.place(castArt(press, 'hevalo', 'asleep'), PAGE.w / 2 - r + 3, mid - 12 - r + 7, r * 2 - 6));
          const count = say.say('wordCount', { count: words.length });
          press.line(favourite ? `${count} ${say.say('favourite', { word: favourite.ku })}` : count, TEXT.x, mid + r - 4, T.english, 'center', TEXT.w);
        }
      },
    });
    pageIndex += 1;
  }
  return sheets;
}

// ───────────────────────────────────────────────────────────── about the author

/** The author's own note, on a page of its own: in their words, with Hamo beside it, and signed with their name. */
function authorSheet(press: Press): Sheet {
  const words = press.words;
  return {
    furniture: { chapter: null, section: words.say('author'), bites: null, plain: true },
    draw: (): void => {
      let y = TEXT.top + 6;
      press.disc(TEXT.x + TEXT.w - 44, y + 44, 44, VIOLET.wash);
      press.within(TEXT.x + TEXT.w - 88, y, 88, 88, 44, () => press.place(castArt(press, 'hamo', 'plain'), TEXT.x + TEXT.w - 85, y + 8, 84));
      press.line(words.say('author'), TEXT.x, y + 30, press.fit(words.say('author'), TEXT.w - 96, display(22)));
      y += 112;
      const type: Type = { ...T.body, size: 9.6, lead: 14.2 };
      for (const text of AUTHOR.paragraphs) {
        const para = press.para(words.text(text), TEXT.w - 30, type);
        press.set(para.lines, TEXT.x, y, type);
        y += para.height + 10;
      }
      press.rule(TEXT.x + TEXT.w - 150, y + 14, 150, VIOLET.wash, 0.9);
      press.line(words.name(AUTHOR.name), TEXT.x, y + 22, displayItalic(14, VIOLET.deep), 'right', TEXT.w);
    },
  };
}

// ───────────────────────────────────────────────────────────── the last page

function lastSheet(press: Press, chapters: readonly BookChapter[], site: string): Sheet {
  // what the village says to someone setting off, when the book has got that far; before that, what the one who stays says
  const farewell = taught(chapters, 'Rêya te vekirî be!') ?? taught(chapters, 'Bi xêr biçî!');
  const words = press.words;
  return {
    furniture: null,
    draw: (): void => {
      const doc = press.doc;
      doc.save().ellipse(PAGE.w / 2, PAGE.h + 150, 420, 330).fill(VIOLET.wash).restore();
      doc.save().ellipse(PAGE.w / 2 + 70, PAGE.h + 190, 380, 320).fill(VIOLET.tint).restore();
      // the bird that brings Sêvan's letters, perched with one in its beak: in flight its wing hides its beak, and the letter with it
      press.place(squareArt(press, 'bird|letter|perched', () => letterBirdSvg({ bird: 2, pose: 'perched', letter: true })), PAGE.w / 2 - 48, 52, 96);
      let y = 162;
      if (farewell) {
        press.line(farewell.ku, TEXT.x, y, heavy(25, INK.ink), 'center', TEXT.w);
        press.line(farewell.en.replace(/\s*\(.*$/, ''), TEXT.x, y + 36, displayItalic(12.5, VIOLET.deep), 'center', TEXT.w);
        y += 74;
      }
      const type: Type = { ...T.body, color: INK.soft };
      const about = press.para(
        [words.say('lastAbout', { site }), words.say(press.rtl ? 'lastFontsArabic' : 'lastFonts'), ...(chapters.length < ROAD_CHAPTERS ? [words.say('lastGrowing')] : [])].join(' '),
        TEXT.w - 76,
        type,
      );
      press.set(about.lines, TEXT.x + 38, y, type, 'center', TEXT.w - 76);
      y += about.height + 22;
      const core = squareArt(press, `apple|${BOOK_APPLE_BITES}`, () => bookAppleSvg({ bites: BOOK_APPLE_BITES }));
      [-1, 0, 1].forEach((k) => press.place(core, PAGE.w / 2 - 13 + k * 34, y, 26, { turn: k * 14 }));
      const apples = words.say('lastApples');
      press.line(apples, TEXT.x, y + 34, press.fit(apples, TEXT.w, T.english), 'center', TEXT.w);
      // Hevalo, who knows nothing about it, stands on the hill below, clear of the words
      const deer = castArt(press, 'hevalo', 'innocent', 'full');
      const dh = Math.min(158, PAGE.h - 34 - (y + 58));
      const dw = (dh * deer.w) / deer.h;
      press.place(deer, PAGE.w / 2 - dw / 2, PAGE.h - 34 - dh, dw);
    },
  };
}

// ───────────────────────────────────────────────────────────── the book

/** The book for these chapters, as PDF bytes. */
export function renderRoadBook(options: RoadBookOptions): Promise<Buffer> {
  const site = options.site ?? 'hevalo.app';
  const chapters = options.chapters;
  const words = options.words ?? ENGLISH;
  const press = new Press(chapters.length === 1 ? `Rêya Kurmancî · ${chapters[0]!.number} · ${chapters[0]!.titleKu}` : `Rêya Kurmancî · ${words.say('bookLabel')}`, AUTHOR.name, words);
  const places: Places = new Map();
  const sheets: Sheet[] = [];
  /** Sheets added to the book, with the anchors among them noted at the pages they fall on (an anchor's place is counted from the first of the sheets). */
  const add = (made: Sheet[], anchors: ReadonlyArray<readonly [string, number]> = []): void => {
    for (const [anchor, index] of anchors) places.set(anchor, sheets.length + index + 1);
    sheets.push(...made);
  };

  add([coverSheet(press, chapters, site)]);
  add([letterSheet(press, chapters)]);
  add([contentsSheet(press, chapters, places)]);
  add([passportSheet(press, chapters, places)], [['passport', 0]]);
  add(alphabetSheets(press, chapters), [['alphabet', 0]]);
  add(peopleSheets(press, options.people ?? []), [['people', 0]]);
  // the lesson that teaches the first months points to the page with all twelve
  const extras = options.extras ?? NO_EXTRAS;
  const months = new Set(extras.months.map((m) => m.ku));
  const pointers = { months: chapters.flatMap((c) => c.parts.flatMap((p) => p.lessons)).find((l) => l.words.some((w) => months.has(w.ku)))?.key };
  for (const c of chapters) {
    const made = chapterSheets(press, c, places, pointers);
    add(made.sheets, made.anchors);
  }
  // the end of the road, when the book has got that far
  const last = lastWords(chapters);
  if (last) add([closingSheet(press, last)]);
  // the reference page follows the answers, under them where their last page has room for its first list; the word list
  // begins under it where the page has room for it, and on a page of its own where not
  const answers: Array<[string, number]> = [];
  const back = backSheets(press, [...answerBlocks(press, chapters), ...referenceBlocks(press, extras)], (anchor, index) => answers.push([anchor, index]));
  const under = back.sheets.length > 0 && TEXT.room - back.used >= WORDS_BEGIN;
  const list = wordListSheets(press, chapters, under ? back.used + 30 : 0);
  if (under && list.length > 0) {
    const [above, below] = [back.sheets.pop()!, list.shift()!];
    list.unshift({ furniture: above.furniture, draw: (page) => (above.draw(page), below.draw(page)) });
  }
  add(back.sheets, answers);
  add(list, [['words', 0]]);
  add([authorSheet(press)], [['author', 0]]);
  add([lastSheet(press, chapters, site)]);

  // every page is measured and numbered by now: only then is anything drawn, so a page can say where another is
  sheets.forEach((sheet, i) => {
    press.page();
    if (sheet.furniture) furnish(press, sheet.furniture, i + 1);
    sheet.draw(i + 1);
  });
  return press.finish();
}
