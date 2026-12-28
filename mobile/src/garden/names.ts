import type { GardenBuild, GardenFamily, GardenGood, GardenKey, GardenPostcard, GardenReactionKey, GardenThingView, GardenTileKey, GardenUnlock, GardenVisitorKey, GardenWant, VisitorLike } from '@kurda/shared';
import { FIRST_PATHS, GARDEN_KINDS, inBed, isGardenGood, isTree, unlocksOn } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** A kind's Kurdish name, and its meaning in the reader's language where that differs. */
export interface Named {
  name: string;
  meaning: string | null;
}

/**
 * The words for the garden, as on the website (web/src/garden/names.ts): each kind's Kurdish name, its meaning and a
 * line about it, the families the seed shop groups kinds in, and each stage a thing reaches. Written out key by key, so
 * a missing key is a type error, not a blank.
 */
const KIND: Record<GardenKey, { name: TranslationKey; meaning: TranslationKey; about: TranslationKey }> = {
  daisies: { name: 'garden.kind.daisies.name', meaning: 'garden.kind.daisies.meaning', about: 'garden.kind.daisies.about' },
  tulips: { name: 'garden.kind.tulips.name', meaning: 'garden.kind.tulips.meaning', about: 'garden.kind.tulips.about' },
  poppies: { name: 'garden.kind.poppies.name', meaning: 'garden.kind.poppies.meaning', about: 'garden.kind.poppies.about' },
  narcissus: { name: 'garden.kind.narcissus.name', meaning: 'garden.kind.narcissus.meaning', about: 'garden.kind.narcissus.about' },
  lavender: { name: 'garden.kind.lavender.name', meaning: 'garden.kind.lavender.meaning', about: 'garden.kind.lavender.about' },
  irises: { name: 'garden.kind.irises.name', meaning: 'garden.kind.irises.meaning', about: 'garden.kind.irises.about' },
  sunflowers: { name: 'garden.kind.sunflowers.name', meaning: 'garden.kind.sunflowers.meaning', about: 'garden.kind.sunflowers.about' },
  roses: { name: 'garden.kind.roses.name', meaning: 'garden.kind.roses.meaning', about: 'garden.kind.roses.about' },
  crownImperials: { name: 'garden.kind.crownImperials.name', meaning: 'garden.kind.crownImperials.meaning', about: 'garden.kind.crownImperials.about' },
  tomatoes: { name: 'garden.kind.tomatoes.name', meaning: 'garden.kind.tomatoes.meaning', about: 'garden.kind.tomatoes.about' },
  cabbage: { name: 'garden.kind.cabbage.name', meaning: 'garden.kind.cabbage.meaning', about: 'garden.kind.cabbage.about' },
  pumpkin: { name: 'garden.kind.pumpkin.name', meaning: 'garden.kind.pumpkin.meaning', about: 'garden.kind.pumpkin.about' },
  beru: { name: 'garden.kind.beru.name', meaning: 'garden.kind.beru.meaning', about: 'garden.kind.beru.about' },
  spindar: { name: 'garden.kind.spindar.name', meaning: 'garden.kind.spindar.meaning', about: 'garden.kind.spindar.about' },
  kaj: { name: 'garden.kind.kaj.name', meaning: 'garden.kind.kaj.meaning', about: 'garden.kind.kaj.about' },
  bi: { name: 'garden.kind.bi.name', meaning: 'garden.kind.bi.meaning', about: 'garden.kind.bi.about' },
  behiv: { name: 'garden.kind.behiv.name', meaning: 'garden.kind.behiv.meaning', about: 'garden.kind.behiv.about' },
  tu: { name: 'garden.kind.tu.name', meaning: 'garden.kind.tu.meaning', about: 'garden.kind.tu.about' },
  apple: { name: 'garden.kind.apple.name', meaning: 'garden.kind.apple.meaning', about: 'garden.kind.apple.about' },
  hinar: { name: 'garden.kind.hinar.name', meaning: 'garden.kind.hinar.meaning', about: 'garden.kind.hinar.about' },
  flowerBush: { name: 'garden.kind.flowerBush.name', meaning: 'garden.kind.flowerBush.meaning', about: 'garden.kind.flowerBush.about' },
  bench: { name: 'garden.kind.bench.name', meaning: 'garden.kind.bench.meaning', about: 'garden.kind.bench.about' },
  birdhouse: { name: 'garden.kind.birdhouse.name', meaning: 'garden.kind.birdhouse.meaning', about: 'garden.kind.birdhouse.about' },
  beehive: { name: 'garden.kind.beehive.name', meaning: 'garden.kind.beehive.meaning', about: 'garden.kind.beehive.about' },
  well: { name: 'garden.kind.well.name', meaning: 'garden.kind.well.meaning', about: 'garden.kind.well.about' },
  anvil: { name: 'garden.kind.anvil.name', meaning: 'garden.kind.anvil.meaning', about: 'garden.kind.anvil.about' },
  dahol: { name: 'garden.kind.dahol.name', meaning: 'garden.kind.dahol.meaning', about: 'garden.kind.dahol.about' },
  payiz: { name: 'garden.kind.payiz.name', meaning: 'garden.kind.payiz.meaning', about: 'garden.kind.payiz.about' },
  miraz: { name: 'garden.kind.miraz.name', meaning: 'garden.kind.miraz.meaning', about: 'garden.kind.miraz.about' },
  sev: { name: 'garden.kind.sev.name', meaning: 'garden.kind.sev.meaning', about: 'garden.kind.sev.about' },
  flag: { name: 'garden.kind.flag.name', meaning: 'garden.kind.flag.meaning', about: 'garden.kind.flag.about' },
  sunStone: { name: 'garden.kind.sunStone.name', meaning: 'garden.kind.sunStone.meaning', about: 'garden.kind.sunStone.about' },
  awardCup: { name: 'garden.kind.awardCup.name', meaning: 'garden.kind.awardCup.meaning', about: 'garden.kind.awardCup.about' },
  kilim: { name: 'garden.kind.kilim.name', meaning: 'garden.kind.kilim.meaning', about: 'garden.kind.kilim.about' },
  appleCup: { name: 'garden.kind.appleCup.name', meaning: 'garden.kind.appleCup.meaning', about: 'garden.kind.appleCup.about' },
  fireBowl: { name: 'garden.kind.fireBowl.name', meaning: 'garden.kind.fireBowl.meaning', about: 'garden.kind.fireBowl.about' },
  kani: { name: 'garden.kind.kani.name', meaning: 'garden.kind.kani.meaning', about: 'garden.kind.kani.about' },
  pir: { name: 'garden.kind.pir.name', meaning: 'garden.kind.pir.meaning', about: 'garden.kind.pir.about' },
  colan: { name: 'garden.kind.colan.name', meaning: 'garden.kind.colan.meaning', about: 'garden.kind.colan.about' },
  kepir: { name: 'garden.kind.kepir.name', meaning: 'garden.kind.kepir.meaning', about: 'garden.kind.kepir.about' },
  tevn: { name: 'garden.kind.tevn.name', meaning: 'garden.kind.tevn.meaning', about: 'garden.kind.tevn.about' },
  kevokxane: { name: 'garden.kind.kevokxane.name', meaning: 'garden.kind.kevokxane.meaning', about: 'garden.kind.kevokxane.about' },
  koz: { name: 'garden.kind.koz.name', meaning: 'garden.kind.koz.meaning', about: 'garden.kind.koz.about' },
  kela: { name: 'garden.kind.kela.name', meaning: 'garden.kind.kela.meaning', about: 'garden.kind.kela.about' },
  mesk: { name: 'garden.kind.mesk.name', meaning: 'garden.kind.mesk.meaning', about: 'garden.kind.mesk.about' },
  destar: { name: 'garden.kind.destar.name', meaning: 'garden.kind.destar.meaning', about: 'garden.kind.destar.about' },
  sindoq: { name: 'garden.kind.sindoq.name', meaning: 'garden.kind.sindoq.meaning', about: 'garden.kind.sindoq.about' },
};

const FAMILY: Record<GardenFamily, TranslationKey> = {
  flower: 'garden.family.flower',
  vegetable: 'garden.family.vegetable',
  tree: 'garden.family.tree',
  fruit: 'garden.family.fruit',
  thing: 'garden.family.thing',
  rare: 'garden.family.rare',
  keepsake: 'garden.family.keepsake',
};

/**
 * A garden's name, in Kurdish in every language, with what it means where that reads differently: one's own is "your
 * garden"; somebody else's carries the name they go by.
 */
export function gardenName(t: Translate, owner?: string): Named {
  const name = owner ? t('garden.title', { name: owner }) : t('garden.titleYours');
  const meaning = owner ? t('garden.meaning', { name: owner }) : t('garden.eyebrow');
  return { name, meaning: meaning !== name ? meaning : null };
}

/** A garden named in the reader's own words, for a label or a card: "Your garden", or "Berîvan’s garden". */
export function gardenLabel(t: Translate, owner?: string): string {
  const { name, meaning } = gardenName(t, owner);
  return meaning ?? name;
}

/** The few warm words a friend may leave in a garden they visit. */
export const REACTION_WORDS: Record<GardenReactionKey, TranslationKey> = {
  lovely: 'garden.reaction.lovely',
  cozy: 'garden.reaction.cozy',
  flowers: 'garden.reaction.flowers',
  grow: 'garden.reaction.grow',
};

interface Words {
  name: TranslationKey;
  meaning: TranslationKey;
}

/** A Kurdish name and its meaning; the meaning is left out where it is the name. */
function named(t: Translate, words: Words): Named {
  const name = t(words.name);
  const meaning = t(words.meaning);
  return { name, meaning: meaning && meaning !== name ? meaning : null };
}

/** The one-line form, "Lale (Tulips)", for labels and screen readers. */
const inOne = (t: Translate, n: Named): string => (n.meaning ? t('garden.nameMeaning', { name: n.name, meaning: n.meaning }) : n.name);

export const kindNamed = (t: Translate, kind: GardenKey): Named => named(t, KIND[kind]);
export const kindLabel = (t: Translate, kind: GardenKey): string => inOne(t, kindNamed(t, kind));

/** What the oven and the mill make, and the two places themselves. */
const GOOD: Record<GardenGood, Words> = {
  bread: { name: 'garden.good.bread.name', meaning: 'garden.good.bread.meaning' },
  flour: { name: 'garden.good.flour.name', meaning: 'garden.good.flour.meaning' },
  wheat: { name: 'garden.good.wheat.name', meaning: 'garden.good.wheat.meaning' },
  kulice: { name: 'garden.good.kulice.name', meaning: 'garden.good.kulice.meaning' },
};
const BUILD: Record<GardenBuild, Words> = {
  oven: { name: 'garden.build.oven.name', meaning: 'garden.build.oven.meaning' },
  mill: { name: 'garden.build.mill.name', meaning: 'garden.build.mill.meaning' },
};

/** Where Hevalo asks for what a kind gives rather than for the kind itself: the apples of the apple tree, the honey of the hive. */
const FRUIT: Partial<Record<GardenWant, Words>> = {
  apple: { name: 'garden.want.apple.name', meaning: 'garden.want.apple.meaning' },
  beehive: { name: 'garden.want.honey.name', meaning: 'garden.want.honey.meaning' },
  tu: { name: 'garden.kind.tu.name', meaning: 'garden.want.tu.meaning' },
  hinar: { name: 'garden.kind.hinar.name', meaning: 'garden.want.hinar.meaning' },
};

export const wantNamed = (t: Translate, want: GardenWant): Named => named(t, isGardenGood(want) ? GOOD[want] : (FRUIT[want] ?? KIND[want]));
export const wantLabel = (t: Translate, want: GardenWant): string => inOne(t, wantNamed(t, want));
export const buildNamed = (t: Translate, build: GardenBuild): Named => named(t, BUILD[build]);
export const buildLabel = (t: Translate, build: GardenBuild): string => inOne(t, buildNamed(t, build));
export const cartNamed = (t: Translate): Named => named(t, { name: 'garden.cart.name', meaning: 'garden.cart.meaning' });
export const cartLabel = (t: Translate): string => inOne(t, cartNamed(t));

/** What Hevalo would like, or the animal that asks, said in the reader's language: "Hevalo would like: Tulips, Bread". */
export function wantsLine(t: Translate, wants: readonly GardenWant[], who?: GardenVisitorKey): string {
  const what = wants.map((want) => wantNamed(t, want)).map((n) => n.meaning ?? n.name).join(', ');
  if (!who) return t('garden.ask.wants', { what });
  const animal = visitorNamed(t, who);
  return t('garden.ask.whoWants', { who: animal.meaning ?? animal.name, what });
}

/** A Kurdish line, with what it means under it where the reader's language is another one. */
export const withMeaning = (line: string, meaning: string | null): string => (meaning && meaning !== line ? `${line}\n${meaning}` : line);

export const kindAbout = (t: Translate, kind: GardenKey): string => t(KIND[kind].about);

export const familyName = (t: Translate, family: GardenFamily): string => t(FAMILY[family]);

/** Where a thing has got to: a bed's seeds, sprouts and bloom or ripeness, a tree's three stages, the well full or filling; nothing for what stands. */
export function stageWords(t: Translate, thing: Pick<GardenThingView, 'kind' | 'stage' | 'ready'>): string | null {
  const family = GARDEN_KINDS[thing.kind].family;
  if (thing.kind === 'well') return thing.ready ? t('garden.well.ready') : t('garden.well.filling');
  if (thing.ready) return t('garden.ready');
  if (inBed(thing.kind)) {
    if (thing.stage === 0) return t('garden.stage.seeds');
    if (thing.stage === 1) return t('garden.stage.sprouted');
    return family === 'vegetable' ? t('garden.stage.ripe') : t('garden.stage.bloomed');
  }
  if (isTree(thing.kind)) return thing.stage === 0 ? t('garden.stage.sapling') : thing.stage === 1 ? t('garden.stage.young') : t('garden.stage.grown');
  return null;
}

/** What the progress under a thing is toward: its next stage or its next crop. */
export function towardWords(t: Translate, thing: GardenThingView, number: (n: number) => string): string | null {
  if (!thing.toward) return null;
  const done = number(thing.toward.done);
  const of = number(thing.toward.of);
  if (isTree(thing.kind) && thing.stage === 2) return t('garden.toward.crop', { done, of });
  return t('garden.toward.stage', { done, of });
}

/** A harvest kind's daily gems, as on the website: full, waiting in the shed, what it gathers once grown, or now. */
export function dailyWords(t: Translate, thing: GardenThingView, number: (n: number) => string): string {
  const count = number(thing.perDay);
  if (thing.full) return t('garden.daily.full');
  if (thing.u === null) return t('garden.daily.shed', { count });
  if (thing.stage < 2) return t(GARDEN_KINDS[thing.kind].family === 'vegetable' ? 'garden.daily.crop' : 'garden.daily.tree', { count });
  return thing.ready ? t('garden.daily.now', { count }) : t('garden.daily.next');
}

const TILE: Record<GardenTileKey, TranslationKey> = {
  gravel: 'garden.tile.gravel',
  steppingStones: 'garden.tile.steppingStones',
  cobbles: 'garden.tile.cobbles',
  bricks: 'garden.tile.bricks',
  deck: 'garden.tile.deck',
  flagstones: 'garden.tile.flagstones',
  blueTiles: 'garden.tile.blueTiles',
  mosaic: 'garden.tile.mosaic',
};

/** A kind of tile, in the reader's language. */
export const tileName = (t: Translate, kind: GardenTileKey): string => t(TILE[kind]);

const VISITOR: Record<GardenVisitorKey, { name: TranslationKey; meaning: TranslationKey; came: TranslationKey }> = {
  butterflies: { name: 'garden.visitor.butterflies.name', meaning: 'garden.visitor.butterflies.meaning', came: 'garden.visitor.butterflies.came' },
  hedgehog: { name: 'garden.visitor.hedgehog.name', meaning: 'garden.visitor.hedgehog.meaning', came: 'garden.visitor.hedgehog.came' },
  hoopoe: { name: 'garden.visitor.hoopoe.name', meaning: 'garden.visitor.hoopoe.meaning', came: 'garden.visitor.hoopoe.came' },
  tortoise: { name: 'garden.visitor.tortoise.name', meaning: 'garden.visitor.tortoise.meaning', came: 'garden.visitor.tortoise.came' },
  cat: { name: 'garden.visitor.cat.name', meaning: 'garden.visitor.cat.meaning', came: 'garden.visitor.cat.came' },
  partridge: { name: 'garden.visitor.partridge.name', meaning: 'garden.visitor.partridge.meaning', came: 'garden.visitor.partridge.came' },
  stork: { name: 'garden.visitor.stork.name', meaning: 'garden.visitor.stork.meaning', came: 'garden.visitor.stork.came' },
  nightingale: { name: 'garden.visitor.nightingale.name', meaning: 'garden.visitor.nightingale.meaning', came: 'garden.visitor.nightingale.came' },
  hen: { name: 'garden.visitor.hen.name', meaning: 'garden.visitor.hen.meaning', came: 'garden.visitor.hen.came' },
  frog: { name: 'garden.visitor.frog.name', meaning: 'garden.visitor.frog.meaning', came: 'garden.visitor.frog.came' },
  duck: { name: 'garden.visitor.duck.name', meaning: 'garden.visitor.duck.meaning', came: 'garden.visitor.duck.came' },
  ladybird: { name: 'garden.visitor.ladybird.name', meaning: 'garden.visitor.ladybird.meaning', came: 'garden.visitor.ladybird.came' },
  woodpecker: { name: 'garden.visitor.woodpecker.name', meaning: 'garden.visitor.woodpecker.meaning', came: 'garden.visitor.woodpecker.came' },
  hare: { name: 'garden.visitor.hare.name', meaning: 'garden.visitor.hare.meaning', came: 'garden.visitor.hare.came' },
};

/** A visiting animal's Kurdish name, and its meaning where that differs, as the kinds are named. */
export function visitorNamed(t: Translate, kind: GardenVisitorKey): Named {
  const name = t(VISITOR[kind].name);
  const meaning = t(VISITOR[kind].meaning);
  return { name, meaning: meaning && meaning !== name ? meaning : null };
}

/** The one-line form, "Jûjî (Hedgehog)". */
export function visitorLabel(t: Translate, kind: GardenVisitorKey): string {
  const n = visitorNamed(t, kind);
  return n.meaning ? t('garden.nameMeaning', { name: n.name, meaning: n.meaning }) : n.name;
}

/** What a postcard shows, by its Kurdish name, and the sentence on it. */
export function cardNamed(t: Translate, card: GardenPostcard): Named {
  const name = t(`garden.card.${card}.name`);
  const meaning = t(`garden.card.${card}.meaning`);
  return { name, meaning: meaning && meaning !== name ? meaning : null };
}
export const cardText = (t: Translate, card: GardenPostcard): string => t(`garden.card.${card}.text`);
/** The same for a screen reader: the Kurdish name, with its meaning where that differs. */
export function cardLabel(t: Translate, card: GardenPostcard): string {
  const n = cardNamed(t, card);
  return n.meaning ? t('garden.nameMeaning', { name: n.name, meaning: n.meaning }) : n.name;
}

/** What an animal likes, named as the shop, the stones or the mill name it. */
export const likeNamed = (t: Translate, like: VisitorLike): Named =>
  like === 'flower' ? named(t, { name: 'garden.like.flower.name', meaning: 'garden.like.flower.meaning' }) : like === 'mill' ? buildNamed(t, like) : like === 'wheat' ? wantNamed(t, like) : kindNamed(t, like);

/** The line that greets an animal the first time it comes. */
export const visitorCame = (t: Translate, kind: GardenVisitorKey): string => t(VISITOR[kind].came);

/** What each learning day of the first week brings, said once when it comes. */
const NEW_IN: Record<GardenUnlock, TranslationKey> = {
  gift: 'garden.new.gift',
  pourAll: 'garden.new.pourAll',
  visitors: 'garden.new.visitors',
  paths: 'garden.new.paths',
  move: 'garden.new.move',
  shed: 'garden.new.shed',
  week: 'garden.new.week',
  shop: 'garden.new.shop',
};

/** The lines for what learning day `days` brings to the garden; none for a day that brings nothing. */
export const newOnDay = (t: Translate, days: number, number: (n: number) => string): string[] =>
  unlocksOn(days).map((what) => t(NEW_IN[what], { count: number(FIRST_PATHS.count) }));

/** Names in a row, one that comes several times said once with how many: "Sêv × 2, Tû". */
export function counted(names: readonly string[], number: (n: number) => string): string {
  const many = new Map<string, number>();
  for (const name of names) many.set(name, (many.get(name) ?? 0) + 1);
  return [...many].map(([name, n]) => (n > 1 ? `${name} × ${number(n)}` : name)).join(', ');
}
