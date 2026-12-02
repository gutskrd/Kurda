/**
 * The scene behind Home's "Today" card: the lesson road's valley (valley.ts) under the sky of the learner's own hour
 * (`treeSkyAt`, the tree scene's `SKIES`), with soft hills, the road winding up into them and two poplars. It is quiet on
 * purpose, so words sit on it: the land takes on the sky's light, and on a dark screen the land and sky are blended toward
 * the app's dusk while the sun or moon stays warm. The square picture is composed about its middle line, as the profile
 * horizon is; the card lays it across its width and shows a band through the middle, where the hills sit whatever the
 * card's shape, with the sun or moon in the upper far corner beside the greeting.
 */
import { Drawing, checkSize, linearAt, mix, n, prefixFor, radialAt, seeded, type Pt } from './svg.js';
import { SKIES, type TreeSky } from './tree-scene.js';
import { VALLEY, dusk, ellipsePath, fill, poplar, smoothPath, warm } from './valley.js';

export interface TodaySceneOptions {
  /** The hour's sky: dawn, day, dusk or night (`treeSkyAt`). */
  sky: TreeSky;
  /** For a dark screen: the whole scene blended toward the app's dusk. */
  dark?: boolean;
  /** Size in points or CSS pixels; the drawing is square. */
  size?: number;
  /** The accessible label; empty where it only sits behind the card's words. */
  title?: string;
  idPrefix?: string;
}

/** How far the land takes on the sky's ridge colours at each hour: barely by day, mostly by night. */
const LAND_TO_SKY: Record<TreeSky, number> = { dawn: 0.32, day: 0.12, dusk: 0.48, night: 0.74 };

/** How far a dark screen pulls the scene toward the dusk, so its brightest sky stays under the card's words. */
const DARK_CALM = 0.42;

/** Rolling hills about `base`, up to `rise` high, across the picture and filled down to its foot. */
function hills(base: number, rise: number, step: number, rand: () => number): string {
  const top: Pt[] = [];
  for (let x = -12; x <= 132; x += step) top.push([x, base - rise * (0.35 + rand() * 0.65)]);
  const line = smoothPath(top);
  return `${line}L132 120L-12 120Z`;
}

/** The scene behind the "Today" card, as an SVG. */
export function todaySceneSvg(opts: TodaySceneOptions): string {
  const size = checkSize(opts.size, 360);
  const dark = opts.dark === true;
  const sky = SKIES[opts.sky];
  const dr = new Drawing(prefixFor(opts.idPrefix, 'today', opts.sky, dark));
  const rand = seeded(`today:${opts.sky}`);
  const calm = (hex: string): string => dusk(hex, dark, DARK_CALM);
  const land = (hex: string, ridge: number): string => calm(mix(hex, sky.ridges[ridge] ?? sky.ridges[2], LAND_TO_SKY[opts.sky]));

  // The air, deepest at the top and palest over the hills.
  const air = dr.id('a');
  dr.def(linearAt(air, [[0, calm(sky.air[0])], [0.62, calm(sky.air[1])], [1, calm(sky.air[2])]], 0, 22, 0, 70));
  dr.add(`<rect x="0" y="0" width="120" height="120" fill="url(#${air})"/>`);

  if (opts.sky === 'night' || opts.sky === 'dusk') {
    // A few stars, more of them at night.
    let dots = '';
    for (let i = 0; i < (opts.sky === 'night' ? 16 : 5); i++) {
      dots += ellipsePath(6 + rand() * 108, 30 + rand() * 22, 0.32, 0.32);
    }
    dr.add(`<path d="${dots}" fill="#ffffff" opacity="${dark ? '0.55' : '0.8'}"/>`);
  }

  // The sun or moon in the upper far corner, on the greeting's line and clear of the drawings and numbers under it.
  const [, , , orbColour, haloColour] = sky.orb;
  const ox = 110;
  const oy = 30;
  const or = opts.sky === 'night' ? 3.4 : 4.2;
  const halo = dr.id('h');
  dr.def(radialAt(halo, [[0, warm(haloColour, dark), 0.55], [0.45, warm(haloColour, dark), 0.2], [1, warm(haloColour, dark), 0]], ox, oy, or * 4));
  dr.add(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or * 4)}" fill="url(#${halo})"/>`);
  if (opts.sky === 'night') {
    // A young moon's horn: an outer arc and a shallower arc back, the edge of its shadow.
    const horn = `M${n(ox)} ${n(oy - or)}A${n(or)} ${n(or)} 0 1 0 ${n(ox)} ${n(oy + or)}A${n(or * 1.35)} ${n(or * 1.35)} 0 0 1 ${n(ox)} ${n(oy - or)}Z`;
    dr.add(`<path d="${horn}" fill="${warm(orbColour, dark)}" transform="rotate(-24 ${n(ox)} ${n(oy)})"/>`);
  } else {
    dr.add(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or)}" fill="${warm(orbColour, dark)}"/>`);
  }

  // A cloud or two by day and at dawn, flat and soft; a dark screen's sky is calm enough without them.
  if (!dark && (opts.sky === 'day' || opts.sky === 'dawn')) {
    const [body, under] = sky.cloud;
    for (const [cx, cy, w] of [
      [56, 33, 9],
      [78, 29, 6],
    ] as const) {
      dr.add(fill(`${ellipsePath(cx, cy + 1.2, w, 1.8)}`, calm(under)));
      dr.add(fill(`${ellipsePath(cx - w * 0.3, cy, w * 0.55, 2.6)}${ellipsePath(cx + w * 0.25, cy - 0.6, w * 0.5, 3.1)}`, calm(body)));
    }
  }

  // Hills, paler with distance, then the near land the road climbs.
  dr.add(fill(hills(66, 6, 18, rand), land(VALLEY.far, 0)));
  dr.add(fill(hills(72, 5, 22, rand), land(VALLEY.mid, 1)));
  const ground = land(VALLEY.meadow, 2);
  dr.add(fill(`M-12 82C20 76 48 79 70 77C92 75 110 72 132 74L132 120L-12 120Z`, land(VALLEY.near, 2)));
  dr.add(fill(`M-12 88C24 84 60 87 84 85C104 83 118 82 132 83L132 120L-12 120Z`, ground));
  // The road, from the near corner up into the hills.
  dr.add(fill(`M18 120C26 106 44 96 62 90C70 87 76 84 80 81L83 81.6C80 85 74 89 67 92.5C50 100 36 109 30 120Z`, land(VALLEY.path, 1)));
  // Two poplars by the road's bend, their shade cast on the land.
  const leaf = { face: land(VALLEY.poplar, 2), light: land(VALLEY.poplarLight, 2), shade: land(VALLEY.poplarShade, 2) };
  const shade = land(VALLEY.meadowShade, 2);
  dr.add(poplar(100, 82, 0.2, leaf, shade));
  dr.add(poplar(106, 83, 0.15, leaf, shade));
  return dr.svg(size, opts.title ?? '');
}
