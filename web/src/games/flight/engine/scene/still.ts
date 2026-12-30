/**
 * The flight laid together from pictures, for a phone that cannot draw the valley in the round: one picture of the valley that
 * the page itself moves, and over it, on a plain canvas, the clouds with their words, the pigeons and the air. The pictures
 * are the engine's own (scripts/flight-art/still.ts), and everything stands where it would stand in the round (places.ts).
 */
import type { Pose, Tones } from '../pigeon';
import { TAU, W, clamp01, hexRgb, mix, mixHex, penOf, sheet, smooth, type Pen } from '../paint';
import CAST_PICTURE from '../pictures/cast.webp';
import VALLEY_PICTURE from '../pictures/valley.webp';
import type { Vec3 } from './math';
import type { Name } from './names';
import { CHASE, DEEP, LENS, cloudStand, hitStand, onTheWay, type Stand } from './places';
import { FEATHER, MIST, SCRAP, WISP } from './puffs';
import type { Scene, SceneCloud } from './scene';

/** The pigeon's pictures: how many there are of one wing beat, the three after them, and the room each has on a page `tall` units high. */
export const FLAPS = 12;
export const [GLIDING, FOLDING, FOLDED] = [FLAPS, FLAPS + 1, FLAPS + 2] as const;
export const CAST = { w: 336, h: 264, columns: 4, rows: 4, tall: 844, sharp: 1.25 } as const;
/** How wide the valley's picture is on such a page: wider than the page, so that it can move behind it. */
export const VALLEY = 480;

const WHITE = '#ffffff';
const TINTS = { idle: WHITE, golden: '#ffdf9e', right: '#c4f0c6', wrong: '#a5a6b2' } as const;
const INK = '#17242b';
const INK_RIGHT = '#0a5a2c';
/** What the feathers of a pigeon's neck shine in. */
const NECK = '#2f7f6c';
/** The cloud's picture and how it is kept here: half as sharp, which is still finer than an old screen. */
const CLOUD_ROOM = { w: 512, h: 320 } as const;
const KEPT = 0.75;

const near = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * Math.min(1, dt * rate);

/** Something loose in the air: a scrap or a feather, a shred of cloud in a dive, or thin mist that is flown past. */
interface Bit {
  at: [number, number, number];
  v: [number, number, number];
  r: number;
  look: number;
  colour: string;
  turn: number;
  spin: number;
  alpha: number;
  life: number;
  span: number;
  long: number;
}

export function makeStill(canvas: HTMLCanvasElement): Scene {
  const pen = penOf(canvas);
  const far = document.createElement('div');
  far.className = 'kv-far';
  far.setAttribute('aria-hidden', 'true');
  const valley = document.createElement('img');
  valley.alt = '';
  valley.src = VALLEY_PICTURE;
  const dusk = document.createElement('i');
  far.append(valley, dusk);
  canvas.before(far);
  let cast: HTMLImageElement | null = null;
  const pigeons = new Image();
  pigeons.onload = () => {
    cast = pigeons;
  };
  pigeons.src = CAST_PICTURE;
  let clouds: TexImageSource | null = null;

  let S = 1;
  let H = 780;
  let aspect = 0.5;
  let clock = 0;
  let pace = 30;
  let half = LENS;
  let follow = 0;
  let away = CHASE.away;
  let level = 0;
  let shift = 0;
  let bits: Bit[] = [];
  let shreds = 0;
  let mists = 0;
  const fog: Array<{ at: [number, number, number]; age: number; dense: number }> = [];
  let fogging = 0;
  const pierced = new WeakSet<SceneCloud>();
  let moved = '';
  let late = '';

  // ── the eye: behind the pigeon and above it, as in the round
  let eye: Vec3 = [0, 2, 4.5];
  let pitch = 0;
  let bird: Vec3 = [0, 0, 0];
  const stand = (): void => {
    const raised = CHASE.above * (1 - level * 0.75);
    eye = [follow, Math.sin(raised) * away, Math.cos(raised) * away];
    pitch = -raised + CHASE.tilt * (1 - level);
  };
  /** Where something is on the page, and how many of the page's units one unit of the flight is there. */
  const seen = (p: Vec3): { x: number; y: number; unit: number; deep: number } | null => {
    const [y, z] = [p[1] - eye[1], eye[2] - p[2]];
    const deep = y * Math.sin(pitch) + z * Math.cos(pitch);
    if (deep < 0.5) return null;
    const unit = H / (2 * half * deep);
    return { x: W / 2 + (p[0] - eye[0]) * unit, y: H / 2 - (y * Math.cos(pitch) - z * Math.sin(pitch)) * unit + shift, unit, deep };
  };
  /** What stands at a place on the page, that deep in the picture. */
  const standing = ({ x, y, deep }: Stand): Vec3 => {
    const unit = H / (2 * half * deep);
    const up = (H / 2 + shift - y) / unit;
    return [eye[0] + (x - W / 2) / unit, eye[1] + up * Math.cos(pitch) + deep * Math.sin(pitch), eye[2] - (deep * Math.cos(pitch) - up * Math.sin(pitch))];
  };

  // ── pictures made ready once and then only laid down
  /** A piece of the clouds' picture in a colour: the picture keeps how the light finds its way through. */
  const soft = new Map<string, HTMLCanvasElement>();
  function softOf(look: number, colour: string): HTMLCanvasElement | null {
    if (!clouds) return null;
    const key = `${look} ${colour}`;
    const known = soft.get(key);
    if (known) return known;
    const [x, y, w, h] = look < WISP ? [(look % 2) * 512, Math.floor(look / 2) * 320, 512, 320] : look < MIST ? [(look - WISP) * 256, 640, 256, 256] : [(look - MIST) * 128, 896, 128, 128];
    const k = look < MIST ? KEPT : 1;
    const made = sheet(w * k, h * k);
    const g = made.pen;
    if (g) {
      g.drawImage(clouds as CanvasImageSource, x + 1, y + 1, w - 2, h - 2, 0, 0, w * k, h * k);
      const dots = g.getImageData(0, 0, w * k, h * k);
      const d = dots.data;
      const [r, gr, b] = hexRgb(colour).map((v) => v / 255) as [number, number, number];
      for (let i = 0; i < d.length; i += 4) {
        const sun = (d[i]! / 255) ** 2;
        const sky = (d[i + 1]! / 255) ** 2;
        const light = Math.sqrt(clamp01(sun * 0.5 + sky * 0.55 + 0.22));
        d[i] = 255 * r * Math.min(1, light + 0.02);
        d[i + 1] = 255 * gr * Math.min(1, light + 0.015);
        d[i + 2] = 255 * b * Math.min(1, light + 0.06);
      }
      g.putImageData(dots, 0, 0);
    }
    soft.set(key, made.canvas);
    return made.canvas;
  }
  /** The ragged hole the pigeon leaves in a cloud, as what is to be taken out of it. */
  let hole: HTMLCanvasElement | null = null;
  function holeOf(): HTMLCanvasElement | null {
    if (hole || !clouds) return hole;
    const made = sheet(160, 160);
    const g = made.pen;
    if (g) {
      g.drawImage(clouds as CanvasImageSource, 60, 50, 390, 215, 0, 0, 160, 160);
      const dots = g.getImageData(0, 0, 160, 160);
      for (let i = 0; i < dots.data.length; i += 4) {
        const grain = clamp01((dots.data[i + 2]! / 255 - 0.5) * 2.4 + 0.5);
        const d = (Math.hypot(((i / 4) % 160) - 80, Math.floor(i / 640) - 80) / 80) * 1.6 + (grain - 0.5) * 0.9;
        dots.data[i + 3] = 255 * (1 - smooth(clamp01((d - 0.62) / 0.68)));
      }
      g.putImageData(dots, 0, 0);
    }
    return (hole = made.canvas);
  }
  /** The pigeon's pictures in a plumage's colours: they keep the light, how dark a mark is, and what belongs to the back; the head counts as both. */
  const flocks = new Map<string, HTMLCanvasElement>();
  function castOf(p: Tones, small: boolean): HTMLCanvasElement | null {
    if (!cast) return null;
    const key = `${p.wing} ${p.prim} ${small}`;
    const known = flocks.get(key);
    if (known) return known;
    const k = CAST.sharp * (small ? 0.4 : 1);
    const made = sheet(CAST.w * CAST.columns * k, CAST.h * CAST.rows * k);
    const g = made.pen;
    if (g) {
      g.drawImage(cast, 0, 0, made.canvas.width, made.canvas.height);
      const dots = g.getImageData(0, 0, made.canvas.width, made.canvas.height);
      const d = dots.data;
      const [wing, back, dark, head] = [p.wing, p.white ? p.back : mixHex(p.back, INK, 0.16), p.white ? p.second : p.prim, p.white ? p.head : mixHex(p.head, NECK, 0.3)].map((x) => hexRgb(x));
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const light = Math.min(1, (d[i]! / 255) ** 1.25 * 1.12);
        const both = Math.min(d[i + 1]!, d[i + 2]!);
        const mark = (d[i + 1]! - both) / 255;
        const own = (d[i + 2]! - both) / 255;
        for (let n = 0; n < 3; n++) d[i + n] = light * mix(mix(mix(wing![n]!, back![n]!, own), dark![n]!, mark), head![n]!, both / 255);
      }
      g.putImageData(dots, 0, 0);
    }
    flocks.set(key, made.canvas);
    return made.canvas;
  }
  /** A word as it was written once, in one of its two inks. */
  const written = new WeakMap<Name, Map<string, HTMLCanvasElement>>();
  const WORD = { w: 170, h: 84, dots: 2.4 } as const;
  function wordOf(name: Name, ink: string): HTMLCanvasElement {
    const all = written.get(name) ?? new Map<string, HTMLCanvasElement>();
    written.set(name, all);
    const known = all.get(ink);
    if (known) return known;
    const { canvas: page, pen: g } = sheet(WORD.w * WORD.dots, WORD.h * WORD.dots);
    if (g) {
      g.setTransform(WORD.dots, 0, 0, WORD.dots, page.width / 2, page.height / 2);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = name.rtl ? 'rtl' : 'ltr';
      g.font = `750 ${name.size.toFixed(2)}px ${name.family}`;
      name.lines.forEach((line, i) => g.fillText(line, 0, (i - (name.lines.length - 1) / 2) * name.size * 1.15));
    }
    all.set(ink, page);
    return page;
  }

  // ── laying them down
  function laySoft(g: Pen, look: number, colour: string, x: number, y: number, r: number, alpha: number, turn = 0, tall = look < WISP ? CLOUD_ROOM.h / CLOUD_ROOM.w : 1): void {
    const picture = alpha > 0.01 ? softOf(look, colour) : null;
    if (!picture) return;
    g.globalAlpha = Math.min(1, alpha);
    if (turn) {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.drawImage(picture, -r, -r * tall, r * 2, r * 2 * tall);
      g.restore();
    } else g.drawImage(picture, x - r, y - r * tall, r * 2, r * 2 * tall);
  }
  /** Something drawn out between two places on the page, as air is at speed. */
  function layLong(g: Pen, a: { x: number; y: number }, b: { x: number; y: number }, wide: number, alpha: number): void {
    const picture = alpha > 0.01 ? softOf(MIST, WHITE) : null;
    if (!picture) return;
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    g.save();
    g.globalAlpha = Math.min(1, alpha);
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    g.drawImage(picture, -long * 1.2, -wide, long * 2.4, wide * 2);
    g.restore();
  }
  const torn = sheet(CLOUD_ROOM.w * KEPT, CLOUD_ROOM.w * KEPT);
  function layCloud(g: Pen, c: SceneCloud, still: boolean): void {
    const at = cloudStand(c, H);
    if (at.deep < 0.4 || c.fade <= 0.01) return;
    const k = c.grow * (DEEP / at.deep);
    const wide = c.w * k;
    const open = c.burst >= 0 ? 1 - Math.exp(-c.burst * 3.4) : 0;
    const there = c.fade * (c.burst >= 0 ? 1 - smooth(clamp01((c.burst - 0.3) / 0.5)) : 1);
    const r = wide * 0.6 * (1 + open * 0.3);
    if (there <= 0.01 || at.x + r < -40 || at.x - r > W + 40) return;
    const look = c.seed % 4;
    const plain = TINTS[c.golden ? 'golden' : 'idle'];
    const paint = (to: Pen, x: number, y: number, size: number): void => {
      const by = size / (wide * 0.6 * (1 + open * 0.3));
      laySoft(to, look, plain, x, y + wide * 0.054 * by, size, 1);
      if (c.state !== 'idle') laySoft(to, look, TINTS[c.state], x, y + wide * 0.054 * by, size, c.tint);
      const [w, h] = [WORD.w * k * by, WORD.h * k * by];
      for (const [ink, alpha] of c.state === 'right' ? ([[INK, 1 - c.tint], [INK_RIGHT, c.tint]] as const) : ([[INK, 1]] as const)) {
        to.globalAlpha = clamp01(alpha * c.label * (1 - open));
        if (to.globalAlpha > 0.01) to.drawImage(wordOf(c.said, ink), x - w / 2, y + wide * 0.035 * by - h / 2, w, h);
      }
    };
    if (c.burst < 0) {
      // the cloud as a whole comes and goes: its colours lie over each other, so they fade together
      const canvasOf = there < 0.99 ? torn.pen : null;
      if (!canvasOf) paint(g, at.x, at.y, r);
    }
    if ((c.burst >= 0 || there < 0.99) && torn.pen) {
      const t = torn.pen;
      const side = torn.canvas.width;
      t.globalCompositeOperation = 'source-over';
      t.clearRect(0, 0, side, side);
      paint(t, side / 2, side / 2, side / 2);
      const cut = c.burst >= 0 ? holeOf() : null;
      if (cut) {
        const by = side / 2 / r;
        const size = c.w * k * (0.2 + 0.5 * open) * 1.6 * by;
        t.globalCompositeOperation = 'destination-out';
        t.globalAlpha = 1 - 0.45 * (1 - smooth(clamp01(c.burst / 0.08)));
        t.drawImage(cut, side / 2 - size, side / 2 - size, size * 2, size * 2);
        // its level foot frays as it parts
        t.globalAlpha = 1;
        const bite = side * 0.34 * Math.min(1, open * 1.6);
        for (const foot of [0.1, 0.38, 0.64, 0.92]) t.drawImage(cut, side * foot - bite, side * 0.83 - bite * 0.7, bite * 2, bite * 1.4);
      }
      g.globalAlpha = there;
      g.drawImage(torn.canvas, at.x - r, at.y - r, r * 2, r * 2);
    }
    if (c.burst < 0) return;
    // what hung about its rim is torn off and carried away
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + (c.seed % 7);
      const turn = still ? 0 : open * (i % 2 ? 1 : -1) * 0.5;
      const out = 0.3 + open * (0.2 + 0.2 * Math.abs(Math.sin(a * 3)));
      laySoft(g, WISP + (i % 4), plain, at.x + Math.cos(a) * wide * out, at.y - Math.sin(a) * wide * out * 0.4, wide * 0.17 * (1 + open * 0.8), there * 0.6 * (1 - open * 0.6), turn);
    }
  }
  /** Which picture shows a pigeon as it holds itself now. */
  function roomOf(o: Pose): number {
    if (o.fold > 0.62) return FOLDED;
    if (o.fold > 0.22 || o.tuck > 0.5) return FOLDING;
    return o.glide > 0.5 ? GLIDING : Math.round((((o.phase % TAU) + TAU) % TAU) / (TAU / FLAPS)) % FLAPS;
  }
  function layBird(g: Pen, at: Vec3, o: Pose, tones: Tones, size: number, small: boolean): void {
    const p = seen(at);
    const picture = castOf(tones, small);
    if (!p || !picture) return;
    const k = (p.unit * size * 2 * LENS * CHASE.away) / CAST.tall;
    const room = roomOf(o);
    const [w, h] = [picture.width / CAST.columns, picture.height / CAST.rows];
    g.save();
    g.globalAlpha = 1;
    g.translate(p.x, p.y);
    g.rotate(o.bank * 0.58 - o.roll);
    // a loop is seen from behind as the bird growing shorter and longer again
    g.scale(k, k * mix(1, Math.cos(o.pitch), 0.8));
    g.drawImage(picture, (room % CAST.columns) * w, Math.floor(room / CAST.columns) * h, w, h, -CAST.w / 2, -CAST.h / 2, CAST.w, CAST.h);
    g.restore();
  }

  const loose = (b: Partial<Bit> & Pick<Bit, 'at' | 'v'>): void => {
    if (bits.length > 70) bits.shift();
    bits.push({ r: 0.1, look: MIST, colour: WHITE, turn: 0, spin: 0, alpha: 0.5, life: 1, span: 0.8, long: 0, ...b });
  };

  return {
    resize(width, _tall, pageH) {
      S = width / W;
      H = pageH;
      aspect = W / H;
    },
    picture(name, picture) {
      if (name === 'clouds') clouds = picture;
    },
    feathers(colour, count) {
      for (let i = 0; i < count; i++) {
        const v: [number, number, number] = [(Math.random() - 0.5) * 2.4, 0.4 + Math.random(), 1 + Math.random() * 1.4];
        loose({ at: [bird[0] + (Math.random() - 0.5) * 1.2, bird[1] + Math.random() * 0.3, bird[2] + 0.2], v, r: 0.08 + Math.random() * 0.05, look: FEATHER, colour, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 5, alpha: 1, span: 1.7 });
      }
    },
    scraps(colours, count) {
      for (let i = 0; i < Math.min(count, 28); i++) {
        const a = Math.random() * TAU;
        const v = 1.6 + Math.random() * 3.4;
        loose({ at: [bird[0], bird[1], bird[2]], v: [Math.cos(a) * v, Math.sin(a) * v * 0.9 + 1, -1], r: 0.05 + Math.random() * 0.06, look: i % 3 ? SCRAP : FEATHER, colour: colours[i % colours.length] ?? WHITE, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 14, alpha: 1, span: 1.9 });
      }
    },
    draw(dt, state) {
      clock += dt;
      const lead = state.birds[0];
      if (!lead) return;
      const moving = state.still ? 0 : 1;
      const play = state.view === 'play';
      const dive = play ? state.dash : 0;
      pace = near(pace, play ? (state.bound ? mix(58, 118, dive) : 34) : 26, 2, dt);
      const first = !clock || clock === dt;
      // a round opens with the pigeon coming in from below, past the eye
      const rush = play && state.opening >= 0 ? 1 - smooth(clamp01(state.opening / 1.6)) : 0;
      const x = ((state.lane - W / 2) / W) * 2 * LENS * aspect * CHASE.away * 0.42;
      const home: Vec3 = [x, -rush * 0.5 + (state.still ? 0 : Math.sin(clock * 1.7) * 0.05 * (1 - dive)), rush * 2.6];
      follow = near(follow, play ? x * 0.3 : x, 2.6, dt);
      half = near(half, LENS * (1 + 0.18 * dive + (state.bound ? 0.05 : 0)), 3.4, dt);
      const back = play ? CHASE.away : state.view === 'intro' ? 5.6 : 8;
      away = first ? back : near(away, back, state.view === 'result' ? 0.9 : 3.2, dt);
      // a flight ends level with the flock, which is all ahead
      level = near(level, state.view === 'result' ? 1 : 0, state.view === 'result' ? 0.9 : 3.2, dt);
      stand();
      const from = state.goal && state.out !== 0 ? seen(home) : null;
      bird = state.goal && from ? standing(onTheWay(from, hitStand(state.goal, H, state.out), state.out, state.turn)) : home;
      // while a panel is open the pigeon stands in what is left of the page
      const plain = seen([bird[0], 0, 0]);
      const wish = play || !plain ? 0 : state.hold * H - (plain.y - shift);
      shift = first ? wish : near(shift, wish, state.view === 'result' ? 0.9 : 3.2, dt);

      const drift = state.still ? 0 : Math.sin(clock * 0.11) * 0.03;
      const jolt = state.still ? 0 : state.shake * state.shake * 5;
      const place = `translate(${(-follow * 1.3 + Math.sin(clock * 83) * jolt * 0.2).toFixed(2)}%, ${(((shift * 0.13) / H) * 100 - dive * 2).toFixed(2)}%) scale(${(1.1 + drift + 0.16 * dive).toFixed(4)}) rotate(${(-lead.pose.bank * 1.6).toFixed(2)}deg)`;
      if (place !== moved) valley.style.transform = moved = place;
      const hour = clamp01((state.day - 0.2) / 0.8).toFixed(2);
      if (hour !== late) dusk.style.opacity = late = hour;

      if (!pen) return;
      pen.setTransform(S, 0, 0, S, 0, 0);
      pen.clearRect(0, 0, W, H);
      const flow = pace * 0.42;

      // thin mist low over the river is flown past, and shreds of cloud rush by in a dive
      if (moving) {
        mists += dt * (0.5 + dive);
        if (mists >= 1) {
          mists -= 1;
          loose({ at: [(Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 7), -4 - Math.random() * 3, -46], v: [0, 0, 0], r: 2 + Math.random() * 2, look: WISP + Math.floor(Math.random() * 4), alpha: 0.2, span: 3.6 });
        }
        shreds += dt * dive * 12;
        for (; shreds >= 1; shreds -= 1) {
          const a = Math.random() * TAU;
          const d = 1.9 + Math.random() * 2.4;
          loose({ at: [follow + Math.cos(a) * d * 0.8, 0.8 + Math.sin(a) * d, -24 - Math.random() * 8], v: [0, 0, 0], r: 0.16 + Math.random() * 0.3, long: 2 + Math.random() * 2, alpha: 0.13, span: 0.9 });
        }
      }

      // from the farthest to the nearest
      const things: Array<readonly [z: number, lay: () => void]> = [];
      for (const c of state.clouds) {
        things.push([eye[2] - cloudStand(c, H).deep, () => layCloud(pen, c, state.still)]);
        if (c.burst >= 0 && !pierced.has(c)) {
          pierced.add(c);
          fogging = moving;
        }
      }
      state.birds.forEach((b, i) => {
        const at: Vec3 = i ? [home[0] * 0.92 + b.at[0], home[1] + b.at[1], home[2] * 0.7 + b.at[2]] : [bird[0] + b.at[0], bird[1] + b.at[1], bird[2] + b.at[2]];
        things.push([at[2], () => layBird(pen, at, b.pose, b.tones, b.size, i > 0)]);
      });
      for (const b of bits) {
        b.life -= dt / b.span;
        const drag = 0.25 ** dt;
        for (let k = 0; k < 3; k++) {
          b.at[k]! += b.v[k]! * dt;
          b.v[k]! *= drag;
        }
        const solid = b.look >= FEATHER;
        b.at[2] += (solid ? 0.05 : 1) * flow * dt * moving;
        if (solid) b.v[1] -= (b.look === FEATHER ? 1.1 : 2.2) * dt;
        b.turn += b.spin * dt;
        const alpha = b.alpha * (solid ? clamp01(b.life * 3) : Math.sin(clamp01(1 - b.life) * Math.PI) ** 0.7);
        things.push([
          b.at[2],
          () => {
            const p = seen(b.at);
            if (!p) return;
            if (b.long) {
              const q = seen([b.at[0], b.at[1], b.at[2] + b.long]);
              if (q) layLong(pen, p, q, b.r * p.unit, alpha);
            } else laySoft(pen, b.look, b.colour, p.x, p.y, b.r * p.unit, alpha, b.turn, solid ? 0.2 + 0.8 * Math.abs(Math.cos(b.turn * 1.3)) : 0.5);
          },
        ]);
      }
      bits = bits.filter((b) => b.life > 0 && b.at[2] < 3);
      things.sort((a, b) => a[0] - b[0]);
      for (const [, lay] of things) lay();

      // the thin breath of cloud drawn out behind the pigeon as it comes through one
      fogging = Math.max(0, fogging - dt / 0.5);
      for (const p of fog) {
        p.age += dt / 0.85;
        p.at[2] += flow * 0.36 * dt;
      }
      while (fog.length && (fog[fog.length - 1]!.age >= 1 || fog[fog.length - 1]!.at[2] > 3)) fog.pop();
      if (fogging > 0.02) fog.unshift({ at: [bird[0], bird[1] - 0.06, bird[2] + 0.42], age: 0, dense: smooth(fogging) });
      for (let k = 1; k < fog.length; k++) {
        const p = fog[k - 1]!;
        const a = seen(p.at);
        const b = seen(fog[k]!.at);
        if (a && b) layLong(pen, a, b, (0.07 + p.age * 0.17) * a.unit, 0.34 * p.dense * smooth(clamp01(p.age * 20)) * (1 - p.age) ** 1.1);
      }
      pen.globalAlpha = 1;
    },
    cloudAt(c) {
      const at = cloudStand(c, H);
      return at.deep < 0.4 ? null : { x: at.x, y: at.y, scale: DEEP / at.deep };
    },
    birdAt() {
      const p = seen(bird);
      return p ? { x: p.x, y: p.y } : { x: W / 2, y: H * 0.72 };
    },
  };
}
