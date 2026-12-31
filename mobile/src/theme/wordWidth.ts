import { typography } from './tokens';

/**
 * How wide words will stand, reckoned from their letters, since a layout is chosen before anything is measured. The
 * widths are those of a semibold sans, in ems, the letters of one kind as wide as the widest of them; a letter of the
 * Arabic script takes less.
 */
const WIDTHS: ReadonlyArray<readonly [letters: string, ems: number]> = [
  ['iîíìïılj .,:;!|’\'', 0.29],
  ['t', 0.35],
  ['frI()-', 0.41],
  ['sş', 0.56],
  ['aäåáàâcçeéèêëkvxyz', 0.59],
  ['mM', 0.92],
  ['w', 0.84],
  ['W', 1.02],
  ['EFJLPRSŞZBT', 0.66],
];
/** Every other small letter or digit, and every other capital. */
const LETTER = 0.63;
const CAPITAL = 0.77;

function letterWidth(letter: string): number {
  return WIDTHS.find(([letters]) => letters.includes(letter))?.[1] ?? (letter === letter.toLowerCase() ? LETTER : CAPITAL);
}

/** The width of these words on one line at the text size, in points. */
export function lineWidth(text: string, fontScale = 1): number {
  return [...text].reduce((sum, letter) => sum + letterWidth(letter), 0) * typography.sizes.text * fontScale;
}

/** The width of the widest single word of these texts: lines break between words, never inside one. */
export function widestWord(texts: readonly string[], fontScale = 1): number {
  return Math.max(0, ...texts.flatMap((text) => text.split(/\s+/).map((word) => lineWidth(word, fontScale))));
}

/** A phone's own font may be a hair wider than the one reckoned with. */
const SPARE = 1.03;

/** How far words set side by side in boxes this wide may grow, all alike, for the widest to stay whole; undefined where it does at the reader's own text size. */
export function wordsCap(texts: readonly string[], room: number, fontScale: number): number | undefined {
  const cap = room / Math.max(1, widestWord(texts) * SPARE);
  return cap < fontScale ? Math.max(1, cap) : undefined;
}
