/** The birds' colours, and how one holds itself. */
import { LETTER_BIRDS } from '@kurda/shared';
import { hexRgb, mixHex } from './paint';

/** The darkest darks, kept cool: wing tips, tail bands and the shade every colour steps toward. */
const INK = '#1c1d22';
const DUSK = '#1b2236';
const CHARCOAL = '#22242c';
const CERE = '#fbf8f2';
const RING = '#ee8a5f';

interface Plumage {
  head: string;
  back: string;
  rump: string;
  wing: string;
  /** the wing's two bars and how strongly they show, if it has them */
  bars: readonly [string, number] | null;
  prim: string;
  tail: string;
  band: string | null;
  beak: string;
  cere: string;
  ring: string;
  white?: boolean;
}

/** A plumage with its one shade step and one highlight step worked out. */
export interface Tones extends Plumage {
  wingShade: string;
  second: string;
  backShade: string;
  edge: string;
  primEdge: string;
  primLine: string;
  line: string | null;
}

/** The app's three reference kinds and the members' golden bird, mapped onto the back of a bird seen from above. */
const KINDS: Record<string, Plumage> = {
  grey: { head: '#687878', back: '#8d9c9c', rump: '#c6cece', wing: '#b4bcbc', bars: [INK, 0.7], prim: '#4b4c55', tail: '#7a8888', band: INK, beak: '#505858', cere: '#f8f8f6', ring: '#e88058' },
  white: {
    head: '#fdfdfd',
    back: '#fbfcfd',
    rump: '#ffffff',
    wing: '#ffffff',
    bars: null,
    prim: '#eef2f5',
    tail: '#f4f7f9',
    band: null,
    beak: '#f2b8bd',
    cere: '#fcd4d8',
    ring: '#ecc49a',
    white: true,
  },
  brown: {
    head: '#ab8a7e',
    back: '#c8b4ac',
    rump: '#ddd0ca',
    wing: '#d8c9c1',
    bars: ['#9c7e76', 0.55],
    prim: '#9a7c72',
    tail: '#b9a198',
    band: '#8c6e66',
    beak: '#505858',
    cere: '#fcfcfc',
    ring: '#d46c48',
  },
  gold: {
    head: '#d8931a',
    back: '#f4bb33',
    rump: '#f8d47e',
    wing: '#fcc23c',
    bars: ['#b8740f', 0.62],
    prim: '#7a4a08',
    tail: '#a8690c',
    band: '#7a4a08',
    beak: '#7a4a08',
    cere: '#fff6d4',
    ring: '#1f9e6e',
  },
};

/** The grey's markings in another colour, every shade derived from that colour as the grey's are from grey. */
function dyed(hex: string): Plumage {
  const [r, g, b] = hexRgb(hex);
  return {
    head: mixHex(hex, DUSK, 0.3),
    back: hex,
    rump: mixHex(hex, '#ffffff', 0.5),
    wing: mixHex(hex, '#f6f8ff', 0.4),
    bars: [mixHex(hex, CHARCOAL, 0.8), 0.62],
    prim: mixHex(hex, CHARCOAL, 0.62),
    tail: mixHex(hex, CHARCOAL, 0.22),
    band: mixHex(hex, CHARCOAL, 0.8),
    beak: mixHex(hex, CHARCOAL, 0.58),
    cere: CERE,
    // an orange eye ring would not show on an orange bird
    ring: r > g + 50 && g > b + 30 ? '#ffd27a' : RING,
  };
}

function tones(p: Plumage): Tones {
  return {
    ...p,
    wingShade: mixHex(p.wing, DUSK, p.white ? 0.1 : 0.16),
    second: mixHex(p.wing, p.white ? '#c9d6e2' : DUSK, p.white ? 0.32 : 0.2),
    backShade: mixHex(p.back, DUSK, p.white ? 0.08 : 0.15),
    edge: mixHex(p.wing, '#ffffff', 0.55),
    primEdge: mixHex(p.prim, '#ffffff', p.white ? 0.6 : 0.22),
    primLine: mixHex(p.prim, p.white ? '#aebdcb' : DUSK, 0.35),
    line: p.white ? '#d3dde6' : null,
  };
}

const plumages = new Map<string, Tones>();

/** A pigeon's paint by kind: a reference kind by name, or the grey's markings dyed in a colour. */
export function plumageOf(kind: string): Tones {
  let t = plumages.get(kind);
  if (!t) {
    const known = KINDS[kind];
    t = tones(known ?? (/^#[0-9a-f]{6}$/i.test(kind) ? dyed(kind) : KINDS.grey!));
    plumages.set(kind, t);
  }
  return t;
}

/** The learner's own pigeon from its place in LETTER_BIRDS, or the grey one where the index is not a bird. */
export function birdKind(index: number): string {
  return LETTER_BIRDS[index] ?? LETTER_BIRDS[0];
}

/** Where a bird is in its wing beat, its turn and its tricks. */
export interface Pose {
  phase: number;
  glide: number;
  tuck: number;
  fold: number;
  bank: number;
  time: number;
  roll: number;
  pitch: number;
}

export const newPose = (): Pose => ({ phase: Math.PI, glide: 1, tuck: 0, fold: 0, bank: 0, time: 0, roll: 0, pitch: 0 });
