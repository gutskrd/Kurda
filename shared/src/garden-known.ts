/**
 * What an app knows how to draw of a garden the server sends. The garden gains things, tiles and looks over the years,
 * and a phone that has not been updated meets them in its own garden, a friend's, or on a card: it leaves out what it
 * has no picture for and shows the rest, so an older app never fails over a newer thing.
 */
import { knownAsking } from './garden-asks.js';
import { isPostcard } from './garden-postcards.js';
import { isGardenKey, type GardenGlimpse, type MyGarden } from './garden.js';
import { isGardenTheme } from './garden-themes.js';
import { isGardenTileKey } from './garden-tiles.js';
import { isGardenReaction } from './garden-visits.js';
import { isVisitor } from './garden-visitors.js';

/** `list` itself when everything in it is known, so what is drawn from it is not drawn again. */
function only<T>(list: T[], known: (one: T) => boolean): T[] {
  return list.every(known) ? list : list.filter(known);
}

type Drawn = Pick<MyGarden, 'theme' | 'themes' | 'visits' | 'asking' | 'visitors' | 'cards'> & { things: Array<{ kind: string }>; tiles?: Array<{ kind: string }> };

/** The garden without what this app cannot draw; a look it does not know is shown as the default one. */
export function knownGarden<G extends GardenGlimpse | MyGarden>(garden: G): G {
  const g: Drawn = garden;
  return {
    ...garden,
    things: only(g.things, (x) => isGardenKey(x.kind)),
    ...(g.tiles ? { tiles: only(g.tiles, (x) => isGardenTileKey(x.kind)) } : {}),
    ...(g.theme === undefined || isGardenTheme(g.theme) ? {} : { theme: 'default' }),
    ...(g.asking ? { asking: knownAsking(g.asking) } : {}),
    ...(g.visitors ? { visitors: only(g.visitors, isVisitor) } : {}),
    ...(g.cards ? { cards: { kept: only(g.cards.kept, (x) => isPostcard(x.card)), waiting: isPostcard(g.cards.waiting) ? g.cards.waiting : null } } : {}),
    ...(g.themes ? { themes: only(g.themes, isGardenTheme) } : {}),
    ...(g.visits ? { visits: g.visits.map((v) => (v.reaction === null || isGardenReaction(v.reaction) ? v : { ...v, reaction: null })) } : {}),
  };
}
