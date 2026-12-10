import type { GardenFamily, GardenKey, GardenThingView } from '@kurda/shared';
import { GARDEN_KINDS, inBed, isTree } from '@kurda/shared';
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
  payiz: { name: 'garden.kind.payiz.name', meaning: 'garden.kind.payiz.meaning', about: 'garden.kind.payiz.about' },
  miraz: { name: 'garden.kind.miraz.name', meaning: 'garden.kind.miraz.meaning', about: 'garden.kind.miraz.about' },
  sev: { name: 'garden.kind.sev.name', meaning: 'garden.kind.sev.meaning', about: 'garden.kind.sev.about' },
  flag: { name: 'garden.kind.flag.name', meaning: 'garden.kind.flag.meaning', about: 'garden.kind.flag.about' },
  sunStone: { name: 'garden.kind.sunStone.name', meaning: 'garden.kind.sunStone.meaning', about: 'garden.kind.sunStone.about' },
  awardCup: { name: 'garden.kind.awardCup.name', meaning: 'garden.kind.awardCup.meaning', about: 'garden.kind.awardCup.about' },
  kilim: { name: 'garden.kind.kilim.name', meaning: 'garden.kind.kilim.meaning', about: 'garden.kind.kilim.about' },
  appleCup: { name: 'garden.kind.appleCup.name', meaning: 'garden.kind.appleCup.meaning', about: 'garden.kind.appleCup.about' },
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

/** A kind's Kurdish name and its meaning; the meaning is left out where it is the name. */
export function kindNamed(t: Translate, kind: GardenKey): Named {
  const name = t(KIND[kind].name);
  const meaning = t(KIND[kind].meaning);
  return { name, meaning: meaning && meaning !== name ? meaning : null };
}

/** The one-line form, "Lale (Tulips)", for labels and screen readers. */
export function kindLabel(t: Translate, kind: GardenKey): string {
  const n = kindNamed(t, kind);
  return n.meaning ? t('garden.nameMeaning', { name: n.name, meaning: n.meaning }) : n.name;
}

export const kindAbout = (t: Translate, kind: GardenKey): string => t(KIND[kind].about);

export const familyName = (t: Translate, family: GardenFamily): string => t(FAMILY[family]);

/** Where a thing has got to: a bed's seeds, sprouts and bloom or ripeness, a tree's three stages; nothing for what stands. */
export function stageWords(t: Translate, thing: Pick<GardenThingView, 'kind' | 'stage' | 'ready'>): string | null {
  const family = GARDEN_KINDS[thing.kind].family;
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
