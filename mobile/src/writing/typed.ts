import { TYPE_CASTS, TYPE_CODES, TYPE_LETTERS } from './typeLetters';

/**
 * How a typewriter's ribbon inks a text: each letter struck from one of its casts (typeLetters.ts), one deep, the next
 * pale where the ribbon has dried, most in between. A letter's ink follows from the words up to it and never from what
 * comes after, so nothing already on the paper changes as the writing goes on. Arabic script is inked a word at a
 * time, since its letters join.
 */

/** A stretch of letters inked alike: what to draw, and the share of the ink that reached the paper. */
export interface TypedRun {
  text: string;
  ink: number;
}

/** The cast struck deep, the one from the dry ribbon, and the rest (scripts/writing-face/make.py `CASTING`). */
const DEEP = 2;
const DRY = 5;
const PLAIN = [0, 1, 3, 4, 6] as const;

/** How much ink a letter takes, and how many in a hundred take so much. */
const INKS: readonly (readonly [ink: number, share: number])[] = [
  [0.97, 13],
  [0.88, 26],
  [0.72, 33],
  [0.56, 16],
  [0.42, 12],
];
/** How many letters in a hundred are inked as the one before them. */
const ALIKE = 36;

const PLACE = new Map([...TYPE_LETTERS].map((letter, i) => [letter, i]));
/** What takes the ribbon's ink; anything else, an emoji, keeps its own colours. */
const INKED = /[\u0021-\u024f\u2010-\u2026\u20ac\u20ba]/;
const JOINED = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff\u200c\u200d]/;
/** A mark set over the letter before it, which only that letter's own drawing has a place for. */
const MARK = /[\u0300-\u036f]/;

const stir = (h: number, by: number): number => {
  let n = Math.imul(h ^ by, 0x01000193);
  n ^= n >>> 15;
  return Math.imul(n, 0x2c1b3c6d) >>> 0;
};

function inkFor(h: number): number {
  let left = (h >>> 8) % 100;
  for (const [ink, share] of INKS) {
    if (left < share) return ink;
    left -= share;
  }
  return INKS[2]![0];
}

function castFor(letter: string, ink: number, h: number): string {
  const place = PLACE.get(letter);
  if (place === undefined) return letter;
  const cast = ink > 0.95 ? DEEP : ink < 0.5 ? DRY : PLAIN[(h >>> 20) % PLAIN.length]!;
  return String.fromCharCode(TYPE_CODES + place * TYPE_CASTS + cast);
}

/** What the last three words came to, which the next one's ink depends on, so a refrain is not inked twice alike in one verse. */
type Words = readonly [number, number, number];
const START: Words = [1, 1, 1];

/** A stretch of a paragraph after the words `before` it. One that is not `fine` is of one ink, and only its casts differ. */
function type(text: string, before: Words, fine: boolean): { runs: TypedRun[]; words: Words } {
  const runs: TypedRun[] = [];
  const lay = (part: string, inked: number): void => {
    const share = fine || inked === 1 ? inked : EVEN;
    const last = runs[runs.length - 1];
    if (last && (last.ink === share || part.trim() === '')) last.text += part;
    else runs.push({ text: part, ink: share });
  };
  let words = before;
  let h = 7;
  let ink = 0;
  let inWord = false;
  const letters = [...text];
  for (let i = 0; i < letters.length; i += 1) {
    const letter = letters[i]!;
    if (/\s/.test(letter)) {
      if (inWord) words = [words[1], words[2], h];
      inWord = false;
      lay(letter, ink || 1);
      continue;
    }
    if (!inWord) {
      h = stir(stir(stir(7, words[0]), words[1]), words[2]);
      ink = 0;
      inWord = true;
    }
    h = stir(h, letter.codePointAt(0)!);
    if (JOINED.test(letter)) {
      ink ||= Math.max(0.56, inkFor(h));
      lay(letter, ink);
    } else if (!INKED.test(letter) && !MARK.test(letter)) {
      lay(letter, 1);
    } else {
      if (!ink || h % 100 >= ALIKE) ink = inkFor(h);
      lay(MARK.test(letters[i + 1] ?? '') ? letter : castFor(letter, ink, h), ink);
    }
  }
  return { runs, words: inWord ? [words[1], words[2], h] : words };
}

/** The ink of all letters past those inked one by one. */
const EVEN = 0.8;
/** How many letters of a text are inked one by one: each change of ink is a piece the phone lays out again with every key. */
const FINE = 1500;
/** A paragraph is typed a stretch at a time, each ending with a word, so a key types only the last one again. */
const STRETCH = /[^]{1,200}\S{0,60}\s*/g;

/** The stretches typed last. A text is typed again with every key, and all but one of its stretches are as they were. */
const kept = new Map<string, ReturnType<typeof type>>();
const KEPT_MOST = 800;

function typeKept(text: string, before: Words, fine: boolean): ReturnType<typeof type> {
  const key = `${before.join()} ${fine} ${text}`;
  let typed = kept.get(key);
  if (!typed) {
    if (kept.size >= KEPT_MOST) kept.clear();
    kept.set(key, (typed = type(text, before, fine)));
  }
  return typed;
}

/** A text as the machine types it, in stretches that stay the same objects while their words do. Its letters are as wide as the plain ones, and break into lines where they do. */
export function typedStretches(text: string): TypedRun[][] {
  const stretches: TypedRun[][] = [];
  let at = 0;
  // Each paragraph starts afresh, so writing in one leaves the others as they are.
  for (const paragraph of text.split(/(?<=\n)/)) {
    let words = START;
    for (const part of paragraph.match(STRETCH) ?? []) {
      const typed = typeKept(part, words, at < FINE);
      stretches.push(typed.runs);
      words = typed.words;
      at += part.length;
    }
  }
  return stretches;
}
