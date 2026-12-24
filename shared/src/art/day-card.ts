/**
 * The card a day's word stands on: one plain sheet of colour with the thing painted on it and its name beside or under
 * it. Each word keeps its own colour everywhere, chosen so that the thing stands out, and two days running never share one.
 */
import type { DayWordId } from '../day-word.js';

export interface DayCardColors {
  sheet: string;
  /** The word itself, and whatever stands on a button's wash of it. */
  ink: string;
  /** What is said beside the word. */
  quiet: string;
}

export type DayCardTone = 'sky' | 'mint' | 'peach' | 'cream' | 'teal';

const TONES: Readonly<Record<DayCardTone, { light: DayCardColors; dark: DayCardColors }>> = {
  sky: { light: { sheet: '#d2e7f3', ink: '#17242b', quiet: '#3f5665' }, dark: { sheet: '#234a66', ink: '#f7f3e8', quiet: '#c3d8e6' } },
  mint: { light: { sheet: '#d9ecd3', ink: '#17242b', quiet: '#43584a' }, dark: { sheet: '#234f3d', ink: '#f7f3e8', quiet: '#c4dccb' } },
  peach: { light: { sheet: '#f7dccb', ink: '#2a1c15', quiet: '#6a4c3c' }, dark: { sheet: '#74402f', ink: '#fbf1e4', quiet: '#ecd0bf' } },
  cream: { light: { sheet: '#f6e8c9', ink: '#2a2216', quiet: '#64533a' }, dark: { sheet: '#5e4a2c', ink: '#fbf1e4', quiet: '#e6d6b6' } },
  teal: { light: { sheet: '#cde7e2', ink: '#17242b', quiet: '#3d5a57' }, dark: { sheet: '#1f5354', ink: '#f7f3e8', quiet: '#bfdcda' } },
};

/** The words of each colour: those that stand out on it, by day and by night. */
const WORDS_OF: Readonly<Record<DayCardTone, readonly DayWordId[]>> = {
  sky: [
    'ball', 'door', 'bird', 'egg', 'cheese', 'walnut', 'potato', 'horse', 'flower', 'sugar', 'chair', 'cow', 'rice', 'tembur', 'rope', 'carrot', 'butter',
    'newspaper', 'strawberry', 'branch', 'radio', 'moon', 'cherry', 'stairs', 'sunflower', 'violin', 'ladder', 'pizza', 'cabbage', 'cupboard', 'plate',
    'boot', 'swing', 'kiwi', 'rooster', 'pot', 'pineapple', 'mushroom', 'backgammon', 'map', 'almond', 'hat',
  ],
  mint: [
    'tomato', 'lamp', 'car', 'pomegranate', 'stone', 'hammer', 'bicycle', 'glasses', 'soup', 'carpet', 'goat', 'train', 'jam', 'teapot', 'donkey', 'peach',
    'scarf', 'battery', 'fig', 'lantern', 'camera', 'motorbike', 'pan', 'wheel', 'rollingpin', 'boat',
  ],
  peach: [
    'tree', 'grapes', 'pen', 'leaf', 'cap', 'phone', 'olive', 'pear', 'cucumber', 'river', 'paper', 'television', 'grass', 'mountain', 'tractor', 'sofa',
    'pigeon', 'pine', 'road', 'daffodil', 'aubergine', 'bowl', 'fish', 'comb', 'button', 'mint', 'truck', 'corn', 'stove', 'watermelon',
  ],
  cream: [
    'book', 'shoe', 'tea', 'window', 'water', 'honey', 'cloud', 'soap', 'milk', 'bee', 'gift', 'coffee', 'glove', 'bucket', 'dice', 'ewe', 'salt', 'plane',
    'pasta', 'glass', 'spoon', 'cup', 'fork', 'eraser', 'teaglass', 'thread', 'wall', 'bridge', 'padlock', 'fridge', 'keyboard', 'bottle',
  ],
  teal: [
    'broom', 'bag', 'apple', 'chocolate', 'bread', 'cat', 'guitar', 'clock', 'onion', 'dog', 'balloon', 'basket', 'table', 'butterfly', 'yoghurt',
    'notebook', 'icecream', 'bus', 'rose', 'chess', 'banana', 'candle', 'lemon', 'orange', 'curtain', 'garlic', 'duck', 'coat', 'umbrella', 'cake', 'pepper',
    'ruler', 'kite', 'brush', 'apricot', 'rabbit', 'key', 'taxi', 'tortoise', 'melon', 'biscuit', 'scissors', 'wheat', 'drum', 'star', 'samovar', 'date',
    'snail', 'tray', 'hen', 'sieve', 'ant', 'vase', 'sand',
  ],
};

const TONE_OF = Object.fromEntries(Object.entries(WORDS_OF).flatMap(([tone, words]) => words.map((word) => [word, tone]))) as Readonly<Record<DayWordId, DayCardTone>>;

export const dayCardTone = (word: DayWordId): DayCardTone => TONE_OF[word];

/** The colours of a word's card, or of the plain one a question stands on. */
export const dayCardColors = (word: DayWordId | null, dark = false): DayCardColors => TONES[word ? TONE_OF[word] : 'cream'][dark ? 'dark' : 'light'];
