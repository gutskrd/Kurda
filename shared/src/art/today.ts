/**
 * The scene behind Home's "Today" card: a wheat field in the light of the learner's own hour (`treeSkyAt`, the tree
 * scene's `SKIES`), far mountains, and on the horizon a Kurdish mud-brick home with flat roofs, beam ends, an outside
 * stair, a veranda hung with a kilim and a cloth shade on the roof. Hamo, Xezo and Hevalo stand on the path through the
 * wheat as small figures cut from their own rigs' outlines, Hamo the tallest and the deer the smallest. It is painted flat and quiet, so the
 * card's words and drawings stay in front: the land takes on the sky's light, and on a dark screen land and sky are
 * blended toward the app's dusk while the sun or moon stays warm. The square picture is composed about its middle line;
 * the card shows a band through the middle, so the home and the figures keep to the gap between the quests and the
 * league, and the sun or moon to the upper far corner beside the greeting.
 */
import { Drawing, checkSize, linearAt, mix, n, prefixFor, radialAt, seeded, type Pt } from './svg.js';
import { brush, curve } from './gift-paint.js';
import { SKIES, type TreeSky } from './tree-scene.js';
import { VALLEY, dusk, ellipsePath, fill, stroke, warm } from './valley.js';
import { characterFigure, type CharacterId } from '../characters/index.js';
import { curve as outline, type Knot } from '../characters/pen.js';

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
const LAND_TO_SKY: Record<TreeSky, number> = { dawn: 0.3, day: 0.1, dusk: 0.38, night: 0.74 };

/** How far the wheat takes on the horizon's glow before the hour's light: the low sun gilds it at dawn and dusk. */
const WHEAT_GLOW: Record<TreeSky, number> = { dawn: 0.16, day: 0, dusk: 0.24, night: 0 };

/** How far a dark screen pulls the scene toward the dusk, so its brightest sky stays under the card's words. */
const DARK_CALM = 0.5;

/** Where the field meets the mountains, and the home stands. */
const HORIZON = 72.5;

/**
 * Where the scene's slow life is: three stars that twinkle at night, in the sky between the greeting and the sun, and
 * three motes of light that drift up off the wheat by day. The website moves them by their class; the phone draws its
 * own over the same places, so the drawing leaves them out when asked (`life: false`).
 */
export const TODAY_SCENE_LIFE = {
  stars: [
    [54, 28],
    [72, 31],
    [90, 26],
  ],
  motes: [
    [60, 84],
    [74, 79],
    [100, 80],
  ],
} as const satisfies Record<'stars' | 'motes', readonly (readonly [number, number])[]>;

/** The wheat and the earth, before the hour's light: far and hazy, lit, in shade, and the stalks nearest the eye. */
const WHEAT = { far: '#e9cf8c', body: '#deb04f', light: '#f3d27a', shade: '#c38f3c', deep: '#a46d2c', stalk: '#83541f', path: '#ebd6a4' } as const;

/** The home's own colours: sun-baked mud, its shaded side and straw roofs, the wood, the blue door and green frames. */
const HOME = {
  wall: '#d8ab72',
  side: '#b5844e',
  roof: '#e8c892',
  beam: '#5e3f27',
  wood: '#7a5232',
  recess: '#6e4a30',
  door: VALLEY.gate,
  frame: '#5d8c58',
  glass: '#3b2a22',
  cloth: '#f4efe4',
  kilim: '#b23a2e',
  band: VALLEY.indigo,
  pipe: '#2b2725',
  pot: '#b5653a',
} as const;

/** A range of soft, worn peaks about `base`, up to `rise` high, filled down to the picture's foot. */
function range(base: number, rise: number, step: number, rand: () => number): string {
  const ridge: Pt[] = [];
  for (let x = -8; x <= 128 + step; x += step) {
    ridge.push([x + rand() * step * 0.2, base - rise * (0.45 + rand() * 0.55)]);
    ridge.push([x + step * (0.5 + rand() * 0.15), base - rise * (0.1 + rand() * 0.25)]);
  }
  return `${curve(ridge, false)}L${n(ridge[ridge.length - 1]![0])} 120H-8Z`;
}

/** Where the home's door opens onto the path, in the scene's points. */
const DOOR = 83.1;

/** The trodden path from the near wheat to the home's door, winding a little and narrowing with distance: its edges at height `y`. */
function pathEdges(y: number): [number, number] {
  const t = Math.max(0, (y - HORIZON) / 48);
  const middle = DOOR + 3.4 * Math.sin(t * 4.2) - 1.5 * t;
  const half = 0.6 + 13 * t;
  return [middle - half, middle + half];
}

/** Numbers for a path as short as its syntax allows: no leading zero, and no space where a sign or a second point parts them. */
function tight(values: readonly number[]): string {
  let out = '';
  let last = '';
  for (const v of values) {
    const s = n(v).replace(/^(-?)0\./, '$1.');
    const joined = last !== '' && (s.startsWith('-') || (s.startsWith('.') && last.includes('.')));
    out += (last === '' || joined ? '' : ' ') + s;
    last = s;
  }
  return out;
}

/** An ear of ripe wheat `len` long, its foot at (x, y), leaning `lean` degrees: kernels in two staggered rows, then its awns. */
function ear(x: number, y: number, len: number, lean: number): { head: string; awns: string } {
  const a = (lean * Math.PI) / 180;
  const at = ([px, py]: Pt): Pt => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)];
  const s = len / 4.6;
  const w = len * 0.17;
  const rim: Pt[] = [[0, 0]];
  for (let k = 0; k < 3; k++) rim.push([w * (1 - 0.14 * k), -(0.9 + k) * s], [w * 0.4, -(1.4 + k) * s]);
  rim.push([0, -4 * s]);
  for (let k = 2; k >= 0; k--) rim.push([-w * (1 - 0.14 * k), -(1.4 + k) * s], [-w * 0.4, -(0.9 + k) * s]);
  const pts = rim.map(at);
  const steps: number[] = [];
  for (let i = 1; i < pts.length; i++) steps.push(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  let awns = '';
  for (const [from, to] of [
    [[0, -4 * s], [0.4 * w, -6.4 * s]],
    [[0.8 * w, -3 * s], [2.4 * w, -5.4 * s]],
    [[-0.8 * w, -3.3 * s], [-2.2 * w, -5.6 * s]],
  ] as [Pt, Pt][]) {
    const [p, q] = [at(from), at(to)];
    awns += `M${tight(p)}l${tight([q[0] - p[0], q[1] - p[1]])}`;
  }
  return { head: `M${tight(pts[0]!)}l${tight(steps)}Z`, awns };
}

/**
 * The home on the horizon, drawn on a frame ten times finer than the scene's and stood on its foot at (0, 0); `c` gives
 * every colour after distance and light. Seen a little from the left: each block's shaded side and its straw roof show.
 */
function home(c: Record<keyof typeof HOME, string>): string {
  const p = (d: string, colour: string): string => fill(d, colour);
  const beams = (d: string): string => `<path d="${d}" stroke="${c.beam}" stroke-width="4" stroke-dasharray="4 11" fill="none"/>`;
  return [
    // The lower storey: shaded side, sunlit front, straw roof and the row of beam ends under it.
    p('M0 0V-70L-12-76V-6Z', c.side),
    p('M0 0H200V-70H0Z', c.wall),
    p('M0-70H200L188-76H-12Z', c.roof),
    beams('M6-66.5H196'),
    // The upper storey on the right, with its veranda open on the left.
    p('M100-70V-125L88-131V-76Z', c.side),
    p('M100-70H190V-125H100Z', c.wall),
    p('M100-125H190L178-131H88Z', c.roof),
    beams('M104-121.5H186'),
    p('M106-70V-117H142V-70Z', c.recess),
    stroke('M106-70V-117M142-70V-117M104-86H144', c.wood, 3),
    // A kilim over the veranda's rail: red, an indigo band and the diamond at its heart.
    p('M112-89H136V-72H112Z', c.kilim),
    p('M112-85H136V-82H112ZM124-80L128-76L124-72L120-76Z', c.band),
    p('M156-112H174V-90H156Z', c.frame),
    p('M159-109H171V-93H159Z', c.glass),
    // The outside stair up to the lower roof, its shadow on the wall under it.
    p('M26 0L80-70V-58L36 0Z', c.side),
    p('M4 0V-8H12V-16H20V-24H28V-32H36V-40H44V-48H52V-56H60V-64H68V-70H80L26 0Z', c.roof),
    // The blue door, the lower windows and a clay pot by the door.
    p('M128 0V-34Q137-46 146-34V0Z', c.door),
    p('M92-50H106V-30H92ZM166-50H180V-30H166Z', c.frame),
    p('M95-47H103V-33H95ZM169-47H177V-33H169Z', c.glass),
    p('M151 0Q146-7 151-13L154-18H160L163-13Q168-7 163 0Z', c.pot),
    // A white cloth stretched on four poles over the lower roof, for the hot afternoons.
    stroke('M14-72V-101M70-72V-101M6-76V-106M62-76V-106', c.wood, 2.5),
    p('M12-101Q42-97 72-101L62-107H2Z', c.cloth),
    // A wooden ladder from the lower roof up to the upper one.
    stroke('M80-73L86-131M90-73L96-131M81.4-86H91.4M83-101H93M84.5-116H94.5', c.wood, 2.4),
    // The stove's black pipe through the upper roof.
    p('M168-127V-150H174V-127ZM165-150H177V-154H165Z', c.pipe),
  ].join('');
}

/** Each figure is drawn this many times finer than the picture's units, so the rigs' outlines keep their shape. */
const GRAIN = 2;

/** A rig's outline with the knots closer than `gap` to the last one kept left out, except its corners. */
function thinned(shape: readonly Knot[], scale: number, gap: number): Knot[] {
  const kept: Knot[] = [];
  for (const knot of shape) {
    const last = kept[kept.length - 1];
    if (last && (knot[2] ?? 1) >= 1 && Math.hypot(knot[0] - last[0], knot[1] - last[1]) * scale < gap) continue;
    kept.push(knot);
  }
  return kept;
}

/** Twice the area an outline's knots enclose, positive when it runs clockwise on screen. */
const turning = (shape: readonly Knot[]): number =>
  shape.reduce((sum, [x, y], i) => {
    const [nx, ny] = shape[(i + 1) % shape.length] as Knot;
    return sum + x * ny - nx * y;
  }, 0);

/**
 * A character's far-off figure (`characterFigure`) `height` tall, its feet at (0, 0), in units `GRAIN` times the picture's.
 * Outlines of one colour all run clockwise, so where they overlap they add up rather than cut each other out.
 */
function figureParts(id: CharacterId, height: number): { d: string; colour: string; holes: boolean }[] {
  const parts = characterFigure(id);
  const knots = parts.flatMap((p) => p.shapes.flat());
  const xs = knots.map((k) => k[0]);
  const ys = knots.map((k) => k[1]);
  const foot = Math.max(...ys);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const scale = (height * GRAIN) / (foot - Math.min(...ys));
  const place = (shape: readonly Knot[], holes: boolean): string => {
    const placed = thinned(shape, scale, 0.5).map(([x, y, r]): Knot => [(x - middle) * scale, (y - foot) * scale, r ?? 1]);
    return outline(holes || turning(placed) > 0 ? placed : placed.reverse());
  };
  return parts.map((p) => ({ d: p.shapes.map((shape) => place(shape, p.holes === true)).join(''), colour: p.colour, holes: p.holes === true }));
}

/**
 * The parts of the scene: the `land` (the sky's air, the mountains, the field, the home and the figures) and the `light`
 * (the sun or moon with its glow, the clouds by it and the stars that twinkle). A card dims the land under its words and
 * lets the light shine stronger, so it draws them as two layers; `all` is both in one picture.
 */
export type TodaySceneLayer = 'all' | 'land' | 'light';

/** The scene behind the "Today" card, as an SVG. */
export function todaySceneSvg(opts: TodaySceneOptions): string {
  const size = checkSize(opts.size, 360);
  const dark = opts.dark === true;
  const layer = opts.layer ?? 'all';
  const sky = SKIES[opts.sky];
  const night = opts.sky === 'night';
  const dr = new Drawing(prefixFor(opts.idPrefix, 'today', opts.sky, dark));
  const rand = seeded(`today:${opts.sky}`);
  const calm = (hex: string): string => dusk(hex, dark, DARK_CALM);
  const land = (hex: string, ridge: number): string => calm(mix(hex, sky.ridges[ridge] ?? sky.ridges[2], LAND_TO_SKY[opts.sky]));
  // Far things fade into the horizon's air before they take the hour's light.
  const horizon = sky.air[2];
  const far = (hex: string, haze: number): string => land(mix(hex, horizon, haze), 1);
  const gold = (hex: string, ridge: number): string => land(mix(hex, horizon, WHEAT_GLOW[opts.sky]), ridge);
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

  // The air, deepest at the top and palest at the horizon.
  const air = dr.id('a');
  landDef(linearAt(air, [[0, calm(sky.air[0])], [0.6, calm(sky.air[1])], [1, calm(horizon)]], 0, 20, 0, HORIZON));
  onLand(`<rect x="0" y="0" width="120" height="120" fill="url(#${air})"/>`);

  if (night || opts.sky === 'dusk') {
    // A few stars, more of them at night.
    let dots = '';
    for (let i = 0; i < (night ? 16 : 5); i++) dots += ellipsePath(6 + rand() * 108, 30 + rand() * 20, 0.32, 0.32);
    onLand(`<path d="${dots}" fill="#ffffff" opacity="${dark ? '0.55' : '0.8'}"/>`);
  }

  // The sun or moon in the upper far corner, on the greeting's line and clear of the drawings and numbers under it: a
  // warm disc in a wide soft halo and a brighter glow close round it, lit on a dark screen as on a light one.
  const [, , , orbColour, haloColour] = sky.orb;
  const ox = 110;
  const oy = 30;
  const or = night ? 3.4 : 4.2;
  const glow = warm(haloColour, dark);
  const halo = dr.id('h');
  glowDefs.push(radialAt(halo, [[0, glow, 0.6], [0.3, glow, 0.26], [1, glow, 0]], ox, oy, or * 7));
  lit.push(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or * 7)}" fill="url(#${halo})"/>`);
  const near = dr.id('n');
  glowDefs.push(radialAt(near, [[0, warm(orbColour, dark), 0.9], [0.55, glow, 0.45], [1, glow, 0]], ox, oy, or * 2.2));
  lit.push(`<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(or * 2.2)}" fill="url(#${near})"/>`);
  if (night) {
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

  // The mountains, two ranges paling into the haze that settles at their feet.
  onLand(fill(range(HORIZON, 11, 17, rand), far(VALLEY.far, 0.38)));
  onLand(fill(range(HORIZON, 5, 12, rand), far(mix(VALLEY.far, WHEAT.deep, 0.4), 0.28)));
  const haze = dr.id('z');
  landDef(linearAt(haze, [[0, calm(horizon), 0], [0.7, calm(horizon), 0.6], [1, calm(horizon), 0.2]], 0, HORIZON - 12, 0, HORIZON + 1));
  onLand(`<rect x="0" y="${HORIZON - 12}" width="120" height="13" fill="url(#${haze})"/>`);

  // The field, hazy gold at the horizon and fuller toward the eye.
  const field = dr.id('f');
  landDef(linearAt(field, [[0, far(WHEAT.far, 0.3)], [0.35, gold(WHEAT.body, 2)], [1, gold(WHEAT.shade, 2)]], 0, HORIZON, 0, 112));
  onLand(`<path d="M-2 ${n(HORIZON + 0.4)}Q60 ${n(HORIZON - 0.6)} 122 ${n(HORIZON + 0.2)}L122 122L-2 122Z" fill="url(#${field})"/>`);

  // Swaths of light and shade lying across the wheat, as the wind lays it, broader toward the eye.
  const swath = (y: number, width: number, colour: string, x0 = -4, x1 = 124): void => {
    onLand(fill(brush([[x0, y + 0.6], [(x0 + x1) / 2, y - 0.4], [x1, y + 0.3]], width, rand, { start: 0.15, end: 0.1, peak: 0.5, count: 7 }), colour));
  };
  swath(HORIZON + 1.6, 0.9, gold(WHEAT.light, 1), 30);
  const lee = (ridge: number): string => mix(gold(WHEAT.shade, ridge), gold(WHEAT.body, ridge), 0.35);
  swath(HORIZON + 3.6, 1.2, lee(1), -4, 70);
  swath(HORIZON + 6.4, 1.8, gold(WHEAT.light, 2), 50);
  swath(HORIZON + 10, 2.4, lee(2), -4, 78);
  swath(HORIZON + 15, 3.2, gold(WHEAT.light, 2), 20, 124);
  swath(HORIZON + 23, 4, lee(2));

  // The path through the wheat to the home's door.
  const path: Pt[] = [];
  const along = [HORIZON + 0.3, HORIZON + 4, HORIZON + 9, HORIZON + 16, HORIZON + 26, HORIZON + 38, 124];
  for (const y of along) path.push([pathEdges(y)[1], y]);
  for (const y of [...along].reverse()) path.push([pathEdges(y)[0], y]);
  onLand(fill(curve(path), mix(gold(WHEAT.path, 2), gold(WHEAT.body, 2), 0.4)));

  // Heads of wheat standing up out of the field as dabs of a brush, small and close-set far off, larger toward the eye,
  // never on the path; three depths, each laid with its own brush.
  for (const [from, to, width] of [
    [HORIZON + 2, HORIZON + 9, 0.2],
    [HORIZON + 9, HORIZON + 20, 0.4],
    [HORIZON + 20, 110, 0.75],
  ] as const) {
    let light = '';
    let shade = '';
    for (let y = from; y < to; y += 1.8 + (y - HORIZON) * 0.2) {
      const tall = 0.5 + (y - HORIZON) * 0.08;
      const step = 5 + (y - HORIZON) * 0.5;
      for (let x = -2 + rand() * step; x < 122; x += step * (0.7 + rand() * 0.6)) {
        const [left, right] = pathEdges(y);
        if (x > left - 0.6 && x < right + 0.6) continue;
        const dab = `M${tight([x, y])}l${tight([(rand() - 0.75) * tall * 0.4, -tall])}`;
        if (rand() < 0.55) light += dab;
        else shade += dab;
      }
    }
    onLand(stroke(light, gold(WHEAT.light, 2), width));
    onLand(stroke(shade, mix(gold(WHEAT.shade, 2), gold(WHEAT.body, 2), 0.2), width));
  }

  // The home on the horizon, small and hazy with distance; at night its windows are lit.
  const tone = Object.fromEntries(Object.entries(HOME).map(([k, v]) => [k, far(v, 0.16)])) as Record<keyof typeof HOME, string>;
  if (night) tone.glass = warm(VALLEY.fireCore, dark);
  onLand(`<g transform="translate(70.4 ${n(HORIZON + 0.3)}) scale(0.092)">${home(tone)}</g>`);
  // A few heads of wheat in front of its foot, so it stands in the field.
  onLand(stroke('M68.6 73l0-0.9M70.4 73.1l0.1-1M74.6 73l0-0.8M87.2 73.1l0.1-0.9M89 73l0-1', lee(1), 0.25));

  // The three on the path, backlit by the hour's sky: Hamo the tallest, then Xezo, then the deer. Each is cut once in the
  // light of the sky and laid again a little toward the shade, so a thin rim of light shows along the sun's side.
  const backlit = (hex: string): string => land(mix(hex, horizon, 0.12), 1);
  const rim = night ? calm(mix(sky.glow[0], horizon, 0.3)) : warm(mix(sky.orb[4], '#fff3d6', 0.4), dark);
  const feet = 85;
  const shadow = gold(WHEAT.deep, 2);
  const figure = (id: CharacterId, x: number, height: number, edge: number): void => {
    onLand(`<path d="${ellipsePath(x - height * 0.05, feet + 0.2, height * 0.2, 0.35)}" fill="${shadow}" opacity="0.5"/>`);
    const parts = figureParts(id, height);
    const paint = (d: string, colour: string, holes: boolean): string => `<path d="${d}" fill="${colour}"${holes ? ' fill-rule="evenodd"' : ''}/>`;
    const lit = paint(parts.filter((p) => !p.holes).map((p) => p.d).join(''), rim, false) + parts.filter((p) => p.holes).map((p) => paint(p.d, rim, true)).join('');
    const toned = parts.map((p) => paint(p.d, backlit(p.colour), p.holes)).join('');
    onLand(`<g transform="translate(${n(x)} ${n(feet)}) scale(${String(1 / GRAIN)})">${lit}<g transform="translate(${n(-edge)} 0)">${toned}</g></g>`);
  };
  figure('hamo', 83, 9.4, 0.3);
  figure('xezo', 87.4, 8.2, 0.28);
  figure('hevalo', 91.3, 6.6, 0.22);

  // Ripe ears close to the eye in clumps along the foot of the picture, tallest at its corners: a paler row behind, dark
  // against the lit field in front.
  for (const [clumps, colour] of [
    [[[6, 97], [30, 104], [90, 106], [109, 95]], mix(gold(WHEAT.stalk, 2), gold(WHEAT.shade, 2), 0.45)],
    [[[-1, 91], [17, 100], [101, 101], [121, 89]], gold(WHEAT.stalk, 2)],
  ] as const) {
    let stalks = '';
    let heads = '';
    let awns = '';
    for (const [cx, top] of clumps) {
      for (let k = 0; k < 3; k++) {
        const lean = (k - 1) * 11 + (rand() - 0.5) * 8;
        const foot = top + k * 1.6 + rand() * 2.5;
        const x = cx + (k - 1) * 1.4;
        const tip = x + Math.sin((lean * Math.PI) / 180) * 4;
        stalks += `M${n(x - lean * 0.08)} 122Q${n(x)} ${n((foot + 122) / 2)} ${n(tip)} ${n(foot)}`;
        const one = ear(tip, foot + 0.3, 5.4 + rand() * 1.4, lean);
        heads += one.head;
        awns += one.awns;
      }
    }
    onLand(stroke(stalks, colour, 0.45));
    onLand(fill(heads, colour));
    onLand(stroke(awns, colour, 0.16));
  }

  if (opts.life !== false) {
    // The slow life the website moves: stars that twinkle at night, among the light; motes of light over the land by day.
    if (night) {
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
