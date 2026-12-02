/**
 * The sender's moment after Send, for every gift: quick enough not to stand between them and the chat. The gift shows,
 * its tier's box (gift-box.ts) drops over it and lands with a squash, the ribbon slides on, the bow and tag pop into
 * place, and the box crouches and flies up and away to the right, leaving a short trail of gold, under a line saying it
 * is on its way to the friend. It is the gift box's own kind of play (gift-box-motion.ts), so both apps already know how
 * to move it, with the moments the phone may buzz (`GIFT_SEND_HAPTICS`). A tap ends it at once; under Reduce Motion the
 * box is shown tied, still, with its line, and fades.
 */
import { GIFT_REDUCED_MOTION_MS } from '../gifts.js';
import type { HapticEvent } from '../haptics.js';
import type { GiftBoxKey, GiftBoxPlay, GiftBoxTrack } from './gift-box-motion.js';
import { giftLoop, type GiftLoopBeat, type GiftLoopPose } from './gift-loop.js';
import { ellipse, paint, touch } from './gift-paint.js';
import { Drawing, prefixFor, type Pt } from './svg.js';

/** The whole play, from the gift showing to the box gone. */
export const GIFT_SEND_MS = 1050;
/** The moment's fade once the box is gone (or once tapped); with the play, it stays under 1.2 seconds. */
export const GIFT_SEND_FADE_MS = 150;
/** Under Reduce Motion: the tied box and its line, held, then this fade. */
export const GIFT_SEND_REDUCED_HOLD_MS = 700;
export const GIFT_SEND_REDUCED_FADE_MS = GIFT_REDUCED_MOTION_MS;

/** When the box lands over the gift, when the bow is tied, when it crouches and when it leaves. */
const LAND = 360;
const TIED = 560;
const CROUCH = 720;
const LEAVE = 800;

/** The line "On its way to Rojda": it rises in as the box lands and stays until the moment fades. */
export const GIFT_SEND_CAPTION = { inMs: LAND - 60, riseMs: 220, rise: 6 } as const;

/** When the phone may buzz: a tap as the box lands over the gift, a lighter one as it is sent off. */
export const GIFT_SEND_HAPTICS: ReadonlyArray<{ ms: number; event: HapticEvent }> = [
  { ms: LAND, event: 'tap' },
  { ms: LEAVE, event: 'select' },
];

const POP: Partial<GiftLoopPose> = { o: 0, sx: 0, sy: 0 };
const mirror = (beats: readonly GiftLoopBeat[]): GiftLoopBeat[] => beats.map(([ms, pose, ease]) => [ms, pose.rot === undefined ? pose : { ...pose, rot: -pose.rot || 0 }, ease]);

const LOOP: readonly GiftLoopBeat[] = [
  [TIED - 90, {}],
  [TIED - 80, { o: 1 }, 'linear'],
  [TIED + 40, { sx: 1.18, sy: 1.18, rot: -6 }, 'out'],
  [TIED + 120, { sx: 0.96, sy: 0.96, rot: 3 }],
  [CROUCH, { sx: 1, sy: 1, rot: 0 }],
  [LEAVE + 60, { rot: -10, sy: 0.9 }, 'out'],
  [GIFT_SEND_MS, { rot: 6, sy: 1.06 }],
];
const TAIL: readonly GiftLoopBeat[] = [
  [TIED - 70, {}],
  [TIED - 60, { o: 1 }, 'linear'],
  [TIED + 60, { sx: 1, sy: 1, rot: 10 }, 'out'],
  [TIED + 140, { rot: -4 }],
  [CROUCH, { rot: 0 }],
  [LEAVE + 100, { rot: 12 }, 'out'],
  [GIFT_SEND_MS, { rot: 4 }],
];

/** The box's flight once it leaves: up and away to the right, smaller as it goes, as the trail marks its way. */
const FLIGHT: readonly Pt[] = [[0, 0], [8, -28], [30, -86]];

/** Every track the send plays, on the gift box's parts; a part left out keeps its rest. */
const PLAN = giftLoop(GIFT_SEND_MS, {
  hop: {
    box: [0, 0, 1, 1],
    from: { o: 0, y: -44, sx: 0.92, sy: 1.1 },
    beats: [
      [120, {}],
      [160, { o: 1 }, 'linear'],
      [LAND, { y: 0, sx: 0.94, sy: 1.08 }, 'in'],
      [LAND + 70, { sx: 1.12, sy: 0.88 }, 'out'],
      [LAND + 160, { sx: 0.98, sy: 1.03 }],
      [LAND + 240, { sx: 1, sy: 1 }],
      [CROUCH - 40, {}],
      [LEAVE, { sx: 1.1, sy: 0.88 }, 'out'],
      [LEAVE + 90, { x: FLIGHT[1]![0], y: FLIGHT[1]![1], sx: 0.88, sy: 1.1, rot: 6 }, 'out'],
      [GIFT_SEND_MS, { x: FLIGHT[2]![0], y: FLIGHT[2]![1], sx: 0.5, sy: 0.55, rot: 10, o: 0 }, 'in'],
    ],
  },
  shadow: {
    box: [0, 0, 1, 1],
    from: { o: 0, sx: 0.5, sy: 0.5 },
    beats: [
      [160, {}],
      [LAND, { o: 1, sx: 1, sy: 1 }, 'in'],
      [LAND + 70, { sx: 1.08, sy: 1.08 }, 'out'],
      [LAND + 180, { sx: 1, sy: 1 }],
      [LEAVE, { sx: 1.05, sy: 1.05 }],
      [LEAVE + 140, { o: 0, sx: 0.6, sy: 0.6 }, 'out'],
    ],
  },
  splash: {
    box: [0, 0, 1, 1],
    from: { o: 0, sx: 0.6, sy: 0.6 },
    beats: [
      [LAND, {}],
      [LAND + 60, { o: 1, sx: 1, sy: 1, y: -1 }, 'out'],
      [LAND + 300, { o: 0, sx: 1.25, sy: 1.25, y: 1 }, 'in'],
    ],
  },
  ribbon: {
    box: [0, 0, 1, 1],
    from: { o: 0, y: -8 },
    beats: [
      [LAND + 30, {}],
      [LAND + 150, { o: 1, y: 0 }, 'out'],
    ],
  },
  tailLeft: { box: [0, 0, 1, 1], from: { o: 0, sx: 0.2, sy: 0.2 }, beats: TAIL },
  tailRight: { box: [0, 0, 1, 1], from: { o: 0, sx: 0.2, sy: 0.2 }, beats: mirror(TAIL) },
  loopLeft: { box: [0, 0, 1, 1], from: POP, beats: LOOP },
  loopRight: { box: [0, 0, 1, 1], from: POP, beats: mirror(LOOP) },
  knot: {
    box: [0, 0, 1, 1],
    from: POP,
    beats: [
      [TIED - 100, {}],
      [TIED - 90, { o: 1 }, 'linear'],
      [TIED + 20, { sx: 1.25, sy: 1.25 }, 'out'],
      [TIED + 100, { sx: 1, sy: 1 }],
    ],
  },
  tag: {
    box: [0, 0, 1, 1],
    from: { o: 0, rot: 30 },
    beats: [
      [TIED - 40, {}],
      [TIED - 30, { o: 1 }, 'linear'],
      [TIED + 100, { rot: -14 }, 'out'],
      [CROUCH, { rot: 6 }],
      [LEAVE + 80, { rot: -4 }],
      [GIFT_SEND_MS, { rot: 12 }],
    ],
  },
  sparks: {
    box: [0, 0, 1, 1],
    from: { o: 0, sx: 0.6, sy: 0.6 },
    beats: [
      [LEAVE - 20, {}],
      [LEAVE + 60, { o: 1, sx: 1, sy: 1, y: -2 }, 'out'],
      [GIFT_SEND_MS - 20, { o: 0, sx: 1.2, sy: 1.2, y: -8 }, 'in'],
    ],
  },
  item: {
    box: [0, 0, 1, 1],
    from: { sx: 0.86, sy: 0.86 },
    beats: [
      [140, { sx: 1.04, sy: 1.04 }, 'out'],
      [240, { sx: 1, sy: 1 }],
      [LAND - 60, {}],
      [LAND + 30, { o: 0, sx: 0.85, sy: 0.85 }, 'in'],
    ],
  },
});

const keysOf = (name: string): GiftBoxKey[] => [...PLAN.layers.find((l) => l.name === name)!.keys];

/** The send as the gift box plays it. */
export const GIFT_SEND: GiftBoxPlay = {
  ms: GIFT_SEND_MS,
  loop: false,
  tracks: Object.fromEntries(PLAN.layers.filter((l) => l.name !== 'item').map((l) => [l.name, [...l.keys]])) as Partial<Record<GiftBoxTrack, GiftBoxKey[]>>,
  glints: [],
};

/** The gift itself on the same clock: it springs in, and is gone inside as the box lands over it. */
export const GIFT_SEND_ITEM: readonly GiftBoxKey[] = keysOf('item');

// ─────────────────────────────────────────────────────────────── the trail

/** Where the trail's flecks lie on the box's canvas, along its way out, and how large each is. */
const TRAIL: ReadonlyArray<readonly [x: number, y: number, size: number]> = [
  [61, 64, 3.2],
  [63.5, 52, 3.6],
  [67, 40, 4],
  [72, 28, 3.6],
  [78, 16, 3.2],
  [85, 5, 2.6],
];

export interface GiftSendFleck {
  /** the fleck's box on the gift box's canvas, and its markup in canvas units */
  box: { x: number; y: number; w: number; h: number };
  markup: string;
  /** when it shows: as the box passes it, briefly, each after the one before */
  keys: readonly GiftBoxKey[];
}

/** The gold the box leaves on its way out: a fleck where it passes, each brief, in order. */
export function giftSendTrail(opts: { idPrefix?: string } = {}): GiftSendFleck[] {
  const prefix = prefixFor(opts.idPrefix, 'gift-send-trail');
  return TRAIL.map(([x, y, s], i) => {
    const dr = new Drawing(`${prefix}${i}`);
    paint(dr, touch(x, y, s * 2.2, s * 0.32, 0) + touch(x, y, s * 2.2, s * 0.32, 90), '#ffd766');
    paint(dr, touch(x, y, s * 1.2, s * 0.24, 45) + touch(x, y, s * 1.2, s * 0.24, -45), '#fff1c2', 0.7);
    paint(dr, ellipse(x, y, s * 0.26, s * 0.26), '#ffffff');
    const at = LEAVE + 20 + i * 30;
    const fleck = giftLoop(GIFT_SEND_MS, {
      f: {
        box: [0, 0, 1, 1],
        from: { o: 0, sx: 0.4, sy: 0.4 },
        beats: [
          [at, {}],
          [Math.min(GIFT_SEND_MS, at + 70), { o: 1, sx: 1, sy: 1 }, 'out'],
          [Math.min(GIFT_SEND_MS, at + 240), { o: 0, sx: 0.7, sy: 0.7, y: 2 }, 'in'],
        ],
      },
    });
    const { defs, body } = dr.parts();
    return { box: { x: x - s * 1.4, y: y - s * 1.4, w: s * 2.8, h: s * 2.8 }, markup: defs + body, keys: fleck.layers[0]!.keys };
  });
}
