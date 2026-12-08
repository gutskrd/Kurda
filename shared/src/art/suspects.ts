/**
 * Detektîf's suspects that no character plays, drawn as the animal or thing they are: a catalogue word's picture where
 * there is one (word-pictures.ts), the same animal in the coat its story gives it (a black dog, a golden snake), the
 * book's own animals for Zerê, the white goat and the ram, and a few painted for the cases alone (bees, wind, fog, a
 * mountain road, a bed). The case board shows one where a person's portrait would be.
 */
import type { DetectiveSuspectIcon } from '../games/detective/rules.js';
import { CANVAS, escapeXml, n2, prefixFor } from './svg.js';
import {
  wordPictureClueBody,
  wordPictureCoatBody,
  wordPictureKinBody,
  wordPictureSvg,
  type WordPictureClue,
  type WordPictureCoat,
  type WordPictureId,
  type WordPictureKin,
} from './word-pictures.js';

/** Where each icon's picture comes from. */
type Source = { word: WordPictureId } | { coat: WordPictureCoat } | { kin: WordPictureKin } | { clue: WordPictureClue };

const SOURCE: Readonly<Record<DetectiveSuspectIcon, Source>> = {
  dog: { word: 'dog' },
  'black-dog': { coat: 'black-dog' },
  cat: { word: 'cat' },
  goat: { word: 'goat' },
  'white-goat': { kin: 'whiteGoat' },
  sheep: { word: 'ewe' },
  ram: { kin: 'ram' },
  lamb: { word: 'lamb' },
  donkey: { word: 'donkey' },
  horse: { word: 'horse' },
  cow: { word: 'cow' },
  'black-cow': { coat: 'black-cow' },
  hen: { word: 'hen' },
  bird: { word: 'bird' },
  pigeon: { coat: 'pigeon' },
  fish: { word: 'fish' },
  wolf: { word: 'wolf' },
  bear: { word: 'bear' },
  fox: { word: 'fox' },
  deer: { word: 'deer' },
  doe: { kin: 'doe' },
  gazelle: { word: 'gazelle' },
  snake: { word: 'snake' },
  'golden-snake': { coat: 'golden-snake' },
  bees: { clue: 'bees' },
  tea: { word: 'tea' },
  bread: { word: 'bread' },
  apple: { word: 'apple' },
  car: { word: 'car' },
  taxi: { word: 'taxi' },
  bus: { word: 'bus' },
  fire: { word: 'fire' },
  wind: { clue: 'wind' },
  rain: { word: 'rain' },
  snow: { word: 'snow' },
  cloud: { word: 'cloud' },
  fog: { clue: 'fog' },
  sun: { word: 'sun' },
  moon: { word: 'moon' },
  river: { word: 'river' },
  mountain: { word: 'mountain' },
  road: { clue: 'road' },
  tree: { word: 'tree' },
  bed: { clue: 'bed' },
  drum: { word: 'drum' },
  key: { word: 'key' },
  letter: { word: 'letter' },
  book: { word: 'book' },
  phone: { word: 'phone' },
  clock: { word: 'clock' },
  ball: { word: 'ball' },
  money: { word: 'money' },
  medicine: { word: 'medicine' },
};

export interface SuspectArtOptions {
  icon: DetectiveSuspectIcon;
  /** Drawn for a dark card: colours move toward the dusk, as every word picture's do. */
  dark?: boolean;
  /** Size in pixels; the drawing is square. */
  size?: number;
  /** The accessible label; without one the picture is decorative and hidden, since the board prints the name beside it. */
  title?: string;
  idPrefix?: string;
}

/** A suspect's picture on the 120-unit canvas. */
export function detectiveSuspectSvg(opts: SuspectArtOptions): string {
  const { icon, dark = false } = opts;
  const source = Object.prototype.hasOwnProperty.call(SOURCE, icon) ? SOURCE[icon] : undefined;
  if (!source) throw new RangeError(`art: no suspect picture ${String(icon)}`);
  if ('word' in source) return wordPictureSvg({ id: source.word, dark, size: opts.size, title: opts.title, idPrefix: opts.idPrefix });
  const size = opts.size ?? CANVAS;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const body = 'coat' in source ? wordPictureCoatBody(source.coat, dark) : 'kin' in source ? wordPictureKinBody(source.kin, dark) : wordPictureClueBody(source.clue, dark);
  const prefix = prefixFor(opts.idPrefix, 'suspect', icon, dark);
  const label = opts.title
    ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(opts.title)}</title>`
    : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}"${label}${body}</svg>`;
}
