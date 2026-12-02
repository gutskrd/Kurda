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
  /** The twinkling stars and drifting motes (`TODAY_SCENE_LIFE`); left out where the app draws them itself. */
  life?: boolean;
  /** One part of the scene for a layer of its own, or the whole of it (`TodaySceneLayer`). */
  layer?: TodaySceneLayer;
  idPrefix?: string;
}

/** How far the land takes on the sky's ridge colours at each hour: barely by day, mostly by night. */
const LAND_TO_SKY: Record<TreeSky, number> = { dawn: 0.32, day: 0.12, dusk: 0.48, night: 0.74 };

/** How far a dark screen pulls the scene toward the dusk, so its brightest sky stays under the card's words. */
const DARK_CALM = 0.5;

/**
 * Where the scene's slow life is: three stars that twinkle at night, in the sky between the greeting and the sun, and
 * three motes of light that drift up off the land by day. The website moves them by their class; the phone draws its
 * own over the same places, so the drawing leaves them out when asked (`life: false`).
 */
export const TODAY_SCENE_LIFE = {
  stars: [
    [54, 28],
    [72, 31],
    [90, 26],
  ],
  motes: [
    [62, 86],
    [88, 79],
    [97, 75],
  ],
} as const satisfies Record<'stars' | 'motes', readonly (readonly [number, number])[]>;

/** Rolling hills about `base`, up to `rise` high, across the picture and filled down to its foot. */
function hills(base: number, rise: number, step: number, rand: () => number): string {
  const top: Pt[] = [];
  for (let x = -12; x <= 132; x += step) top.push([x, base - rise * (0.35 + rand() * 0.65)]);
  const line = smoothPath(top);
  return `${line}L132 120L-12 120Z`;
}

/**
 * The parts of the scene: the `land` (the sky's air, the hills, the road and the trees) and the `light` (the sun or moon
 * with its glow, the clouds by it and the stars that twinkle). A card dims the land under its words and lets the light
 * shine stronger, so it draws them as two layers; `all` is both in one picture.
 */
export type TodaySceneLayer = 'all' | 'land' | 'light';

/** The scene behind the "Today" card, as an SVG. */
export function todaySceneSvg(opts: TodaySceneOptions): string {
  const size = checkSize(opts.size, 360);
  const dark = opts.dark === true;
  const layer = opts.layer ?? 'all';
  const sky = SKIES[opts.sky];
  const dr = new Drawing(prefixFor(opts.idPrefix, 'today', opts.sky, dark));
  const rand = seeded(`today:${opts.sky}`);
  const calm = (hex: string): string => dusk(hex, dark, DARK_CALM);
  const land = (hex: string, ridge: number): string => calm(mix(hex, sky.ridges[ridge] ?? sky.ridges[2], LAND_TO_SKY[opts.sky]));
  // Every part is worked out whichever layer is asked for, so ids and the seeded shapes are the same in both layers.
  const shown = (part: 'land' | 'light'): boolean => layer === 'all' || layer === part;
  const lit: string[] = [];
  const glowDefs: string[] = [];
  const onLand = (markup: string): void => {
    if (shown('land')) dr.add(markup);
  };
  const landDef = (markup: string): void => {
    if (shown('land')) dr.def(markup);
  };

  // The air, deepest at the top and palest over the hills.
  const air = dr.id('a');
  landDef(linearAt(air, [[0, calm(sky.air[0])], [0.62, calm(sky.air[1])], [1, calm(sky.air[2])]], 0, 22, 0, 70));
  onLand(`<rect x="0" y="0" width="120" height="120" fill="url(#${air})"/>`);

  if (opts.sky === 'night' || opts.sky === 'dusk') {
    // A few stars, more of them at night.
    let dots = '';
    for (let i = 0; i < (opts.sky === 'night' ? 16 : 5); i++) {
      dots += ellipsePath(6 + rand() * 108, 30 + rand() * 22, 0.32, 0.32);
    }
    onLand(`<path d="${dots}" fill="#ffffff" opacity="${dark ? '0.55' : '0.8'}"/>`);
  }

  // The sun or moon in the upper far corner, on the greeting's line and clear of the drawings and numbers under it: a
  // warm disc in a wide soft halo and a brighter glow close round it, lit on a dark screen as on a light one.
  const [, , , orbColour, haloColour] = sky.orb;
  const ox = 110;
  const oy = 30;
  const or = opts.sky === 'night' ? 3.4 : 4.2;
  const glow = warm(haloColour, dark);
  const halo = dr.id('h');
  glowDefs.push(radialAt(halo, [[0, glow, 0.6], [0.3, glow, 0.26], [1, glow, 0]], ox, oy, or * 7));
  lit.push(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or * 7)}" fill="url(#${halo})"/>`);
  const near = dr.id('n');
  glowDefs.push(radialAt(near, [[0, warm(orbColour, dark), 0.9], [0.55, glow, 0.45], [1, glow, 0]], ox, oy, or * 2.2));
  lit.push(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or * 2.2)}" fill="url(#${near})"/>`);
  if (opts.sky === 'night') {
    // A young moon's horn: an outer arc and a shallower arc back, the edge of its shadow.
    const horn = `M${n(ox)} ${n(oy - or)}A${n(or)} ${n(or)} 0 1 0 ${n(ox)} ${n(oy + or)}A${n(or * 1.35)} ${n(or * 1.35)} 0 0 1 ${n(ox)} ${n(oy - or)}Z`;
    lit.push(`<path d="${horn}" fill="${warm(orbColour, dark)}" transform="rotate(-24 ${n(ox)} ${n(oy)})"/>`);
  } else {
    lit.push(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or)}" fill="${warm(orbColour, dark)}"/>`);
  }

  // A cloud or two by day and at dawn, flat and soft, up with the sun on the greeting's line, so they are the light's; a
  // dark screen's sky is calm enough without them.
  if (!dark && (opts.sky === 'day' || opts.sky === 'dawn')) {
    const [cloudBody, under] = sky.cloud;
    for (const [cx, cy, w] of [
      [56, 33, 9],
      [78, 29, 6],
    ] as const) {
      lit.push(fill(`${ellipsePath(cx, cy + 1.2, w, 1.8)}`, calm(under)));
      lit.push(fill(`${ellipsePath(cx - w * 0.3, cy, w * 0.55, 2.6)}${ellipsePath(cx + w * 0.25, cy - 0.6, w * 0.5, 3.1)}`, calm(cloudBody)));
    }
  }

  // Hills, paler with distance: a haze of the horizon's air settles in the far valley's foot, so the near land stands
  // in front of it.
  const haze = dr.id('z');
  const horizon = calm(sky.air[2]);
  landDef(linearAt(haze, [[0, horizon, 0], [0.55, horizon, 0.55], [1, horizon, 0]], 0, 56, 0, 80));
  onLand(fill(hills(66, 6, 18, rand), land(VALLEY.far, 0)));
  onLand(`<rect x="0" y="56" width="120" height="24" fill="url(#${haze})"/>`);
  onLand(fill(hills(72, 5, 22, rand), land(VALLEY.mid, 1)));
  const ground = land(VALLEY.meadow, 2);
  onLand(fill(`M-12 82C20 76 48 79 70 77C92 75 110 72 132 74L132 120L-12 120Z`, land(VALLEY.near, 2)));
  onLand(fill(`M-12 88C24 84 60 87 84 85C104 83 118 82 132 83L132 120L-12 120Z`, ground));
  // The road, a faint worn path from the near corner up into the hills.
  onLand(fill(`M18 120C26 106 44 96 62 90C70 87 76 84 80 81L83 81.6C80 85 74 89 67 92.5C50 100 36 109 30 120Z`, mix(land(VALLEY.path, 1), ground, 0.35)));
  // Two poplars by the road's bend, their shade cast on the land.
  const leaf = { face: land(VALLEY.poplar, 2), light: land(VALLEY.poplarLight, 2), shade: land(VALLEY.poplarShade, 2) };
  const shade = land(VALLEY.meadowShade, 2);
  onLand(poplar(100, 82, 0.2, leaf, shade));
  onLand(poplar(106, 83, 0.15, leaf, shade));

  if (opts.life !== false) {
    // The slow life the website moves: stars that twinkle at night, among the light; motes of light over the land by day.
    if (opts.sky === 'night') {
      for (const [x, y] of TODAY_SCENE_LIFE.stars) lit.push(`<circle class="today-twinkle" cx="${n(x)}" cy="${n(y)}" r="0.5" fill="#ffffff"/>`);
    } else {
      const mote = warm(sky.glow[0], dark);
      for (const [x, y] of TODAY_SCENE_LIFE.motes) onLand(`<circle class="today-mote" cx="${n(x)}" cy="${n(y)}" r="0.45" fill="${mote}" opacity="0.7"/>`);
    }
  }

  // The light over everything else.
  if (shown('light')) {
    for (const d of glowDefs) dr.def(d);
    for (const markup of lit) dr.add(markup);
  }
  return dr.svg(size, opts.title ?? '');
}
