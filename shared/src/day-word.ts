/**
 * The day's word: one thing with a painted picture (art/word-pictures.ts) that most people can find round them on any
 * day, the same for everyone, for friends to photograph and learn by seeing it in each other's days. It has no text of
 * its own to translate: the picture is known by its Kurmancî and Soranî names and its meaning in every language.
 */
import { WORD_PICTURES, type WordPictureId } from './art/word-pictures.js';
import { wordPictureName } from './art/word-picture-names.js';
import { seeded } from './art/svg.js';

/** The words, in an order where neighbours differ in kind: things to eat, wear, hold and look up at take turns. */
export const DAY_WORDS = [
  'broom', 'book', 'bag', 'tomato', 'apple', 'ball', 'chocolate', 'lamp', 'bread', 'door', 'cat', 'shoe', 'tree', 'tea', 'guitar', 'bird', 'clock', 'grapes',
  'egg', 'car', 'onion', 'window', 'pomegranate', 'cheese', 'pen', 'dog', 'leaf', 'water', 'stone', 'cap', 'balloon', 'hammer', 'honey', 'walnut', 'cloud',
  'basket', 'potato', 'table', 'bicycle', 'butterfly', 'phone', 'soap', 'yoghurt', 'horse', 'olive', 'flower', 'notebook', 'milk', 'sugar', 'pear',
  'icecream', 'glasses', 'chair', 'cucumber', 'bus', 'cow', 'rose', 'rice', 'chess', 'tembur', 'banana', 'river', 'bee', 'paper', 'gift', 'television',
  'soup', 'candle', 'coffee', 'carpet', 'rope', 'lemon', 'carrot', 'goat', 'glove', 'grass', 'butter', 'train', 'bucket', 'orange', 'jam', 'dice', 'curtain',
  'teapot', 'newspaper', 'ewe', 'strawberry', 'garlic', 'branch', 'salt', 'duck', 'radio', 'mountain', 'coat', 'plane', 'moon', 'umbrella', 'cherry', 'cake',
  'pasta', 'stairs', 'donkey', 'sunflower', 'glass', 'violin', 'pepper', 'ladder', 'ruler', 'peach', 'pizza', 'kite', 'tractor', 'scarf', 'brush', 'sofa',
  'apricot', 'spoon', 'pigeon', 'rabbit', 'battery', 'pine', 'cabbage', 'cup', 'road', 'fork', 'fig', 'eraser', 'key', 'lantern', 'cupboard', 'taxi',
  'plate', 'tortoise', 'boot', 'melon', 'daffodil', 'swing', 'aubergine', 'teaglass', 'bowl', 'thread', 'kiwi', 'biscuit', 'rooster', 'camera', 'wall',
  'scissors', 'motorbike', 'fish', 'wheat', 'pot', 'drum', 'comb', 'pineapple', 'bridge', 'button', 'mushroom', 'star', 'padlock', 'pan', 'samovar',
  'fridge', 'date', 'backgammon', 'snail', 'mint', 'tray', 'truck', 'map', 'hen', 'almond', 'keyboard', 'corn', 'hat', 'sieve', 'stove', 'bottle', 'ant',
  'wheel', 'watermelon', 'vase', 'rollingpin', 'sand', 'boat',
] as const satisfies readonly WordPictureId[];

export type DayWordId = (typeof DAY_WORDS)[number];

export const isDayWord = (id: unknown): id is DayWordId => (DAY_WORDS as readonly unknown[]).includes(id);

/** Whole days since 1970 of a calendar day ('YYYY-MM-DD'). */
function dayNumber(day: string): number {
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at)) throw new RangeError(`day word: no such day ${day}`);
  return Math.round(at / 86_400_000);
}

/** The word of a calendar day: every word once before any comes again. */
export function dayWord(day: string): DayWordId {
  return DAY_WORDS[((dayNumber(day) % DAY_WORDS.length) + DAY_WORDS.length) % DAY_WORDS.length]!;
}

/** A word's Kurdish, in the reader's own: Kurmancî, or Soranî in its script. */
export function dayWordKurdish(id: WordPictureId, dialect: 'kmr' | 'ckb'): string {
  return dialect === 'ckb' ? wordPictureName(id, 'ckb') : WORD_PICTURES[id].ku;
}

/** A word someone has met: the day it was theirs, how many times running they have known it since, and when it was last asked. */
export interface MetDayWord {
  word: DayWordId;
  metOn: string;
  known: number;
  askedOn: string | null;
}

/** Where a word is said aloud in one of the Kurdishes. */
export interface DayWordSound {
  word: DayWordId;
  dialect: 'kmr' | 'ckb';
  url: string;
}

/** How many days a word rests before it is asked again: longer each time it is known, from the start after a miss. */
export const DAY_WORD_RESTS = [1, 3, 7, 16, 35, 80] as const;

/** How long after a day its word may still be handed in, for a phone that was offline. */
export const DAY_WORD_LATE_DAYS = 14;

const restOf = (met: MetDayWord): number => DAY_WORD_RESTS[Math.min(met.known, DAY_WORD_RESTS.length - 1)]!;

/**
 * The one word to ask about today, or none: of those that have rested long enough, the one furthest past its rest for
 * how long that rest is, so a young word is not kept waiting by an old one. At most one a day, never the day's own.
 */
export function dayWordToAsk(met: readonly MetDayWord[], today: string): DayWordId | null {
  const now = dayNumber(today);
  if (met.some((m) => m.askedOn !== null && dayNumber(m.askedOn) >= now)) return null;
  let due: { word: DayWordId; past: number } | null = null;
  for (const m of met) {
    if (m.word === dayWord(today)) continue;
    const past = (now - dayNumber(m.askedOn ?? m.metOn)) / restOf(m);
    if (past >= 1 && (!due || past > due.past)) due = { word: m.word, past };
  }
  return due?.word ?? null;
}

/** A met word once it has been asked about on a day. */
export const afterAsking = (met: MetDayWord, right: boolean, on: string): MetDayWord => ({ ...met, known: right ? met.known + 1 : 0, askedOn: on });

/** What kind of thing each word is, so that no two of the things it is asked among look or feel alike. */
const KINDS: Readonly<Record<string, readonly DayWordId[]>> = {
  fruit: [
    'apple', 'grapes', 'pomegranate', 'walnut', 'olive', 'pear', 'banana', 'lemon', 'orange', 'strawberry', 'cherry', 'peach', 'apricot', 'fig', 'melon',
    'kiwi', 'pineapple', 'date', 'almond', 'watermelon',
  ],
  vegetable: ['tomato', 'onion', 'potato', 'cucumber', 'carrot', 'garlic', 'pepper', 'cabbage', 'aubergine', 'mushroom', 'corn'],
  table: [
    'bread', 'egg', 'cheese', 'honey', 'yoghurt', 'sugar', 'rice', 'soup', 'butter', 'jam', 'salt', 'pasta', 'pizza', 'spoon', 'fork', 'plate', 'bowl',
    'pot', 'pan', 'tray', 'sieve', 'rollingpin',
  ],
  sweet: ['chocolate', 'icecream', 'cake', 'biscuit'],
  drink: ['tea', 'water', 'milk', 'coffee', 'teapot', 'glass', 'cup', 'teaglass', 'samovar', 'bottle'],
  room: ['door', 'window', 'table', 'chair', 'carpet', 'curtain', 'stairs', 'sofa', 'cupboard', 'wall', 'fridge', 'stove'],
  light: ['lamp', 'candle', 'lantern'],
  sky: ['cloud', 'moon', 'star'],
  clean: ['broom', 'soap', 'bucket', 'brush', 'comb'],
  worn: ['shoe', 'cap', 'glasses', 'glove', 'coat', 'scarf', 'boot', 'button', 'hat'],
  carried: ['bag', 'basket', 'gift', 'umbrella', 'key', 'padlock'],
  paper: ['book', 'pen', 'notebook', 'paper', 'newspaper', 'ruler', 'eraser', 'scissors', 'map'],
  machine: ['clock', 'phone', 'television', 'radio', 'battery', 'camera', 'keyboard'],
  tool: ['hammer', 'rope', 'ladder', 'thread', 'wheel'],
  play: ['ball', 'balloon', 'chess', 'dice', 'kite', 'swing', 'backgammon'],
  music: ['guitar', 'tembur', 'violin', 'drum'],
  plant: ['tree', 'leaf', 'flower', 'rose', 'grass', 'branch', 'sunflower', 'pine', 'daffodil', 'wheat', 'mint', 'vase'],
  land: ['stone', 'river', 'mountain', 'road', 'bridge', 'sand'],
  animal: ['cat', 'dog', 'horse', 'cow', 'goat', 'ewe', 'donkey', 'rabbit', 'tortoise', 'fish', 'snail', 'ant'],
  winged: ['bird', 'butterfly', 'bee', 'duck', 'pigeon', 'rooster', 'hen'],
  ride: ['car', 'bicycle', 'bus', 'train', 'plane', 'tractor', 'taxi', 'motorbike', 'truck', 'boat'],
};

export const dayWordKind = (id: DayWordId): string => Object.keys(KINDS).find((kind) => KINDS[kind]!.includes(id))!;

/**
 * The three things a word is picked from, itself among them, each of another kind. Those someone has met come first, so
 * that knowing the word is what tells them apart rather than which one is new. The same on every phone that day.
 */
export function dayWordChoices(word: DayWordId, today: string, met: readonly MetDayWord[] = []): DayWordId[] {
  const r = seeded(`day-word|${word}|${today}`);
  const known = new Set(met.map((m) => m.word));
  const order = DAY_WORDS.map((id) => ({ id, at: r() + (known.has(id) ? 0 : 1) })).sort((a, b) => a.at - b.at);
  const chosen: DayWordId[] = [word];
  for (const { id } of order) {
    if (chosen.length === 3) break;
    if (!chosen.some((c) => dayWordKind(c) === dayWordKind(id))) chosen.push(id);
  }
  const place = Math.floor(r() * 3);
  return [...chosen.slice(1, 1 + place), word, ...chosen.slice(1 + place)];
}

/** Whether a day's word may be handed in now: its own day, up to a fortnight ago, or tomorrow where it is already tomorrow. */
export function canHandInDayWord(on: string, now: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || !Number.isFinite(Date.parse(`${on}T00:00:00Z`))) return false;
  const past = Math.floor(now.getTime() / 86_400_000) - dayNumber(on);
  return past >= -1 && past <= DAY_WORD_LATE_DAYS;
}
