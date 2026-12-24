/**
 * The day's word: one thing with a painted picture (art/word-pictures.ts) that most people can find round them on any
 * day, the same for everyone, for friends to photograph and learn by seeing it in each other's days. It has no text of
 * its own to translate: the picture is known by its Kurmancî and Soranî names and its meaning in every language.
 */
import { WORD_PICTURES, type WordPictureId } from './art/word-pictures.js';
import { wordPictureName } from './art/word-picture-names.js';

/** The words, in an order where neighbours differ in kind: things to eat, wear, hold and look up at take turns. */
export const DAY_WORDS = [
  'tea', 'tree', 'shoe', 'door', 'apple', 'cloud', 'book', 'cat', 'bread', 'window', 'hand', 'flower', 'key', 'egg', 'chair', 'sun', 'cup', 'bag',
  'stone', 'tomato', 'clock', 'leaf', 'pen', 'water', 'bird', 'sock', 'table', 'cheese', 'eye', 'car', 'onion', 'moon', 'glasses', 'milk', 'house',
  'spoon', 'rose', 'phone', 'honey', 'bicycle', 'cap', 'cucumber', 'star', 'gift', 'yoghurt', 'ball', 'teapot', 'dog', 'potato', 'bus', 'foot',
  'grapes', 'letter', 'glass', 'walnut', 'heart', 'olive', 'basket', 'money', 'pomegranate', 'nose', 'sugar',
] as const satisfies readonly WordPictureId[];

/** Whole days since 1970 of a calendar day ('YYYY-MM-DD'). */
function dayNumber(day: string): number {
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at)) throw new RangeError(`day word: no such day ${day}`);
  return Math.round(at / 86_400_000);
}

/** The word of a calendar day: every word once before any comes again. */
export function dayWord(day: string): WordPictureId {
  return DAY_WORDS[((dayNumber(day) % DAY_WORDS.length) + DAY_WORDS.length) % DAY_WORDS.length]!;
}

/** A word's Kurdish, in the reader's own: Kurmancî, or Soranî in its script. */
export function dayWordKurdish(id: WordPictureId, dialect: 'kmr' | 'ckb'): string {
  return dialect === 'ckb' ? wordPictureName(id, 'ckb') : WORD_PICTURES[id].ku;
}
