/**
 * What an empty page shows: an animal of the garden that has moved in and is up to something. Each scene is painted in
 * parts over one frame (scripts/garden-art/empties.js) and each part plays a seamless round of keys, as a gift's do
 * (gift-loop.ts), so nothing is drawn again. A round holds one small act and then rests, and its first frame is the joke
 * standing still, which is all that Reduce Motion shows.
 */
import { EMPTY_BOXES } from './empty-boxes.js';
import { giftLoop, giftLoopPoseAt, giftLoopPulse, giftLoopSmooth, type GiftLoopBeat, type GiftLoopBox, type GiftLoopKey, type GiftLoopLayer, type GiftLoopPlan, type GiftLoopPose } from './gift-loop.js';
import type { Pt } from './svg.js';

export type EmptySceneName = keyof typeof EMPTY_BOXES;

export interface EmptyPart extends GiftLoopLayer {
  /** The part is seen only inside this box, which stands still: what dives under the water's line is gone. */
  window?: GiftLoopBox;
}

/** The frame every scene is painted on, in units. */
export const EMPTY_FRAME = { w: 160, h: 120 } as const;

type Move = (t: number) => Partial<GiftLoopPose>;
type Plan = Omit<GiftLoopPlan, 'box'> & { window?: GiftLoopBox };

const REST: GiftLoopPose = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, o: 1 };
const whole = (p: Partial<GiftLoopPose>): GiftLoopPose => ({ ...REST, ...p });

/** The pose beats give at any share of a round, for parts that ride on another. */
function acts(ms: number, beats: readonly GiftLoopBeat[], from: Partial<GiftLoopPose> = {}): (t: number) => GiftLoopPose {
  const keys: readonly GiftLoopKey[] = giftLoop(ms, { it: { box: [0, 0, 1, 1], from, beats } }, { base: 'none' }).layers[0]!.keys;
  return (t) => giftLoopPoseAt(keys, t);
}

/** Where a point fixed to a part goes when that part, turning about `origin`, takes a pose. */
function carried(origin: Pt, pose: GiftLoopPose, [x, y]: Pt): Pt {
  const a = (pose.rot * Math.PI) / 180;
  const [dx, dy] = [(x - origin[0]) * pose.sx, (y - origin[1]) * pose.sy];
  return [origin[0] + pose.x + dx * Math.cos(a) - dy * Math.sin(a), origin[1] + pose.y + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** A part fixed at `own` to one that moves, with a movement of its own on top. */
const rides = (parent: (t: number) => GiftLoopPose, origin: Pt, own: Pt, extra: Move = () => ({})): Move => (t) => {
  const p = parent(t);
  const [x, y] = carried(origin, p, own);
  const e = whole(extra(t));
  return { x: x - own[0] + e.x, y: y - own[1] + e.y, rot: p.rot + e.rot, sx: p.sx * e.sx, sy: p.sy * e.sy, o: e.o };
};

/** Something held at both ends: fixed at `foot`, its other end `top` goes along with a moving part. */
const strung = (parent: (t: number) => GiftLoopPose, origin: Pt, foot: Pt, top: Pt): Move => (t) => {
  const [x, y] = carried(origin, parent(t), top);
  const [a, b] = [Math.atan2(top[1] - foot[1], top[0] - foot[0]), Math.atan2(y - foot[1], x - foot[0])];
  const k = Math.hypot(x - foot[0], y - foot[1]) / Math.hypot(top[0] - foot[0], top[1] - foot[1]);
  return { rot: ((b - a) * 180) / Math.PI, sx: k, sy: k };
};

/** Eyes shut for a moment at each of these times. */
const blinks = (...at: number[]): GiftLoopBeat[] => at.flatMap((ms) => giftLoopPulse(ms, 50, 70, 60));

/** Shut from one time to another. */
const shut = (from: number, to: number): GiftLoopBeat[] => [
  [from, { o: 0 }, 'linear'],
  [from + 60, { o: 1 }, 'linear'],
  [to, { o: 1 }, 'linear'],
  [to + 80, { o: 0 }, 'linear'],
];

const seen = (ms: number, beats: readonly GiftLoopBeat[]): Move => {
  const o = acts(ms, beats, { o: 0 });
  return (t) => ({ o: o(t).o });
};

/** A tuft of the meadow going by under somebody who walks on the spot. */
const passing = (born: number): Plan => ({
  wrap: born,
  samples: 60,
  motion: (t) => {
    const u = (((t - born) % 1) + 1) % 1;
    return { x: 118 * u, y: -1.5 * Math.sin(u * Math.PI) + 1, o: giftLoopSmooth(Math.min(u, 1 - u) / 0.1) };
  },
});

const turn = (t: number, rounds: number, phase = 0): number => Math.sin(2 * Math.PI * (t * rounds + phase));

function scene(name: EmptySceneName, ms: number, plans: Readonly<Record<string, Plan>>): readonly EmptyPart[] {
  const boxes = EMPTY_BOXES[name] as Readonly<Record<string, GiftLoopBox>>;
  // Every painted part is on stage, in the order it was painted; one with no plan stands still.
  const parts = Object.keys(boxes);
  for (const part of Object.keys(plans)) if (!boxes[part]) throw new RangeError(`art: ${name} has no part ${part}`);
  const { layers } = giftLoop(ms, Object.fromEntries(parts.map((part) => [part, { ...plans[part], box: boxes[part]! }])), { base: 'none' });
  return layers.map((layer) => ({ ...layer, ...(plans[layer.name]?.window ? { window: plans[layer.name]!.window } : {}) }));
}

// ─────────────────────────────────────────────────────────────── the duck looked for it under water

function duck(): readonly EmptyPart[] {
  const ms = 9000;
  const above: GiftLoopBox = [0, -20, 160, 116];
  /** The rings and the water in front belong to whichever end of the duck is out. */
  const ring = (beats: readonly GiftLoopBeat[], from: Partial<GiftLoopPose> = {}): Plan => ({ origin: [86, 89], from, beats });
  const waist: Pt = [87, 90];
  const tail = acts(ms, [
    [450, { rot: -5 }],
    [900, { rot: 4 }],
    [1350, { rot: -4 }],
    [1800, { rot: 3 }],
    [2150, { rot: 0 }],
    [2300, { y: -2 }, 'out'],
    [2700, { y: 46, rot: -10 }, 'in'],
    [7300, { y: 46, rot: -10 }, 'linear'],
    [7750, { y: -4, rot: 3 }, 'out'],
    [8050, { y: 0, rot: 0 }],
  ]);
  const middle: Pt = [80, 88];
  const up = acts(
    ms,
    [
      [3000, { y: 62, rot: 10 }, 'linear'],
      [3450, { y: -5, rot: -3 }, 'out'],
      [3750, { y: 1.5, rot: 1 }],
      [4050, { y: 0, rot: 0 }],
      [4700, { sx: 1 }, 'linear'],
      [4860, { sx: -1 }],
      [5600, { sx: -1 }, 'linear'],
      [5760, { sx: 1 }],
      [6450, { rot: 0, y: 0 }, 'linear'],
      [6900, { rot: -34, y: 62 }, 'in'],
      [ms, { rot: 10, y: 62 }, 'linear'],
    ],
    { y: 62, rot: 10 },
  );
  const paddling = (phase: number): Move => (t) => ({ rot: 20 * turn(t, 15, phase) });
  const splash = (x: number, y: number, late = 0): Plan => ({
    from: { o: 0, y: 24 },
    beats: [
      [3080 + late, { o: 0, y: 24, x: 0 }, 'linear'],
      [3130 + late, { o: 1 }, 'linear'],
      [3400 + late, { x: x * 0.6, y }, 'out'],
      [3760 + late, { x, y: 24 }, 'in'],
      [3800 + late, { o: 0 }, 'linear'],
      [ms, { x: 0, y: 24 }, 'linear'],
    ],
  });
  const tailRings: GiftLoopBeat[] = [
    [900, { sx: 1.06, sy: 1.06 }],
    [1800, { sx: 1, sy: 1 }],
    [2550, { sx: 1, sy: 1 }, 'linear'],
    [3100, { sx: 1.5, sy: 1.5, o: 0 }, 'out'],
    [7350, { sx: 0.7, sy: 0.7, o: 0 }, 'linear'],
    [7750, { sx: 1.15, sy: 1.15, o: 1 }, 'out'],
    [8300, { sx: 1, sy: 1 }],
  ];
  const duckRings: GiftLoopBeat[] = [
    [3050, { o: 0 }, 'linear'],
    [3350, { sx: 1.18, sy: 1.18, o: 1 }, 'out'],
    [3900, { sx: 1, sy: 1 }],
    [6500, { sx: 1, sy: 1 }, 'linear'],
    [7000, { sx: 1.35, sy: 1.35, o: 0 }, 'out'],
    [ms, { sx: 0.6, sy: 0.6 }, 'linear'],
  ];
  return scene('duck', ms, {
    farPaddle: { origin: [93, 66], window: above, samples: 180, motion: rides(tail, waist, [93, 66], paddling(0.5)) },
    tail: { origin: waist, window: above, samples: 90, motion: tail },
    paddle: { origin: [95, 73], window: above, samples: 180, motion: rides(tail, waist, [95, 73], paddling(0)) },
    tailWater: { beats: [[2800, { o: 1 }, 'linear'], [2840, { o: 0 }, 'linear'], [7100, { o: 0 }, 'linear'], [7140, { o: 1 }, 'linear']] },
    tailRipple: ring(tailRings),
    tailRing: ring(tailRings),
    duck: { origin: middle, window: above, samples: 90, motion: up },
    duckLid: { origin: [60.2, 49.7], window: above, samples: 180, motion: rides(up, middle, [60.2, 49.7], seen(ms, blinks(4250, 5150, 6050))) },
    duckWater: { from: { o: 0 }, beats: [[2900, { o: 0 }, 'linear'], [2940, { o: 1 }, 'linear'], [7000, { o: 1 }, 'linear'], [7040, { o: 0 }, 'linear']] },
    duckRipple: ring(duckRings, { sx: 0.6, sy: 0.6, o: 0 }),
    duckRing: ring(duckRings, { sx: 0.6, sy: 0.6, o: 0 }),
    drop1: splash(-16, -16),
    drop2: splash(14, -20, 40),
    drop3: splash(22, -8, 90),
  });
}

// ─────────────────────────────────────────────────────────────── the cat, a butterfly and a sneeze

function cat(): readonly EmptyPart[] {
  const ms = 9000;
  const neck: Pt = [78.4, 64];
  const head = acts(ms, [
    [1900, { rot: 0 }, 'linear'],
    [2350, { rot: -4, y: -0.6 }],
    [2550, { rot: -3 }],
    [3050, { rot: -9, y: -2 }],
    [3150, { rot: 9, y: 4 }, 'in'],
    [3420, { rot: 6, y: 3 }],
    [3900, { rot: -2, y: 0 }],
    [4250, { rot: 0 }],
    [5000, { rot: 0 }, 'linear'],
    [5500, { rot: 4 }],
    [6300, { rot: 4 }, 'linear'],
    [6900, { rot: 0 }],
  ]);
  const flight = acts(
    ms,
    [
      [3120, { x: 0, y: 0 }, 'linear'],
      [3420, { x: 34, y: -26, rot: 70 }, 'out'],
      [3800, { x: 66, y: -44, rot: 30, o: 0 }, 'out'],
      [5600, { x: 70, y: -20, rot: -30, o: 0 }, 'linear'],
      [6000, { x: 56, y: -34, rot: -20, o: 1 }],
      [6600, { x: 34, y: -18, rot: -34 }],
      [7100, { x: 22, y: -38, rot: -10 }],
      [7600, { x: 6, y: -22, rot: -18 }],
      [8100, { x: 0, y: 0, rot: 0 }],
    ],
    {},
  );
  const flapping = acts(ms, [[3080, { o: 0 }, 'linear'], [3120, { o: 1 }, 'linear'], [7950, { o: 1 }, 'linear'], [8200, { o: 0 }, 'linear']], { o: 0 });
  const lids = acts(ms, [...shut(2480, 3700), ...blinks(4500, 4760, 7900)], { o: 0 });
  const squint = acts(ms, [[2500, { o: 1 }, 'linear'], [2560, { o: 0 }, 'linear'], [7900, { o: 0 }, 'linear'], [7950, { o: 1 }, 'linear']]);
  /** Parts of the face go with the head, and are there as much as `o` says. */
  const face = (o: (t: number) => number): Plan => ({ origin: neck, samples: 180, motion: rides(head, neck, neck, (t) => ({ o: o(t) })) });
  return scene('cat', ms, {
    head: { origin: neck, samples: 150, motion: head },
    eyes: face((t) => (1 - squint(t).o) * (1 - lids(t).o)),
    crossed: face((t) => squint(t).o * (1 - lids(t).o)),
    lids: face((t) => lids(t).o),
    puff: {
      origin: [46, 84],
      from: { o: 0, x: 14, sx: 0.5, sy: 0.5 },
      beats: [
        [3130, { o: 0 }, 'linear'],
        [3200, { o: 1 }, 'linear'],
        [3650, { x: 0, sx: 1.05, sy: 1.05 }, 'out'],
        [4100, { x: -6, sx: 1.2, sy: 1.2, o: 0 }, 'out'],
        [ms, { x: 14, sx: 0.5, sy: 0.5 }, 'linear'],
      ],
    },
    wings: {
      origin: [78.4, 57],
      samples: 200,
      motion: (t) => {
        const f = flight(t);
        const fast = flapping(t).o;
        const slow = 0.42 + 0.2 * turn(t, 5, -0.25);
        const beat = 0.62 + 0.36 * turn(t, 36);
        const on = head(t);
        const [x, y] = carried(neck, on, [78.4, 57]);
        const held = 1 - fast;
        return { ...f, x: f.x + (x - 78.4) * held, y: f.y + (y - 57) * held, rot: f.rot + on.rot * held, sx: slow * held + beat * fast };
      },
    },
  });
}

// ─────────────────────────────────────────────────────────────── the tortoise at full speed

function tortoise(): readonly EmptyPart[] {
  const step = 2600;
  const ms = step * 3;
  const hung: Pt = [60, 84];
  const bob = (t: number): GiftLoopPose => whole({ y: 0.55 * turn(t, 2), rot: 0.35 * turn(t, 1, 0.1) });
  const middle: Pt = [92, 90];
  /** A leg going back along the ground and coming forward through the air, a slow stride. */
  const leg = (hip: Pt, phase: number): Plan => ({
    origin: hip,
    ms: step,
    motion: (t) => {
      const u = (t + phase) % 1;
      const back = u < 0.7 ? u / 0.7 : 1 - giftLoopSmooth((u - 0.7) / 0.3);
      const lifted = u < 0.7 ? 0 : Math.sin(((u - 0.7) / 0.3) * Math.PI);
      return { rot: 11 - 22 * back, y: -1.6 * lifted };
    },
  });
  const nod = (t: number): GiftLoopPose => whole({ rot: 2.6 * turn(t, 1), y: 0.5 * turn(t, 2) });
  const gust = (born: number): Plan => ({
    ms: step / 2,
    wrap: born,
    motion: (t) => {
      const u = (((t - born) % 1) + 1) % 1;
      return { x: -4 + 16 * u, sx: 0.7 + 0.5 * u, o: Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2 };
    },
  });
  const slow = (of: (t: number) => GiftLoopPose): ((t: number) => GiftLoopPose) => (t) => of((t * 3) % 1);
  return scene('tortoise', ms, {
    tuft1: passing(0.42),
    tuft2: passing(0.92),
    farFront: leg([78, 89], 0.5),
    farBack: leg([122, 89], 0),
    belly: { origin: middle, ms: step, motion: bob },
    front: leg([72, 88], 0),
    back: leg([112, 88], 0.5),
    head: { origin: hung, ms: step, motion: rides(bob, middle, hung, nod) },
    lid: { origin: hung, samples: 180, motion: rides(slow(bob), middle, hung, (t) => ({ ...slow(nod)(t), o: seen(ms, blinks(1500, 5200))(t).o })) },
    shell: { origin: middle, ms: step, motion: bob },
    scarf: { origin: [79, 39], ms: step, samples: 60, motion: rides(bob, middle, [79, 39], (t) => ({ rot: 5 * turn(t, 4), sy: 1 + 0.16 * turn(t, 4, 0.3), sx: 1 + 0.05 * turn(t, 8) })) },
    snail: { origin: middle, ms: step, motion: rides(bob, middle, middle) },
    eyes: { origin: [72, 32], ms: step, samples: 40, motion: rides(bob, middle, [72, 32], (t) => ({ rot: 7 + 4 * turn(t, 4) })) },
    wind1: gust(0.1),
    wind2: gust(0.55),
    wind3: gust(0.8),
  });
}

// ─────────────────────────────────────────────────────────────── the stork, who knows nothing about any plug

function stork(): readonly EmptyPart[] {
  const ms = 9000;
  const nape: Pt = [83, 30.5];
  const held: Pt = [54.2, 20.4];
  const head = acts(ms, [
    [1300, { rot: 0 }, 'linear'],
    [1750, { rot: -9 }],
    [3100, { rot: -9 }, 'linear'],
    [3500, { rot: 3 }],
    [3800, { rot: 0 }],
    [6900, { rot: 0 }, 'linear'],
    ...[7000, 7100, 7200, 7300, 7400, 7500].map((at, i): GiftLoopBeat => [at, { rot: i % 2 ? -2.5 : 2.5 }, 'linear']),
    [7700, { rot: 0 }],
  ]);
  const swing = acts(ms, [
    [1500, { rot: 0 }, 'linear'],
    [1900, { rot: 12 }],
    [2250, { rot: -8 }],
    [2600, { rot: 5 }],
    [2950, { rot: 0 }],
    [3300, { rot: -10 }],
    [3700, { rot: 8 }],
    [4100, { rot: -4 }],
    [4500, { rot: 0 }],
  ]);
  const hip: Pt = [99.8, 64];
  return scene('stork', ms, {
    leg: {
      origin: hip,
      beats: [
        [4600, { sy: 1 }, 'linear'],
        [5100, { sy: 0.46, rot: 16 }],
        [6100, { sy: 0.46, rot: 16 }, 'linear'],
        [6550, { sy: 1, rot: 0 }],
      ],
    },
    hanging: { origin: [66.2, 104.4], samples: 150, motion: strung(head, nape, [66.2, 104.4], held) },
    plug: { origin: held, samples: 150, motion: rides(head, nape, held, (t) => ({ rot: swing(t).rot })) },
    head: { origin: nape, samples: 150, motion: head },
    lid: { origin: nape, samples: 180, motion: rides(head, nape, nape, seen(ms, blinks(800, 2150, 2420, 5500, 8300))) },
  });
}

// ─────────────────────────────────────────────────────────────── the egg that isn't ready yet

function hen(): readonly EmptyPart[] {
  const ms = 9000;
  const seat: Pt = [44, 104];
  const wobble = acts(ms, [
    [4000, { rot: 0 }, 'linear'],
    [4110, { rot: -5 }],
    [4250, { rot: 5 }],
    [4390, { rot: -4 }],
    [4530, { rot: 2 }],
    [4680, { rot: 0 }],
    [5200, { rot: 0 }, 'linear'],
    [5290, { rot: 6 }],
    [5410, { rot: -7 }],
    [5530, { rot: 6 }],
    [5650, { rot: -3 }],
    [5800, { rot: 0 }],
  ]);
  /** The chick, with the top of its egg for a hat: looking out, back in, and out again. */
  const out = acts(ms, [
    [1700, { y: 0 }, 'linear'],
    [1800, { y: -1.5 }],
    [2050, { y: 17.5 }, 'in'],
    [5760, { y: 17.5 }, 'linear'],
    [5960, { y: -4.5 }, 'out'],
    [6250, { y: 1 }],
    [6450, { y: 0 }],
  ]);
  const hat = acts(ms, [
    [1700, { x: 3, y: -16.4, rot: 9 }, 'linear'],
    [2050, { x: 0, y: 0, rot: 0 }, 'in'],
    [5760, { x: 0, y: 0, rot: 0 }, 'linear'],
    [5960, { x: 2, y: -23, rot: -9 }, 'out'],
    [6250, { x: 3, y: -14, rot: 13 }],
    [6500, { x: 3, y: -16.4, rot: 9 }],
  ], { x: 3, y: -16.4, rot: 9 });
  return scene('hen', ms, {
    hen: {
      origin: [107, 92],
      beats: [
        [2300, { rot: 0 }, 'linear'],
        [2900, { rot: -11, x: -2 }],
        [3500, { rot: -11, x: -2 }, 'linear'],
        [3700, { rot: -14, x: -2 }],
        [3950, { rot: -11 }],
        [5760, { rot: -11, x: -2 }, 'linear'],
        [5940, { rot: 7, x: 2, y: -7 }, 'out'],
        [6150, { rot: 4, x: 3, y: 0 }, 'in'],
        [6600, { rot: 0, x: 0 }],
      ],
    },
    legs: { beats: [[5790, { y: 0 }, 'linear'], [5940, { x: 2, y: -6 }, 'out'], [6150, { x: 3, y: 0 }, 'in'], [6600, { x: 0 }]] },
    hollow: { origin: seat, samples: 180, motion: rides(wobble, seat, seat) },
    chick: { origin: seat, samples: 180, motion: rides(wobble, seat, seat, (t) => ({ y: out(t).y })) },
    chickLid: { origin: [49.9, 67.7], samples: 180, motion: rides(wobble, seat, [49.9, 67.7], (t) => ({ y: out(t).y, o: seen(ms, blinks(700, 1000, 6900, 8200))(t).o })) },
    cap: { origin: [44, 80], samples: 180, motion: rides(wobble, seat, [44, 80], hat) },
    egg: { origin: seat, samples: 180, motion: wobble },
  });
}

// ─────────────────────────────────────────────────────────────── the hedgehog and the leaf that always comes back

function hedgehog(): readonly EmptyPart[] {
  const ms = 9000;
  const feet: Pt = [78, 104];
  const shake = Array.from({ length: 12 }, (_, i): GiftLoopBeat => [1500 + i * 75, { rot: i % 2 ? -3.2 : 3.2, x: i % 2 ? -1 : 1 }, 'linear']);
  const body = acts(ms, [
    [1000, { sy: 1 }, 'linear'],
    [1400, { sy: 0.95 }],
    ...shake,
    [2500, { rot: 0, x: 0, sy: 1 }],
    [7300, { sy: 1 }, 'linear'],
    [7420, { sy: 0.96 }],
    [7700, { sy: 1 }],
  ]);
  const stuck: Pt = [100, 48];
  const fall = acts(ms, [
    [2050, { x: 0, y: 0, rot: 0 }, 'linear'],
    [2350, { x: 12, y: -16, rot: 50 }, 'out'],
    [2900, { x: 24, y: 2, rot: 10 }],
    [3450, { x: 14, y: 22, rot: 62 }],
    [4000, { x: 32, y: 40, rot: 14 }],
    [4450, { x: 27, y: 55, rot: 26 }],
    [5800, { x: 27, y: 55, rot: 26 }, 'linear'],
    [6200, { x: 36, y: 34, rot: -30 }],
    [6650, { x: 22, y: 2, rot: -120 }],
    [7000, { x: 0, y: -16, rot: -230 }],
    [7320, { x: 0, y: 0, rot: -360 }, 'in'],
  ]);
  const lids = acts(ms, [...blinks(700), ...shut(1450, 2450), ...blinks(4700), ...shut(7340, 7900), ...blinks(8300)], { o: 0 });
  const face = (o: (t: number) => number): Plan => ({ origin: feet, samples: 240, motion: rides(body, feet, feet, (t) => ({ o: o(t) })) });
  return scene('hedgehog', ms, {
    body: { origin: feet, samples: 240, motion: body },
    eyes: face((t) => 1 - lids(t).o),
    lids: face((t) => lids(t).o),
    leaf: {
      origin: stuck,
      samples: 240,
      motion: (t) => {
        const f = fall(t);
        const on = Math.max(0, 1 - Math.hypot(f.x, f.y) / 6);
        const p = body(t);
        const [x, y] = carried(feet, p, stuck);
        return { ...f, rot: (f.rot % 360) + p.rot * on, x: f.x + (x - stuck[0]) * on, y: f.y + (y - stuck[1]) * on };
      },
    },
    gust: {
      from: { o: 0, x: 14 },
      beats: [
        [5500, { o: 0, x: 14 }, 'linear'],
        [5900, { o: 1, x: -10 }],
        [6700, { o: 0, x: -70 }, 'in'],
        [ms, { x: 14 }, 'linear'],
      ],
    },
  });
}

// ─────────────────────────────────────────────────────────────── the frog, holding a conversation

function frog(): readonly EmptyPart[] {
  const ms = 9000;
  const jaw: Pt = [65, 65];
  /** One croak: the throat fills like a balloon and is let go. */
  const croak = (at: number, size = 1): GiftLoopBeat[] => [
    [at, { sx: 0.34, sy: 0.3 }, 'linear'],
    [at + 260, { sx: size * 1.05, sy: size * 1.05 }, 'out'],
    [at + 420, { sx: size, sy: size }],
    [at + 760, { sx: 0.34, sy: 0.3 }],
  ];
  const throat = acts(
    ms,
    [[500, { sx: 1, sy: 1 }, 'linear'], [840, { sx: 0.34, sy: 0.3 }], ...croak(950, 0.8), ...croak(1800, 1.12), ...croak(5750, 0.9), ...croak(6550, 0.9), ...croak(7350, 0.9), [8300, { sx: 0.34, sy: 0.3 }, 'linear'], [8560, { sx: 1.05, sy: 1.05 }, 'out'], [8760, { sx: 1, sy: 1 }]],
    { sx: 1, sy: 1 },
  );
  const foot: Pt = [94, 92];
  const body: Move = (t) => ({ sy: 1 + 0.018 * throat(t).sx });
  const breath = (p: Pt, extra: Move): Plan => ({ origin: p, samples: 180, motion: rides((t) => whole(body(t)), foot, p, (t) => ({ ...extra(t), sy: extra(t).sy ?? 1 })) });
  const [far, near] = [acts(ms, blinks(3500, 6250), { o: 0 }), acts(ms, blinks(3900, 6250), { o: 0 })];
  const word = (at: number): GiftLoopBeat[] => [
    [2650, { sx: 1, sy: 1 }, 'linear'],
    [2660, { sx: 0, sy: 0 }, 'linear'],
    [at, { sx: 0, sy: 0 }, 'linear'],
    [at + 160, { sx: 1.25, sy: 1.25 }, 'out'],
    [at + 300, { sx: 1, sy: 1 }],
  ];
  return scene('frog', ms, {
    body: { origin: foot, samples: 180, motion: body },
    farEye: breath([51.9, 52.9], (t) => ({ o: 1 - far(t).o })),
    farLid: breath([52.1, 54.3], (t) => ({ o: far(t).o })),
    eye: breath([78.9, 53.4], (t) => ({ o: 1 - near(t).o })),
    lid: breath([78.9, 54.7], (t) => ({ o: near(t).o })),
    throat: { origin: jaw, samples: 240, motion: (t) => ({ ...rides((u) => whole(body(u)), foot, jaw)(t), sx: throat(t).sx, sy: throat(t).sy, o: giftLoopSmooth((throat(t).sx - 0.34) / 0.12) }) },
    bubble: {
      origin: [41, 49],
      beats: [
        [2500, { sx: 1, sy: 1 }, 'linear'],
        [2650, { sx: 1.08, sy: 1.08 }],
        [2760, { sx: 0.2, sy: 0.2, o: 0 }, 'in'],
        [5350, { sx: 0.2, sy: 0.2 }, 'linear'],
        [5400, { o: 1 }, 'linear'],
        [5620, { sx: 1.07, sy: 1.07 }, 'out'],
        [5800, { sx: 1, sy: 1 }],
      ],
    },
    dot1: { beats: word(5950) },
    dot2: { beats: word(6750) },
    dot3: { beats: word(7550) },
  });
}

// ─────────────────────────────────────────────────────────────── the hare who has made tea for everyone

function hare(): readonly EmptyPart[] {
  const ms = 9000;
  const neck: Pt = [90.5, 61];
  const head = acts(ms, [
    [2200, { rot: 0 }, 'linear'],
    [2500, { y: -2, rot: 3 }, 'out'],
    [3500, { y: -2, rot: 3 }, 'linear'],
    [4300, { y: 1.6, rot: -7 }],
    [5900, { y: 1.6, rot: -7 }, 'linear'],
    [6150, { y: -2.5, rot: 4 }, 'out'],
    [6500, { y: 0, rot: 0 }],
  ]);
  /** The ears search about like two aerials, stand up at a sound, and fall when it was nobody. */
  const ear = (dir: 1 | -1, fallen: number): ((t: number) => GiftLoopPose) =>
    acts(
      ms,
      [
        [350, { rot: -11 * dir }],
        [750, { rot: 9 * dir }],
        [1200, { rot: -8 * dir }],
        [1700, { rot: 6 * dir }],
        [2200, { rot: 0 }],
        [2420, { rot: dir * -3, sy: 1.08 }, 'out'],
        [3500, { rot: dir * -3, sy: 1.08 }, 'linear'],
        [4200, { rot: fallen, sy: 0.96 }, 'in'],
        [4450, { rot: fallen * 0.88 }],
        [4700, { rot: fallen }],
        [5900, { rot: fallen, sy: 0.96 }, 'linear'],
        [6120, { rot: -8 * dir, sy: 1.1 }, 'out'],
        [6400, { rot: 5 * dir, sy: 1 }],
        [6650, { rot: 0 }],
        [7400, { rot: 10 * dir }],
        [8100, { rot: -9 * dir }],
        [ms, { rot: 6 * dir }],
      ],
      { rot: 6 * dir },
    );
  const [farEar, nearEar] = [ear(1, 62), ear(-1, -74)];
  const lids = acts(ms, [...blinks(900, 2700, 2950), ...shut(4350, 5700), ...blinks(6900)], { o: 0 });
  const onHead = (p: Pt, extra: Move): Plan => ({ origin: p, samples: 180, motion: rides(head, neck, p, extra) });
  const steam = (born: number): Plan => ({
    ms: 3000,
    wrap: born,
    samples: 30,
    motion: (t) => {
      const u = (((t - born) % 1) + 1) % 1;
      return { x: 1.4 * Math.sin(2 * Math.PI * u), y: 4 - 13 * u, sx: 0.8 + 0.4 * u, sy: 0.7 + 0.4 * u, o: 0.85 * giftLoopSmooth(u / 0.25) * (1 - giftLoopSmooth((u - 0.45) / 0.5)) };
    },
  });
  return scene('hare', ms, {
    body: { origin: [100, 105], samples: 90, motion: (t) => ({ sy: 1 - 0.012 * head(t).y * 0.5 }) },
    farEar: onHead([88.7, 44.7], farEar),
    ear: onHead([83.9, 43.6], nearEar),
    head: { origin: neck, samples: 180, motion: head },
    eyes: onHead(neck, (t) => ({ o: 1 - lids(t).o })),
    lids: onHead(neck, (t) => ({ o: lids(t).o })),
    wisp1: steam(0.2),
    wisp2: steam(0.65),
    wisp3: steam(0.9),
  });
}

// ─────────────────────────────────────────────────────────────── the ladybird that will not leave a picture hanging straight

function ladybird(): readonly EmptyPart[] {
  const ms = 9000;
  const nail: Pt = [80, 13.4];
  const foot: Pt = [80.5, 44];
  const [left, right] = [-33, 33];
  const walk = acts(
    ms,
    [
      [900, { x: left, sx: 1 }, 'linear'],
      [1080, { sx: -1 }],
      [1300, { x: left }, 'linear'],
      [4300, { x: right }, 'linear'],
      [5400, { x: right, sx: -1 }, 'linear'],
      [5580, { sx: 1 }],
      [5800, { x: right }, 'linear'],
      [8800, { x: left }, 'linear'],
    ],
    { x: left, sx: 1 },
  );
  /** The frame answers its weight a moment late, and swings a little past before it hangs. */
  const tilt = acts(
    ms,
    [
      [1500, { rot: -7 }, 'linear'],
      [4400, { rot: 8.6 }],
      [4750, { rot: 5.8 }],
      [5100, { rot: 7.6 }],
      [5400, { rot: 7 }],
      [6000, { rot: 7 }, 'linear'],
      [ms, { rot: -7 }],
    ],
    { rot: -7 },
  );
  const steps = (t: number): number => Math.min(1, Math.abs(walk(Math.min(1, t + 0.004)).x - walk(Math.max(0, t - 0.004)).x) / 0.5);
  const rider = (origin: Pt, extra: Move = () => ({})): Plan => ({
    origin,
    samples: 240,
    motion: (t) => {
      const w = walk(t);
      const bob = 0.35 * steps(t) * Math.abs(turn(t, 30));
      const on = rides(tilt, nail, [foot[0] + w.x, foot[1]])(t);
      const flip = origin[0] - foot[0];
      const e = whole(extra(t));
      const a = ((on.rot ?? 0) * Math.PI) / 180;
      const dx = flip * (w.sx - 1);
      return { x: w.x + (on.x ?? 0) + dx * Math.cos(a), y: (on.y ?? 0) - bob + dx * Math.sin(a), rot: (on.rot ?? 0) + e.rot, sx: w.sx };
    },
  });
  return scene('ladybird', ms, {
    frame: { origin: nail, samples: 90, motion: tilt },
    legs: rider(foot, (t) => ({ rot: 7 * steps(t) * turn(t, 60) })),
    body: rider(foot),
  });
}

// ─────────────────────────────────────────────────────────────── the woodpecker at the letterbox

function woodpecker(): readonly EmptyPart[] {
  const ms = 9000;
  const neck: Pt = [106, 48];
  const knock = (at: number, times: number): GiftLoopBeat[] =>
    Array.from({ length: times }, (_, i): GiftLoopBeat[] => [
      [at + i * 170, { rot: 13, x: 2.4 }, 'out'],
      [at + i * 170 + 70, { rot: -1.5, x: -0.4 }, 'in'],
    ]).flat();
  const hits = [2700, 2870, 3040, 4000, 4170, 4340, 4510].map((at) => at + 70);
  const head = acts(ms, [
    [500, { rot: 0 }, 'linear'],
    [900, { rot: 9 }],
    [1700, { rot: 9 }, 'linear'],
    [2100, { rot: 0 }],
    [2550, { rot: 0 }, 'linear'],
    ...knock(2700, 3),
    [3300, { rot: 0, x: 0 }],
    [3500, { rot: -8 }],
    [3800, { rot: 0 }],
    ...knock(4000, 4),
    [4850, { rot: 0, x: 0 }],
    [5350, { rot: 0 }, 'linear'],
    [5520, { rot: 15, x: 3 }, 'out'],
    [6300, { rot: 11, x: 2 }],
    [7600, { rot: 11, x: 2 }, 'linear'],
    [8100, { rot: 0, x: 0 }],
  ]);
  const jolt = acts(ms, hits.flatMap((at): GiftLoopBeat[] => [[at - 10, { x: 0 }, 'linear'], [at + 25, { x: -1.1 }, 'linear'], [at + 80, { x: 0 }, 'linear']]));
  return scene('woodpecker', ms, {
    box: { samples: 300, motion: jolt },
    flap: {
      origin: [61, 41.6],
      from: { sy: 0.3 },
      beats: [
        [900, { sy: 0.3 }, 'linear'],
        [1080, { sy: 1 }, 'in'],
        [1180, { sy: 0.82 }],
        [1290, { sy: 1 }],
        ...hits.flatMap((at): GiftLoopBeat[] => [[at - 10, { sy: 1, x: 0 }, 'linear'], [at + 25, { x: -1.1, sy: 0.86 }, 'linear'], [at + 80, { x: 0, sy: 1 }, 'linear']]),
        [5150, { sy: 1 }, 'linear'],
        [5350, { sy: 0.24 }, 'out'],
        [5550, { sy: 0.34 }],
        [5800, { sy: 0.3 }],
      ],
    },
    head: { origin: neck, samples: 300, motion: head },
    wings: {
      origin: [30, 34],
      samples: 240,
      motion: (t) => {
        const f = flight(t);
        return { ...f, sx: f.sx * (0.6 + 0.38 * turn(t, 40)) };
      },
    },
  });
}

/** The one thing that was in the letterbox: out of the slot, a round in the air, and away. */
const flight = acts(
  9000,
  [
    [700, { x: -3, y: -7, rot: -8 }],
    [1500, { x: -17, y: -22, rot: -24, o: 0 }],
    [5000, { x: 31, y: 12, sx: 0.2, sy: 0.2, rot: 20 }, 'linear'],
    [5330, { o: 0 }, 'linear'],
    [5380, { o: 1 }, 'linear'],
    [5900, { x: 16, y: 20, sx: 0.8, sy: 0.8, rot: -20 }],
    [6600, { x: -8, y: 10, sx: 1, sy: 1, rot: -10 }],
    [7300, { x: -14, y: 24, rot: 10 }],
    [8100, { x: -4, y: 12, rot: 6 }],
    [9000, { x: 0, y: 0, rot: 0 }],
  ],
);

// ─────────────────────────────────────────────────────────────── nobody home: the tortoise that comes out at the wrong end

function gone(): readonly EmptyPart[] {
  const ms = 9000;
  const [door, back]: [Pt, Pt] = [[48, 96], [114, 96]];
  const front = acts(
    ms,
    [
      [1800, { x: 13, y: 3 }, 'linear'],
      [2150, { x: 50, y: 2.5 }, 'in'],
      [7400, { x: 50, y: 2.5 }, 'linear'],
      [8100, { x: 13, y: 3 }],
    ],
    { x: 13, y: 3 },
  );
  const rear = acts(
    ms,
    [
      [3500, { x: -50, y: 2.5 }, 'linear'],
      [3900, { x: -1, y: 0 }, 'out'],
      [4100, { x: -3, y: 0 }],
      [4700, { x: -3, rot: 0 }, 'linear'],
      [5050, { x: -3, rot: -7 }],
      [5700, { x: -3, rot: -7 }, 'linear'],
      [6050, { x: -3, rot: 0 }],
      [6400, { x: -3, y: 0 }, 'linear'],
      [6700, { x: -50, y: 2.5 }, 'in'],
    ],
    { x: -50, y: 2.5 },
  );
  const rock = (at: number, side: 1 | -1): GiftLoopBeat[] => [
    [at, { rot: 0, y: 0 }, 'linear'],
    [at + 120, { rot: 2.2 * side, y: -1.2 }, 'out'],
    [at + 280, { rot: -1.4 * side, y: 0 }],
    [at + 460, { rot: 0 }],
  ];
  return scene('gone', ms, {
    head: { origin: door, samples: 150, motion: front },
    lid: { origin: door, samples: 180, motion: rides(front, door, door, seen(ms, blinks(600, 1200, 8500))) },
    wrongHead: { origin: back, samples: 150, motion: rear },
    wrongLid: { origin: back, samples: 180, motion: rides(rear, back, back, seen(ms, blinks(4300, 4520, 5400, 6200))) },
    shell: { origin: [81, 105], beats: [...rock(2100, 1), ...rock(2750, -1), ...rock(3480, 1), ...rock(6680, -1)] },
  });
}

// ─────────────────────────────────────────────────────────────── the hoopoe and the bookworm

function hoopoe(): readonly EmptyPart[] {
  const ms = 9000;
  const hip: Pt = [118, 88];
  const crown: Pt = [103.5, 57.4];
  const bow = acts(ms, [
    [1900, { rot: 0 }, 'linear'],
    [3000, { rot: 0 }, 'linear'],
    [3500, { rot: -13, x: -3 }],
    [4100, { rot: -13, x: -3 }, 'linear'],
    [4250, { rot: -16 }, 'in'],
    [4380, { rot: -12 }, 'out'],
    [4560, { rot: -16 }, 'in'],
    [4700, { rot: -12 }, 'out'],
    [5400, { rot: -12, x: -3 }, 'linear'],
    [5600, { rot: 6, x: 2 }, 'out'],
    [6000, { rot: 0, x: 0 }],
  ]);
  /** 1 with the crest spread like a fan, 0 with it laid along the nape. */
  const fan = acts(ms, [
    [1800, { o: 1 }, 'linear'],
    [2300, { o: 0 }],
    [5420, { o: 0 }, 'linear'],
    [5560, { o: 1.08 }, 'out'],
    [5750, { o: 1 }],
  ]);
  const feathers = (folded: number): Plan => ({
    origin: crown,
    samples: 180,
    motion: rides(bow, hip, crown, (t) => ({ rot: folded * (1 - fan(t).o), sx: 1 - 0.12 * (1 - fan(t).o), sy: 1 - 0.12 * (1 - fan(t).o) })),
  });
  const worm = acts(ms, [
    [500, { rot: 5 }],
    [900, { rot: -5 }],
    [1300, { rot: 3 }],
    [1500, { rot: 0 }],
    [1750, { y: -2 }],
    [2050, { y: 44 }, 'in'],
    [5350, { y: 44 }, 'linear'],
    [5620, { y: -4 }, 'out'],
    [5850, { y: 1 }],
    [6050, { y: 0 }],
    [6900, { rot: 0 }, 'linear'],
    [7250, { rot: 6 }],
    [7650, { rot: -6 }],
    [8050, { rot: 5 }],
    [8450, { rot: 0 }],
  ]);
  return scene('hoopoe', ms, {
    worm: { origin: [47, 84], window: [0, -10, 160, 93], samples: 150, motion: worm },
    crest3: feathers(128),
    crest2: feathers(92),
    crest1: feathers(54),
    crest0: feathers(16),
    body: { origin: hip, samples: 150, motion: bow },
    eyes: { origin: hip, samples: 180, motion: rides(bow, hip, hip, (t) => ({ o: 1 - seen(ms, blinks(1100, 3700, 6500, 8300))(t).o! })) },
    lids: { origin: hip, samples: 180, motion: rides(bow, hip, hip, seen(ms, blinks(1100, 3700, 6500, 8300))) },
  });
}

// ─────────────────────────────────────────────────────────────── the chick that types with its feet

function typist(): readonly EmptyPart[] {
  const ms = 9000;
  /** A mark is typed where the machine's middle is, so the paper stands a step further left after each. */
  const ends = -18.5;
  const starts = [15.5, 7, -1.5, -10] as const;
  const lands = [2590, 3470, 4350, 5230] as const;
  const line = 11;
  const steps: GiftLoopBeat[] = [
    [1330, { x: ends }, 'linear'],
    [1760, { x: starts[0] }],
    ...lands.flatMap((at, i): GiftLoopBeat[] => [
      [at + 20, { x: starts[i]! }, 'linear'],
      [at + 110, { x: starts[i + 1] ?? ends }, 'out'],
    ]),
  ];
  /** On the paper: it goes along with the carriage, and does something of its own while that stands still. */
  const written = (own: readonly GiftLoopBeat[], from: Partial<GiftLoopPose> = {}): Plan => ({ from: { x: ends, ...from }, beats: [...steps, ...own].sort((a, b) => a[0] - b[0]) });
  // The line just typed takes the place of the full one it looks like, unseen, so the next round starts as this one did.
  const again = 8000;
  const typed = (i: number): Plan =>
    written([[lands[i]! - 1, { o: 0 }, 'linear'], [lands[i]!, { o: 1 }, 'linear'], [again, { o: 1 }, 'linear'], [again + 1, { o: 0 }, 'linear']], { o: 0 });
  const feet: Pt = [80, 90];
  const hop = (land: number, to: Partial<GiftLoopPose>, high: number): GiftLoopBeat[] => [
    [land - 330, { y: 0, sy: 1 }, 'linear'],
    [land - 240, { sy: 0.88, sx: to.sx }],
    [land - 110, { y: -high, x: to.x, sy: 1.06 }, 'out'],
    [land, { y: 0, sy: 1 }, 'in'],
    [land + 60, { sy: 0.9 }, 'out'],
    [land + 170, { sy: 1 }],
  ];
  const chick = acts(
    ms,
    [
      // off the keys in one great leap, and the carriage flies back
      ...hop(1500, { x: 0, sx: 1 }, 17),
      ...hop(lands[0], { x: -15, sx: 1 }, 8),
      ...hop(lands[1], { x: 14, sx: -1 }, 11),
      ...hop(lands[2], { x: -6, sx: 1 }, 10),
      ...hop(lands[3], { x: 5, sx: -1 }, 8),
      [5900, { sx: -1 }, 'linear'],
      [6000, { sx: 1 }],
      ...hop(6700, { x: 5, sx: 1 }, 5),
      ...hop(7250, { x: 5, sx: 1 }, 5),
    ],
    { x: 5 },
  );
  const eye: Pt = [73.1, 66.8];
  return scene('typist', ms, {
    paper: written([]),
    carriage: written([]),
    upper: written([[1800, { y: 0, o: 1 }, 'linear'], [2000, { y: -line, o: 0 }], [again, { o: 0 }, 'linear'], [again + 1, { y: 0, o: 1 }, 'linear']]),
    lower: written([[1800, { y: 0 }, 'linear'], [2000, { y: -line }], [again, { y: -line }, 'linear'], [again + 1, { y: 0 }, 'linear']]),
    mark1: typed(0),
    mark2: typed(1),
    mark3: typed(2),
    mark4: typed(3),
    chick: { origin: feet, samples: 240, motion: chick },
    chickLid: { origin: eye, samples: 240, motion: rides(chick, feet, eye, seen(ms, blinks(500, 6250, 7900, 8250))) },
  });
}

// ─────────────────────────────────────────────────────────────── the snail that passes a picture on, in its own time

function snail(): readonly EmptyPart[] {
  const ms = 9000;
  const foot: Pt = [84, 105.6];
  const glide = (t: number): GiftLoopPose => whole({ sx: 1 + 0.03 * turn(t, 4), sy: 1 - 0.022 * turn(t, 4) });
  /** The picture leans back, and back it comes. */
  const leans = acts(ms, [
    [3300, { rot: 0 }, 'linear'],
    [4100, { rot: 13, x: 1 }],
    [4450, { rot: 10 }],
    [4800, { rot: 13 }],
    [5500, { rot: 13, x: 1 }, 'linear'],
    [6000, { rot: -5, x: -1 }],
    [6350, { rot: 3 }],
    [6700, { rot: 0, x: 0 }],
  ]);
  /** Both eyes go round to see about it. */
  const looks = acts(ms, [
    [4000, { rot: 0 }, 'linear'],
    [4450, { rot: 30 }],
    [5700, { rot: 26 }, 'linear'],
    [6300, { rot: 0 }],
  ]);
  const corner: Pt = [97, 62];
  const stalks: Pt = [50.2, 57.7];
  const eyes = (o: Move): Plan => ({ origin: stalks, samples: 180, motion: rides(glide, foot, stalks, (t) => ({ rot: looks(t).rot + 3 * turn(t, 5), o: o(t).o ?? 1 })) });
  return scene('snail', ms, {
    tuft1: passing(0.42),
    tuft2: passing(0.92),
    picture: { origin: corner, samples: 150, motion: rides(glide, foot, corner, (t) => ({ x: leans(t).x, rot: leans(t).rot + 1.2 * turn(t, 4, 0.2) })) },
    snail: { origin: foot, samples: 90, motion: glide },
    cord: { origin: foot, samples: 90, motion: glide },
    eyes: eyes(() => ({})),
    lids: eyes(seen(ms, blinks(1300, 3000, 7300, 7600))),
  });
}

const MAKERS: Readonly<Record<EmptySceneName, () => readonly EmptyPart[]>> = { duck, cat, tortoise, stork, hen, hedgehog, frog, hare, ladybird, woodpecker, gone, hoopoe, typist, snail };
const made = new Map<EmptySceneName, readonly EmptyPart[]>();

/** A scene's parts, back to front; worked out the first time it is shown and kept. */
export function emptyScene(name: EmptySceneName): readonly EmptyPart[] {
  let parts = made.get(name);
  if (!parts) made.set(name, (parts = MAKERS[name]()));
  return parts;
}
