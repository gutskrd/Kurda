/**
 * Detektîf's suspects that no character plays, drawn as the animal or thing they are: a catalogue word's picture where
 * there is one (word-pictures.ts), the same animal in the coat its story gives it (a black dog, a golden snake), the
 * road's own animals for Zerê, the white goat and the ram, and a few painted for the cases alone (bees, wind, fog, a
 * mountain road, a bed). The case board shows one where a person's portrait would be.
 */
import type { DetectiveSuspectIcon } from '../games/detective/rules.js';
import { CANVAS, escapeXml, hashOf, n2, prefixFor } from './svg.js';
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

/** The coats a stranger may wear, muted so the board's red ink and pins stay the loudest colour on it. */
const STRANGER_COATS: readonly (readonly [coat: string, fold: string])[] = [
  ['#5b6f82', '#4a5b6b'],
  ['#7a5a44', '#634837'],
  ['#55705a', '#455c49'],
  ['#8a6d3b', '#715830'],
  ['#6b6f76', '#575a60'],
  ['#8b4f45', '#723f37'],
];
const STRANGER_SHADOW = '#2f3338';
const STRANGER_CARD = '#f2ede2';

export interface StrangerArtOptions {
  /** The suspect's id: the same suspect always wears the same coat and collar. */
  seed: string;
  size?: number;
  title?: string;
  idPrefix?: string;
}

/**
 * A suspect no character plays and no animal stands for: a shadowed head and shoulders in a coat of their own, holding
 * the blank name card of a mugshot, on which the board prints their initial. The lineup wall behind is the board's.
 */
export function detectiveStrangerSvg(opts: StrangerArtOptions): string {
  const size = opts.size ?? CANVAS;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const n = parseInt(hashOf(`stranger|${opts.seed}`), 36);
  const [coat, fold] = STRANGER_COATS[n % STRANGER_COATS.length]!;
  const collar = Math.floor(n / STRANGER_COATS.length) % 3;
  const head = [
    '<ellipse cx="60" cy="49" rx="19" ry="22"',
    '<ellipse cx="60" cy="48" rx="21" ry="21"',
    '<ellipse cx="60" cy="50" rx="18" ry="23"',
  ][Math.floor(n / 18) % 3]!;
  const collars = [
    // a V of the shirt beneath
    `<path d="M49 84 L60 101 L71 84 Z" fill="${STRANGER_SHADOW}"/>`,
    // a round neck with the coat's fold beside it
    `<path d="M47 85 C50 94 70 94 73 85 Z" fill="${STRANGER_SHADOW}"/><path d="M30 92 C36 88 42 86 47 85 C46 92 43 100 40 106 Z" fill="${fold}"/>`,
    // a jacket's lapels
    `<path d="M50 84 L60 99 L70 84 Z" fill="${STRANGER_SHADOW}"/><path d="M45 85 L52 84 L60 99 L50 110 Z" fill="${fold}"/><path d="M75 85 L68 84 L60 99 L70 110 Z" fill="${fold}"/>`,
  ][collar]!;
  const body =
    `<path d="M8 120 C10 101 22 89 44 85 L76 85 C98 89 110 101 112 120 Z" fill="${coat}"/>` +
    `<path d="M51 66 L69 66 L69 86 C65 91 55 91 51 86 Z" fill="${STRANGER_SHADOW}"/>` +
    collars +
    `${head} fill="${STRANGER_SHADOW}"/>` +
    `<path d="M42 97 L53 86 M78 97 L67 86" fill="none" stroke="${STRANGER_SHADOW}" stroke-width="1.5" stroke-linecap="round"/>` +
    `<rect x="35" y="96" width="50" height="22" rx="3" fill="${STRANGER_CARD}" stroke="${STRANGER_SHADOW}" stroke-width="2"/>`;
  const prefix = prefixFor(opts.idPrefix, 'stranger', opts.seed);
  const label = opts.title
    ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(opts.title)}</title>`
    : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}"${label}${body}</svg>`;
}
