/**
 * The lesson's tips button: a glass bulb lit warm from within, on a soft round glow, with a brass cap. It stands beside
 * the glass hearts (hearts.ts) and is painted as they are: no dark outlines, light from the upper left, the glass told
 * by its glints. Drawn in three parts on one canvas (the glow, the bulb, the light inside it) so an app can switch the
 * light on as the lesson opens; `tipsBulbSvg` gives one part, or all three in one picture.
 */
import { Drawing, checkSize, linearAt, prefixFor, radialAt } from './svg.js';

export const TIPS_BULB_PARTS = ['glow', 'bulb', 'light'] as const;
export type TipsBulbPart = (typeof TIPS_BULB_PARTS)[number];

/**
 * How the light comes on as a lesson opens, the same in both apps: after a beat it catches, dips once as a filament
 * does, and holds. `light` is the glow's and the inner light's opacity at each share of the time in `at`.
 */
export const TIPS_BULB_ON = { delayMs: 380, ms: 760, at: [0, 0.22, 0.34, 0.52, 0.64, 1], light: [0, 0.85, 0.25, 1, 0.7, 1] } as const;

/** Below this display size the filament's hot line and the threads' highlights go, which would only blur. */
export const TIPS_BULB_SMALL = 48;

/** Every colour the bulb is drawn in: the warm light, the glass it fills, the wire inside, and the brass cap. */
export const TIPS_BULB_COLOURS = {
  glow: { warm: '#ffd24d' },
  glass: { high: '#fffbe8', light: '#ffe88f', face: '#f9c93a', shade: '#e8a21f' },
  wire: { hot: '#fff3c4', wire: '#b0701a' },
  brass: { light: '#f3cd7a', face: '#c98f30', shade: '#94621a', deep: '#5c3c0f' },
  shine: { white: '#ffffff' },
} as const;
const C = TIPS_BULB_COLOURS;

export interface TipsBulbOptions {
  /** Display size of the square canvas in pixels; the bulb itself is a little under its height. */
  size?: number;
  /** For a dark page the glow is a little stronger, as a lamp is in a darker room. */
  dark?: boolean;
  /** One part alone, every part drawn on the same canvas so they stack; all three when left out. */
  part?: TipsBulbPart;
  idPrefix?: string;
  title?: string;
}

/** The glass, from its crown down to the collar the cap holds. */
const GLASS =
  'M60 12C81 12 93 27 93 45C93 58 86 65 80.5 71C77 75 76 78 76 82H44C44 78 43 75 39.5 71C34 65 27 58 27 45C27 27 39 12 60 12Z';
/** The brass cap round the glass's foot, and the contact under it. */
const CAP = 'M43 82H77V97C77 101 74 104 70 104H50C46 104 43 101 43 97Z';
const NUB = 'M54 104H66C66 108.5 63.5 111.5 60 111.5C56.5 111.5 54 108.5 54 104Z';
/** The two posts and the coiled wire between them. */
const WIRE = 'M53 81V57C53 50 46.5 48.5 46.5 53.5C46.5 57.5 52.5 57.5 56 54.5C58 52.5 62 52.5 64 54.5C67.5 57.5 73.5 57.5 73.5 53.5C73.5 48.5 67 50 67 57V81';
const COIL = 'M53 57C53 50 46.5 48.5 46.5 53.5C46.5 57.5 52.5 57.5 56 54.5C58 52.5 62 52.5 64 54.5C67.5 57.5 73.5 57.5 73.5 53.5C73.5 48.5 67 50 67 57';
/** The long glint on the glass's upper left, where the light falls. */
const GLINT = 'M41 36C44 28 50 23 57 21.5C59 21 60 23 58.5 24.5C53 28 48.5 33 46 39C45 41.5 40 40 41 36Z';

function glow(d: Drawing, dark: boolean): void {
  const id = d.id('glow');
  const strength = dark ? 0.72 : 0.6;
  d.def(radialAt(id, [[0, C.glow.warm, strength], [0.5, C.glow.warm, strength * 0.55], [1, C.glow.warm, 0]], 60, 50, 50));
  d.add(`<circle cx="60" cy="50" r="50" fill="url(#${id})"/>`);
}

function bulb(d: Drawing, fine: boolean): void {
  const glass = d.id('glass');
  d.def(radialAt(glass, [[0, C.glass.high], [0.3, C.glass.light], [0.7, C.glass.face], [1, C.glass.shade]], 52, 36, 62));
  d.add(`<path d="${GLASS}" fill="url(#${glass})"/>`);
  d.add(`<path d="${WIRE}" fill="none" stroke="${C.wire.wire}" stroke-width="${fine ? 3.2 : 4.4}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const brass = d.id('brass');
  d.def(linearAt(brass, [[0, C.brass.light], [0.45, C.brass.face], [1, C.brass.shade]], 43, 84, 77, 100));
  d.add(`<path d="${CAP}" fill="url(#${brass})"/>`);
  // The threads run a little downhill to the left, as a screw cap's do seen from the front.
  for (const y of [89, 97]) {
    d.add(`<path d="M45 ${y}L75 ${y - 3}" stroke="${C.brass.deep}" stroke-opacity="0.75" stroke-width="2.6" stroke-linecap="round"/>`);
    if (fine) d.add(`<path d="M45.5 ${y + 2.6}L74.5 ${y - 0.4}" stroke="${C.brass.light}" stroke-opacity="0.6" stroke-width="1.2" stroke-linecap="round"/>`);
  }
  d.add(`<path d="${NUB}" fill="${C.brass.shade}"/>`);
  d.add(`<path d="${GLINT}" fill="${C.shine.white}" fill-opacity="0.72"/>`);
  if (fine) d.add(`<circle cx="43.5" cy="47" r="2.2" fill="${C.shine.white}" fill-opacity="0.5"/>`);
}

function light(d: Drawing, fine: boolean): void {
  const id = d.id('core');
  d.def(radialAt(id, [[0, C.wire.hot, 0.95], [0.5, C.glass.light, 0.5], [1, C.glass.light, 0]], 60, 52, 24));
  d.add(`<circle cx="60" cy="52" r="24" fill="url(#${id})"/>`);
  if (fine) d.add(`<path d="${COIL}" fill="none" stroke="${C.wire.hot}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`);
}

/** The tips bulb, or one of its parts, on a square canvas of `size` pixels. */
export function tipsBulbSvg(opts: TipsBulbOptions = {}): string {
  const size = checkSize(opts.size, 32);
  const dark = opts.dark ?? false;
  const fine = size >= TIPS_BULB_SMALL;
  const parts: readonly TipsBulbPart[] = opts.part ? [opts.part] : TIPS_BULB_PARTS;
  for (const p of parts) if (!TIPS_BULB_PARTS.includes(p)) throw new RangeError(`art: no tips bulb part ${String(p)}`);
  const d = new Drawing(prefixFor(opts.idPrefix, 'tipsbulb', parts.join('-'), dark, fine));
  for (const p of parts) {
    if (p === 'glow') glow(d, dark);
    else if (p === 'bulb') bulb(d, fine);
    else light(d, fine);
  }
  return d.svg(size, opts.title ?? 'Tips');
}
