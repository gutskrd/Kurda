/**
 * The gifts' pictures, painted as gouache on cut paper (gift-paint.ts): a glass of tea, a cup of coffee on a kilim, a
 * rose, a sleeping kitten, a rowing boat with its lantern, a village house, the full moon and the galaxy. Each must read
 * as one clear shape at 48 px in a chat line and keep its small details for the 240 px unwrap. One drawing serves the
 * light page and the dark, so pale things carry a warm edge and night skies are cut out as a patch of their own.
 * Hevalo+ given as a gift has its pictures here too (plus-gift.ts), so its files are served and moved as any gift's.
 * New gifts go on the end of `GIFT_ART_IDS`, so each picture's file keeps its name.
 */
import { Drawing, checkSize, prefixFor, seeded } from './svg.js';
import { type Rnd } from './gift-paint.js';
import { GiftCanvas } from './gift-canvas.js';
import { paintPlusGift, type PlusGiftTerm } from './plus-gift.js';
import { GIFT_LOOP_SCALE } from './gift-loop.js';
import { giftLoopOf } from './gift-loops.js';
import { ask, hesp, kevok, kew, pezkovi, pisik } from './gift-art-animals.js';
import { tac } from './gift-art-crown.js';
import { beybun, desteGul, gul, lale, nergiz, sosin } from './gift-art-flowers.js';
import { belem, gemi, kelek, kon, kosk, mal } from './gift-art-homes.js';
import { keleh } from './gift-art-castle.js';
import { heyv, kadiz, keskesor, pet, roj, sterk } from './gift-art-sky.js';
import { kawa, sahmaran } from './gift-art-lore.js';
import { cay, def, qehwe, saz, semawer, sev, sevMexek } from './gift-art-warm.js';

/** The gifts drawn so far, in the order their files are numbered. */
export const GIFT_ART_IDS = [
  'cay', 'qehwe', 'gul', 'pisik', 'belem', 'mal', 'heyv', 'kadiz', 'beybun', 'sev', 'lale', 'nergiz', 'kevok', 'sosin', 'kew', 'semawer',
  'def', 'deste-gul', 'sterk', 'kelek', 'saz', 'ask', 'keskesor', 'pezkovi', 'pet', 'hesp', 'kon', 'gemi', 'kosk', 'keleh', 'roj', 'kawa',
  'sahmaran', 'sev-mexek', 'plus-month', 'plus-year', 'tac',
] as const;
export type GiftArtId = (typeof GIFT_ART_IDS)[number];

export function isGiftArtId(id: string): id is GiftArtId {
  return (GIFT_ART_IDS as readonly string[]).includes(id);
}

/** What each picture shows: its label until an app passes a translated one. */
const LABELS: Readonly<Record<GiftArtId, string>> = {
  cay: 'A glass of tea on its saucer',
  qehwe: 'A cup of Kurdish coffee on a kilim',
  gul: 'A red rose tied with twine',
  pisik: 'A kitten asleep on a cushion',
  belem: 'A rowing boat with a lantern',
  mal: 'A village house with a flat roof',
  heyv: 'The full moon over the mountains',
  kadiz: 'The galaxy',
  beybun: 'A sprig of chamomile in a little clay jug',
  sev: 'A red apple with its leaves',
  lale: 'Red mountain tulips',
  nergiz: 'A bunch of narcissus tied with a ribbon',
  kevok: 'A pigeon with a letter on a blossoming branch',
  sosin: 'A purple iris',
  kew: 'A partridge on a rock',
  semawer: 'A samovar with glasses of tea on a tray',
  def: 'A frame drum with a henna star on its skin',
  'deste-gul': 'A bouquet of roses, tulips and narcissus wrapped in paper',
  sterk: 'A shooting star',
  kelek: 'A raft of logs and skins on the river',
  saz: 'A tembûr',
  ask: 'Hevalo the deer in a meadow',
  keskesor: 'A rainbow over the hills',
  pezkovi: 'A wild goat on a rock',
  pet: 'The Newroz fire',
  hesp: 'A horse with a woven saddle cloth',
  kon: 'A black tent of the nomads',
  gemi: 'A sailing ship',
  kosk: 'A stone mansion with arches',
  keleh: 'A castle on a hill',
  roj: 'The sun',
  kawa: 'Kawa’s hammer of Damascus steel on a stone, embers at its foot',
  sahmaran: 'A framed folk painting of Şahmaran, queen of the serpents',
  'sev-mexek': 'An apple stuck all over with cloves but for a heart, given for love',
  'plus-month': 'Hevalo+ for a month: the gold rosette tied with a teal bow',
  'plus-year': 'Hevalo+ for a year: the gold rosette set with twelve beads on a velvet cushion',
  tac: 'A gold crown set with a ruby, the Kurdish sun and an emerald, a pearl on each point',
};

/** The picture of each Hevalo+ gift among the gifts'. */
export const PLUS_GIFT_ART: Readonly<Record<PlusGiftTerm, GiftArtId>> = { month: 'plus-month', year: 'plus-year' };

/** A picture's file under /cosmetics, named as the shop's drawn art is: its place in the list, then its id. */
export function giftArtKey(id: GiftArtId): string {
  return `gifts/made-${String(GIFT_ART_IDS.indexOf(id) + 1).padStart(2, '0')}-${id}.png`;
}

export interface GiftArtOptions {
  id: GiftArtId;
  size?: number;
  title?: string;
  idPrefix?: string;
}

/** A gift's picture on its own transparent square: the first frame of its round, when it has one. */
export function giftArtSvg(opts: GiftArtOptions): string {
  const id = opts.id;
  if (!isGiftArtId(id)) throw new RangeError(`art: no gift picture ${String(id)}`);
  const size = checkSize(opts.size, 120);
  return painted(id, prefixFor(opts.idPrefix, 'gift', id)).svg(size, opts.title ?? LABELS[id]);
}

function painted(id: GiftArtId, prefix: string): Drawing {
  const loop = giftLoopOf(id);
  const dr = loop ? new GiftCanvas(prefix, loop) : new Drawing(prefix);
  PAINTERS[id](dr, seeded(`gift|${id}`));
  return dr;
}

/** A gift's round cut into its parts as the files hold them: the base (null when it has none of its own) and each layer. */
export interface GiftLoopParts {
  base: string | null;
  layers: ReadonlyArray<{ name: string; svg: string }>;
  /** The layers the drawing painted, in its order, and whether it painted anything under them. */
  painted: readonly string[];
  hasBase: boolean;
}

export function giftLoopParts(id: GiftArtId, scale = GIFT_LOOP_SCALE): GiftLoopParts {
  const loop = giftLoopOf(id);
  if (!loop) throw new RangeError(`art: gift ${id} has no round`);
  const dr = painted(id, prefixFor(undefined, 'gift', id)) as GiftCanvas;
  return {
    base: loop.base === 'own' ? dr.partSvg('base', scale) : null,
    layers: loop.layers.map((l) => ({ name: l.name, svg: dr.partSvg(l.name, scale) })),
    painted: dr.layers(),
    hasBase: dr.hasBase(),
  };
}

const PAINTERS: Readonly<Record<GiftArtId, (dr: Drawing, rnd: Rnd) => void>> = {
  cay, qehwe, gul, pisik, belem, mal, heyv, kadiz, beybun, sev, lale, nergiz, kevok, sosin, kew, semawer,
  def, 'deste-gul': desteGul, sterk, kelek, saz, ask, keskesor, pezkovi, pet, hesp, kon, gemi, kosk, keleh, roj, kawa, sahmaran, 'sev-mexek': sevMexek, tac,
  // drawn with their own seed, so each is the very picture plus-gift.ts draws
  'plus-month': (dr) => paintPlusGift(dr as GiftCanvas, 'month'),
  'plus-year': (dr) => paintPlusGift(dr as GiftCanvas, 'year'),
};
