/**
 * The flight as it is seen: an eye that follows the pigeon through the valley. The game says where the flock is, how far
 * ahead the clouds hang and what became of them; this moves the eye, the speed and the height with it, and draws it all.
 *
 * Near things are told in the flight's own space: the pigeon flies at its middle, `x` to its right, `y` up and `z` behind it.
 */
import type { Tones, Pose } from '../pigeon';
import { TAU, W, clamp, clamp01, hexRgb, mix, rng, smooth } from '../paint';
import { makeBirds, type Bird } from './bird';
import { makeFinish } from './finish';
import type { GL } from './gl';
import { lightAt, makeAir } from './light';
import { dot, lens, place, times, turned, viewOf, type Frame, type Vec3 } from './math';
import { makeProps } from './props';
import { makePictures, type PictureName } from './pictures';
import { makeNames, type Laid, type Name } from './names';
import { CLOUD, FEATHER, MIST, SCRAP, WISP, makePuffs, type Hole, type Puff, type Rgb } from './puffs';
import { makeSky } from './sky';
import { inSight, makeTerrain } from './terrain';
import { LAND, groundAt, riverTurn, riverX } from './valley';

/** Half the height of the picture, one unit away: wider at speed. */
const LENS = 0.6;
/** How far ahead of the pigeon the clouds wait. */
const AHEAD = 34;
/** How far the pigeon shoots ahead of the eye in a dive, and so how far ahead a cloud is when it is hit. */
const SURGE = 3.2;
export const CONTACT = (SURGE + 0.3) / AHEAD;
/** How far the land is drawn, and its trees, and their shadows: on the strongest phone, and on the weakest. */
/** Below this much of itself, the land is drawn with fewer steps and every other tree. */
const PLAIN = 0.6;
const SIGHT = [1450, 860] as const;
const TREES = [900, 480] as const;
const SHADOWS = [560, 240] as const;

export type CloudState = 'idle' | 'right' | 'wrong';

export interface SceneCloud {
  /** its lane, in the page's units, and its width there while it waits */
  x: number;
  w: number;
  /** how far above the row's own height it waits, in the page's units */
  high: number;
  /** how far ahead it is: 1 where it waits, 0 at the pigeon */
  ahead: number;
  grow: number;
  fade: number;
  golden: boolean;
  state: CloudState;
  /** how far it has taken on the colour of its state */
  tint: number;
  seed: number;
  /** seconds since the pigeon shot into it, or below 0 */
  burst: number;
  /** the word it holds, and how plainly that is to be read */
  said: Name;
  label: number;
  /** the pigeon is on its way into it */
  sought: boolean;
}

export interface SceneBird {
  /** its place in the flight's space, before the turn toward a cloud */
  at: Vec3;
  pose: Pose;
  size: number;
  tones: Tones;
}

export interface SceneState {
  view: 'intro' | 'play' | 'result';
  /** seconds since the opening of a flight began, or below 0 once it is over */
  opening: number;
  /** where the pigeon should stand on the page while a panel is open, from the top (0) to the foot (1) */
  hold: number;
  /** the pigeon's lane, in the page's units, and how far it has turned out of the middle into it */
  lane: number;
  reach: number;
  /** the pigeon first, then its friends */
  birds: readonly SceneBird[];
  clouds: readonly SceneCloud[];
  /** from 0, gliding along, to 1, wings shut in a dive */
  dash: number;
  /** a cloud is chosen and the pigeon is on its way */
  bound: boolean;
  day: number;
  shake: number;
  still: boolean;
}

export interface Placed {
  x: number;
  y: number;
  /** how large it looks beside the size it has while it waits */
  scale: number;
}

/** How much of itself the flight shows: less on a phone that cannot draw it all in time. */
export interface Look {
  /** the land is drawn through a camera's finish: glow, and things drawn out as they rush past */
  film: boolean;
  /** from 1, all of the land as far as the eye reaches, to 0 */
  rich: number;
  /** the words are painted into their clouds, rather than laid over them by the page */
  words?: boolean;
}

export interface Scene {
  /** The page's size in points and its height in its own units. */
  resize(width: number, height: number, tall: number, look: Look): void;
  picture(name: PictureName, picture: TexImageSource): void;
  draw(dt: number, state: SceneState): void;
  /** Where a cloud was last drawn, in the page's units, or null once it is behind the eye. */
  cloudAt(cloud: SceneCloud): Placed | null;
  /** Where the pigeon was last drawn, in the page's units. */
  birdAt(): { x: number; y: number };
  feathers(colour: string, count: number): void;
  scraps(colours: readonly string[], count: number): void;
}

const SHADES: Readonly<Record<'idle' | 'golden' | 'right' | 'wrong', readonly [lit: Rgb, shade: Rgb]>> = {
  idle: [hexRgb('#ffffff'), hexRgb('#ffffff')],
  golden: [hexRgb('#ffdf9e'), hexRgb('#ffe0b0')],
  right: [hexRgb('#c9f5c9'), hexRgb('#a5e6b4')],
  wrong: [hexRgb('#a9a9b4'), hexRgb('#8f929e')],
};
const INK = hexRgb('#17242b');
const INK_RIGHT = hexRgb('#0a5a2c');
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Clouds that stand over the hills and along the far end of the valley. */
interface Drift {
  u: number;
  s: number;
  y: number;
  r: number;
  look: number;
}
const DRIFTS: readonly Drift[] = (() => {
  const r = rng(7);
  return Array.from({ length: 26 }, (_, i) => {
    const wide = 34 + r() * r() * 120;
    return { u: (i % 2 ? 1 : -1) * (60 + r() * 420), s: ((i + r() * 0.8) / 26) * LAND, y: 118 + r() * 90 + wide * 0.5, r: wide, look: CLOUD + Math.floor(r() * 4) };
  });
})();

/** Something loose in the air of the flight: a wisp torn from a cloud, a streak of air, a feather, a scrap of colour. */
interface Bit {
  at: [number, number, number];
  v: [number, number, number];
  r: number;
  grow: number;
  look: number;
  turn: number;
  spin: number;
  alpha: number;
  life: number;
  span: number;
  lit: Rgb;
  shade: Rgb;
  long: number;
  /** how much of the flight's own speed carries it back past the eye */
  wind: number;
}

/** Where the eye stands round the pigeon, and how it looks. */
interface Eye {
  around: number;
  above: number;
  away: number;
  /** looks this far over the pigeon */
  tilt: number;
  /** the picture's middle moved up the page, in half heights */
  lift: number;
}
const CHASE: Eye = { around: 0, above: 0.43, away: 5, tilt: 0.262, lift: 0 };

/** A flight opens low over the water: the pigeon rushes past the eye, which catches it up, looks at it from the side and falls in behind. */
export const OPENING = 3.6;
const SHOTS: ReadonlyArray<readonly [at: number, eye: Eye]> = [
  [0, { around: 0.5, above: 0.05, away: 3.4, tilt: 0.12, lift: 0 }],
  [1.15, { around: 1.2, above: 0.02, away: 2.5, tilt: 0.04, lift: 0 }],
  [2.1, { around: 1.02, above: 0.16, away: 2.7, tilt: 0.06, lift: 0 }],
  [OPENING, CHASE],
];
function shotAt(t: number): Eye {
  const i = Math.max(0, SHOTS.findIndex((x) => x[0] > t) - 1);
  const [a, from] = SHOTS[t >= OPENING ? SHOTS.length - 1 : i]!;
  const [b, to] = SHOTS[Math.min(SHOTS.length - 1, t >= OPENING ? SHOTS.length - 1 : i + 1)]!;
  const u = b > a ? smooth(clamp01((t - a) / (b - a))) : 1;
  return { around: mix(from.around, to.around, u), above: mix(from.above, to.above, u), away: mix(from.away, to.away, u), tilt: mix(from.tilt, to.tilt, u), lift: 0 };
}

const near = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * Math.min(1, dt * rate);

export function makeScene(gl: GL): Scene {
  const air = makeAir(gl);
  const pictures = makePictures(gl);
  const terrain = makeTerrain(gl);
  const props = makeProps(gl, terrain.shadeAt);
  const sky = makeSky(gl);
  const birds = makeBirds(gl);
  const puffs = makePuffs(gl);
  const names = makeNames(gl);
  const finish = makeFinish(gl);

  let H = 780;
  let film = false;
  let words = false;
  let rich = 1;
  let aspect = 0.5;
  let clock = 0;
  let along = 60;
  let pace = 30;
  let height = 38;
  let climb = 0;
  let half = LENS;
  let follow = 0;
  let lean = 0;
  let bits: Bit[] = [];
  let streaks = 0;
  let eye: Eye | null = null;
  let view: SceneState['view'] = 'intro';
  /** The line of fog behind the pigeon, from its tail backwards, and how much more of it is still to come. */
  const fog: Array<{ at: [number, number, number]; age: number; dense: number }> = [];
  let fogging = 0;
  const pierced = new WeakSet<SceneCloud>();
  let last: { cam: Frame; flight: Frame; lift: number; half: number; bird: Vec3 } | null = null;

  /** From the page's units across to the flight's, for something `ahead` of the pigeon by that many units. */
  const across = (px: number): number => ((px - W / 2) / W) * 2 * LENS * aspect * (AHEAD + CHASE.away * Math.cos(CHASE.above));
  /** The height at which a waiting cloud stands in the middle of its place on the page. */
  const cloudY = Math.sin(CHASE.above) * CHASE.away + (AHEAD + CHASE.away) * Math.tan(Math.atan(0.26 * LENS) - (CHASE.above - CHASE.tilt));

  const project = (p: Vec3): { x: number; y: number; deep: number } | null => {
    if (!last) return null;
    const { cam } = last;
    const d: Vec3 = [p[0] - cam.at[0], p[1] - cam.at[1], p[2] - cam.at[2]];
    const deep = -(d[0] * cam.back[0] + d[1] * cam.back[1] + d[2] * cam.back[2]);
    if (deep < 0.4) return null;
    const x = (d[0] * cam.right[0] + d[1] * cam.right[1] + d[2] * cam.right[2]) / (deep * last.half * aspect);
    const y = (d[0] * cam.up[0] + d[1] * cam.up[1] + d[2] * cam.up[2]) / (deep * last.half) + last.lift;
    return { x: (x * 0.5 + 0.5) * W, y: (0.5 - y * 0.5) * H, deep };
  };
  /** How far a cloud still has to come before it is hit, from 1 to 0. */
  const toCome = (c: SceneCloud): number => clamp01((c.ahead - CONTACT) / (1 - CONTACT));
  /** A place in the land, as the flight has it: across, up, and back from the pigeon. */
  const own = (p: Vec3): Vec3 => {
    const f = last!.flight;
    const d: Vec3 = [p[0] - f.at[0], p[1] - f.at[1], p[2] - f.at[2]];
    return [dot(d, f.right), dot(d, f.up), dot(d, f.back)];
  };
  /** Where the pigeon is seen through something that lies `z` along the flight, or null once that is behind the eye. */
  const through = (z: number): Vec3 | null => {
    const from = own(last!.cam.at);
    const to = own(last!.bird);
    const k = (from[2] - z) / (from[2] - to[2]);
    return k > 0.05 ? [mix(from[0], to[0], k), mix(from[1], to[1], k), z] : null;
  };
  const waits = (c: SceneCloud): [number, number, number] => [across(c.x), mix(-0.35, cloudY + (c.high / H) * 2 * LENS * (AHEAD + CHASE.away), toCome(c)) + Math.sin(clock * 1.1 + c.seed) * 0.1 * smooth(clamp01(c.ahead * 3 - 1)), -c.ahead * AHEAD];
  /** Where a cloud is: the one the pigeon has chosen comes round before its eye, to be hit in the middle. */
  const cloudPlace = (c: SceneCloud): Vec3 => {
    const o = waits(c);
    const met = c.sought ? through(o[2]) : null;
    if (!met) return o;
    const k = smooth(clamp01((0.6 - c.ahead) / (0.6 - CONTACT)));
    return [mix(o[0], met[0], k), mix(o[1], met[1], k), o[2]];
  };
  /** A cloud draws together as it nears, so that it is seen whole when the pigeon goes through it. */
  const swell = (c: SceneCloud): number => mix(0.5, 1, smooth(toCome(c)));

  const loose = (b: Partial<Bit> & Pick<Bit, 'at' | 'v'>): void => {
    if (bits.length > 220) bits.shift();
    bits.push({ r: 0.1, grow: 0, look: MIST, turn: 0, spin: 0, alpha: 0.5, life: 1, span: 0.8, lit: SHADES.idle[0], shade: SHADES.idle[1], long: 0, wind: 1, ...b });
  };

  return {
    resize(width, tall, pageH, look) {
      rich = look.rich;
      words = Boolean(look.words);
      pictures.fine(rich < PLAIN ? 1 : 8);
      film = look.film && Boolean(finish);
      if (film) finish?.resize(width, tall);
      gl.viewport(0, 0, width, tall);
      aspect = width / Math.max(1, tall);
      H = pageH;
    },
    picture: (name, picture) => pictures.put(name, picture),
    feathers(colour, count) {
      const lit = hexRgb(colour);
      for (let i = 0; i < count; i++) {
        loose({ at: [(Math.random() - 0.5) * 1.2, Math.random() * 0.3, 0.2], v: [(Math.random() - 0.5) * 2.4, 0.4 + Math.random(), 1 + Math.random() * 1.4], r: 0.08 + Math.random() * 0.05, look: FEATHER, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 4, alpha: 1, span: 1.7, lit, shade: blend(lit, [40, 44, 60], 0.35), wind: 0.05 });
      }
    },
    scraps(colours, count) {
      for (let i = 0; i < count; i++) {
        const lit = hexRgb(colours[i % colours.length] ?? '#ffffff');
        const a = Math.random() * TAU;
        const v = 1.6 + Math.random() * 3.4;
        loose({ at: [0, 0, -2.5], v: [Math.cos(a) * v, Math.sin(a) * v * 0.9 + 1, -2 + Math.random() * 3], r: 0.05 + Math.random() * 0.06, look: i % 3 ? SCRAP : FEATHER, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 14, alpha: 1, span: 1.9, lit, shade: blend(lit, [30, 40, 50], 0.3), wind: 0 });
      }
    },
    draw(dt, state) {
      clock += dt;
      const lead = state.birds[0];
      if (!lead) return;
      const moving = state.still ? 0 : 1;
      const dive = state.view === 'play' ? state.dash : 0;
      // ── speed and height: a glide along the valley, a plunge toward the water for a cloud, and the swoop back up
      const opening = state.view === 'play' && state.opening >= 0 ? state.opening : -1;
      const wanted = opening >= 0 ? mix(74, 34, smooth(clamp01((opening - 1.2) / 2))) : state.view === 'play' ? (state.bound ? mix(58, 118, dive) : 34) : 26;
      pace = near(pace, wanted, wanted > pace ? 2.6 : 1.1, dt);
      if (opening === 0 || (opening > 0 && opening <= dt * 1.5)) {
        pace = 74;
        height = 15;
        climb = 0;
      }
      along += pace * dt * moving;
      const s = along % LAND;
      const wish = opening >= 0 ? mix(15, 38, smooth(clamp01((opening - 1) / 2.2))) : state.view === 'play' ? (state.bound ? mix(24, 15, dive) : 38) : state.view === 'result' ? 150 : 40;
      const push = (wish - height) * (state.bound ? 5.5 : 2.2) - climb * (state.bound ? 3.4 : 2.6);
      if (moving) {
        climb += push * dt;
        height += climb * dt;
      }
      const floor = groundAt(0, s).y + 13;
      if (height < floor) height = floor;
      const heading = Math.atan(riverTurn(s + 30));
      const flight = turned({ right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], at: [riverX(s) * 0.92, height, -s] }, -heading, 0, 0);

      // ── the pigeon: a little to the side while it waits, over to the cloud's own lane as it dives into it
      const beside = ((state.lane - W / 2) / W) * 2 * LENS * aspect * CHASE.away * 0.42;
      const x = mix(beside, across(state.lane), state.reach);
      // at the opening it comes from behind the eye, close by its shoulder
      const rush = opening >= 0 ? 1 - smooth(clamp01(opening / 1.05)) : 0;
      const y = mix(0, -0.35, state.reach) + rush * 0.7 + (state.still ? 0 : Math.sin(clock * 1.7) * 0.05 * (1 - dive));
      const z = -SURGE * dive * dive + rush * 6.4;
      // the eye trails behind a turn, but never lets the pigeon out of the picture
      follow = near(follow, state.view === 'play' ? mix(x * 0.3, x, state.reach) : x, state.reach > 0.02 ? 6.5 : 2.6, dt);
      follow = clamp(follow, x - 0.62, x + 0.62);
      const slope = clamp(climb * 0.016, -0.24, 0.3);
      const list: Bird[] = state.birds.map((b, i) => {
        const o = b.pose;
        const pitch = slope * 0.7 + 0.07 + o.pitch - dive * 0.06;
        const roll = -o.bank * 0.58 + o.roll - riverTurn(s + 40) * 0.5;
        const at = place(flight, x * (i ? 0.92 : 1) + b.at[0], y + b.at[1], z * (i ? 0.7 : 1) + b.at[2]);
        const frame = turned({ ...flight, at }, -o.bank * 0.2, pitch, roll);
        return { frame, size: b.size, pose: o, level: Math.abs(o.roll) > 0.02 ? 0 : -roll * 0.85, fan: clamp01(0.3 + Math.abs(o.bank) * 0.5 + slope * 1.2) * (1 - o.fold * 0.45), tones: b.tones };
      });

      // ── the eye
      const goal: Eye =
        state.view === 'play'
          ? CHASE
          : state.view === 'intro'
            ? { around: 0.98 + (state.still ? 0 : Math.sin(clock * 0.24) * 0.16), above: 0.1 + Math.sin(clock * 0.19) * 0.05, away: 3.7, tilt: 0, lift: 1 - state.hold * 2 }
            : // a flight ends high over the valley, with the whole flock ahead against the evening
              { around: 0.04 + (state.still ? 0 : Math.sin(clock * 0.16) * 0.12), above: 0.1, away: 8, tilt: 0, lift: 1 - state.hold * 2 };
      // a round opens on the pigeon from a little farther off, and the eye closes in on it
      if (opening >= 0) eye = shotAt(opening);
      else if (!eye || (view === 'intro' && state.view === 'play')) eye = state.view === 'play' ? { ...goal, around: state.still ? 0 : -0.3, away: state.still ? goal.away : 7.6 } : { ...goal };
      else {
        // the eye comes round the shorter way, quickly when a round begins and slowly when it ends
        const rate = state.view === 'result' ? 0.9 : 3.2;
        for (const k of ['around', 'above', 'away', 'tilt', 'lift'] as const) eye[k] = near(eye[k], goal[k], rate, dt);
      }
      view = state.view;
      half = near(half, LENS * (1 + 0.18 * dive + (state.bound ? 0.05 : 0)), 3.4, dt);
      lean = near(lean, -lead.pose.bank * 0.1 - riverTurn(s + 60) * 0.12, 3, dt);
      const jolt = state.still ? 0 : state.shake * state.shake * 0.11 + dive * 0.012;
      const middle = place(flight, opening >= 0 ? x : follow, 0, 0);
      // in a dive it closes up and rises, to look down on the pigeon's back: from straight behind, a folded bird is only a ball
      const raised = eye.above + dive * dive * 0.42;
      const ca = Math.cos(raised);
      const away = eye.away * (1 - 0.42 * dive);
      const at = place({ ...flight, at: middle }, Math.sin(eye.around) * ca * away + Math.sin(clock * 83) * jolt, Math.sin(raised) * away + Math.cos(clock * 71) * jolt, Math.cos(eye.around) * ca * away);
      const cam = turned({ ...flight, at }, eye.around, -raised + dive * dive * 0.09 + eye.tilt + slope * 0.35, lean);
      last = { cam, flight, lift: eye.lift, half, bird: list[0]!.frame.at };
      const lensView = times(lens(half, aspect, eye.lift, 0.2, 2600, new Float32Array(16)), viewOf(cam, new Float32Array(16)), new Float32Array(16));
      const light = lightAt(state.day);
      const back = Math.cos(eye.around) < 0.55;
      const seenTo = ([most, least]: readonly [number, number]): number[] => {
        const far = mix(least, most, rich);
        return inSight(back ? s - far : s, back ? far * 1.6 : far);
      };
      const land = seenTo(SIGHT);

      air(light);
      gl.enable(gl.DEPTH_TEST);
      if (film) finish?.begin();
      else gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      terrain.draw(lensView, light, cam.at, clock, land, rich < PLAIN, pictures);
      props.solid(lensView, light, cam, land);
      sky(cam, [half, aspect, eye.lift], light, pictures.of('ranges'));
      props.trees(lensView, light, cam, seenTo(TREES), seenTo(SHADOWS), rich < PLAIN, pictures);
      const forward: Vec3 = [-flight.back[0], -flight.back[1], -flight.back[2]];
      const over: Puff[] = [];
      for (const d of DRIFTS) {
        const gap = ((d.s - s + LAND * 1.5) % LAND) - LAND / 2;
        if (gap < (back ? -1300 : -60) || gap > 1500) continue;
        over.push({ at: [riverX(d.s) + d.u, d.y, -(s + gap)], r: d.r, look: d.look, turn: 0, alpha: smooth(clamp01((1500 - Math.abs(gap)) / 260)), lit: SHADES.idle[0], shade: SHADES.idle[1], far: 1 });
      }
      puffs(lensView, light, cam, over, pictures.of('clouds'));
      if (film && finish) {
        const ahead = project(place(flight, follow, 0, -600));
        const sun = project([cam.at[0] + light.sun[0] * 2000, cam.at[1] + light.sun[1] * 2000, cam.at[2] + light.sun[2] * 2000]);
        const beside_ = sun ? Math.max(0, Math.abs(sun.x / W - 0.5) - 0.5, Math.abs(sun.y / H - 0.5) - 0.5) : 1;
        finish.end(moving * (opening >= 0 ? 0.32 : 1) * clamp01((pace - 34) / 84), ahead ? [ahead.x / W, 1 - ahead.y / H] : [4, 0.5], sun ? [sun.x / W, 1 - sun.y / H, clamp01(1 - beside_ * 1.6)] : [0, 0, 0], light.sunColour.map((v) => v / light.sunColour[0]));
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      birds.draw(lensView, light, cam.at, list);

      // ── the air
      const soft: Puff[] = [];
      const said: Laid[] = [];
      const hole: Hole = { at: [0, 0, 0], r: 0, veil: 0 };
      for (const c of state.clouds) {
        if (c.fade <= 0.01) continue;
        const from = SHADES[c.golden ? 'golden' : 'idle'];
        const to = c.state === 'idle' ? from : SHADES[c.state];
        const lit = blend(from[0], to[0], c.tint);
        const shade = blend(from[1], to[1], c.tint);
        const o = cloudPlace(c);
        const unit = ((2 * LENS * aspect * (AHEAD + CHASE.away)) / W) * c.grow * swell(c);
        const wide = c.w * unit;
        const holed = c.burst >= 0;
        const open = holed ? 1 - Math.exp(-c.burst * 3.4) : 0;
        const r = wide * 0.6 * (1 + open * 0.3);
        const torn = holed ? 1 - smooth(clamp01((c.burst - 0.16) / 0.5)) : 1;
        const middle = place(flight, o[0], o[1] - wide * 0.054, o[2]);
        soft.push({ at: middle, r, look: CLOUD + (c.seed % 4), turn: 0, alpha: c.fade * torn, lit, shade, open: open * 0.5, holed });
        if (words) said.push({ of: c, name: c.said, at: place(flight, o[0], o[1] - wide * 0.035, o[2]), unit, ink: blend(INK, c.state === 'right' ? INK_RIGHT : INK, c.tint), alpha: c.fade * c.label, open: open * 0.7 });
        if (holed) {
          const met = through(o[2]);
          if (met) {
            hole.at = place(flight, met[0], met[1], met[2]);
            hole.r = wide * (0.13 + 0.46 * open);
            hole.veil = 0.45 * (1 - smooth(clamp01(c.burst / 0.08)));
          }
          if (!pierced.has(c)) {
            pierced.add(c);
            fogging = moving;
          }
        }
        // wisps hang about its rim, and are torn off and carried away when the pigeon goes through
        for (let i = 0; i < 5; i++) {
          const ph = c.seed * 1.7 + i * 1.9;
          const a = (i / 5) * TAU + (c.seed % 7);
          const sway = state.still ? 0 : Math.sin(clock * 0.7 + ph) * 0.02;
          const out = 0.36 + open * (0.16 + 0.2 * Math.abs(Math.sin(ph)));
          soft.push({
            at: place(flight, o[0] + Math.cos(a) * wide * (out + sway), o[1] + Math.sin(a) * wide * (out * 0.36) - wide * 0.04, o[2] - 0.5 * (1 + open * 1.6)),
            r: wide * (0.15 + 0.05 * Math.sin(ph * 3)) * (1 + open * 0.8),
            look: WISP + (i % 4),
            turn: Math.sin(ph) * 0.5 + open * (i % 2 ? 1 : -1) * 0.5,
            alpha: c.fade * torn * (0.4 + 0.3 * open),
            lit,
            shade,
            open: open * open * 0.6,
            holed,
          });
        }
      }
      if (moving) {
        // shreds of cloud rush past the edges of a dive
        streaks += dt * dive * 15;
        for (; streaks >= 1; streaks -= 1) {
          const a = Math.random() * TAU;
          const d = 1.9 + Math.random() * 2.4;
          loose({ at: [follow + Math.cos(a) * d * 0.8, 0.8 + Math.sin(a) * d, -24 - Math.random() * 8], v: [0, 0, 0], r: 0.16 + Math.random() * 0.3, long: 1.8 + Math.random() * 2.4, alpha: 0.13, span: 0.9, wind: 1.15 });
        }
      }
      const flow = pace * 0.42;
      for (const b of bits) {
        b.life -= dt / b.span;
        const drag = 0.25 ** dt;
        for (let k = 0; k < 3; k++) {
          b.at[k]! += b.v[k]! * dt;
          b.v[k]! *= drag;
        }
        b.at[2] += b.wind * flow * dt;
        const solid = b.look >= FEATHER;
        if (solid) b.v[1] -= (b.look === FEATHER ? 1.1 : 2.2) * dt;
        b.turn += b.spin * dt;
        b.r += b.grow * dt;
        // a feather or a scrap turns over as it falls: it keeps its length and is seen narrower
        const narrow = solid ? 0.2 + 0.8 * Math.abs(Math.cos(b.turn * 1.3)) : 1;
        const c = Math.cos(b.turn) * b.r;
        const s = Math.sin(b.turn) * b.r;
        soft.push({ at: place(flight, b.at[0], b.at[1], b.at[2]), r: b.r * narrow, look: b.look, turn: b.turn, alpha: b.alpha * (solid ? clamp01(b.life * 3) : Math.sin(clamp01(1 - b.life) * Math.PI) ** 0.7), lit: b.lit, shade: b.shade, long: solid ? [cam.right[0] * c + cam.up[0] * s, cam.right[1] * c + cam.up[1] * s, cam.right[2] * c + cam.up[2] * s] : b.long ? [forward[0] * b.long, forward[1] * b.long, forward[2] * b.long] : undefined });
      }
      bits = bits.filter((b) => b.life > 0 && b.at[2] < 9);

      // a thin breath of cloud is drawn out behind the pigeon as it comes through one, and is gone within a second
      fogging = Math.max(0, fogging - dt / 0.5);
      for (const p of fog) {
        p.age += dt / 0.85;
        p.at[2] += flow * 0.36 * dt;
      }
      while (fog.length && (fog[fog.length - 1]!.age >= 1 || fog[fog.length - 1]!.at[2] > 6)) fog.pop();
      if (fogging > 0.02) {
        const from = own(place(list[0]!.frame, 0, 0.02 * lead.size, 0.42 * lead.size));
        fog.unshift({ at: [from[0], from[1], from[2]], age: 0, dense: smooth(fogging) });
      }
      for (let k = 1; k < fog.length; k++) {
        const p = fog[k - 1]!;
        const a = place(flight, ...p.at);
        const b = place(flight, ...fog[k]!.at);
        // each piece runs on under the next, so that the line has no joints
        const long: Vec3 = [(b[0] - a[0]) * 1.4, (b[1] - a[1]) * 1.4, (b[2] - a[2]) * 1.4];
        soft.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: 0.07 + p.age * 0.17, look: MIST, turn: 0, alpha: 0.52 * p.dense * smooth(clamp01(p.age * 20)) * (1 - p.age) ** 1.1, lit: SHADES.idle[0], shade: SHADES.idle[0], long });
      }
      puffs(lensView, light, cam, soft, pictures.of('clouds'), hole);
      names(lensView, cam, said, hole, pictures.of('clouds'));
      gl.bindVertexArray(null);
    },
    cloudAt(c) {
      if (!last) return null;
      const p = project(place(last.flight, ...cloudPlace(c)));
      return p && { x: p.x, y: p.y, scale: ((AHEAD + CHASE.away) / p.deep) * (LENS / last.half) * swell(c) };
    },
    birdAt() {
      const p = last && project(last.bird);
      return p ? { x: p.x, y: p.y } : { x: W / 2, y: H * 0.72 };
    },
  };
}
