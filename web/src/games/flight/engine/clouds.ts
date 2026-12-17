/**
 * Clouds: lumpy cumulus seen from above, lit from the upper left, built of puffs a pigeon can push apart and tunnel
 * through. A golden cloud is one lit by a low sun: a warm cream body with a soft warm rim and a brighter sunward edge.
 */
import { TAU, hexRgb, mixHex, rng, sheet, type Pen } from './paint';

/** Each palette is the cool underside, the body and the light on the tops. */
export const PALETTES = {
  idle: ['#a9b9d0', '#e8eef5', '#ffffff'],
  golden: ['#cfb5a6', '#fdf3e6', '#fffdf8'],
  right: ['#86cba0', '#d0f1d9', '#f6fff8'],
  wrong: ['#8e92aa', '#c4c7d4', '#eceef4'],
  low: ['#9fb3c3', '#d6e1ea', '#f2f6f9'],
  dusk: ['#a4a8b8', '#f2dfd8', '#fff6ea'],
} as const satisfies Record<string, readonly [string, string, string]>;
export type PaletteName = keyof typeof PALETTES;
export type Palette = readonly [string, string, string];

/** The low sun's warmth on a golden cloud's rim. */
const SUN_RIM = '#ffd9b8';

const sprites = new Map<string, HTMLCanvasElement>();

/** Soft-edged discs in one colour: firm ones build the cloud's body and underside, soft ones lay light on its tops. */
export function puffSprite(hex: string, soft = false): HTMLCanvasElement {
  const key = hex + (soft ? 's' : '');
  const had = sprites.get(key);
  if (had) return had;
  const { canvas, pen: g } = sheet(96, 96);
  if (g) {
    const [r, gg, b] = hexRgb(hex);
    const gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    const col = (a: number): string => `rgba(${r},${gg},${b},${a})`;
    if (soft) {
      gr.addColorStop(0, col(1));
      gr.addColorStop(0.35, col(0.75));
      gr.addColorStop(0.7, col(0.25));
      gr.addColorStop(1, col(0));
    } else {
      gr.addColorStop(0, col(1));
      gr.addColorStop(0.5, col(1));
      gr.addColorStop(0.78, col(0.7));
      gr.addColorStop(0.92, col(0.22));
      gr.addColorStop(1, col(0));
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, 96, 96);
  }
  sprites.set(key, canvas);
  return canvas;
}

/** A soft dark disc for a cloud's shadow on the land. */
let softShadow: HTMLCanvasElement | null = null;
function shadowSprite(): HTMLCanvasElement {
  if (softShadow) return softShadow;
  const { canvas, pen: g } = sheet(96, 96);
  if (g) {
    const gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(20,34,52,1)');
    gr.addColorStop(0.45, 'rgba(20,34,52,0.8)');
    gr.addColorStop(1, 'rgba(20,34,52,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 96, 96);
  }
  softShadow = canvas;
  return canvas;
}

const mixPalette = (a: Palette, b: Palette, t: number): Palette => [mixHex(a[0], b[0], t), mixHex(a[1], b[1], t), mixHex(a[2], b[2], t)];
const mixed = new Map<string, Palette>();

/** A palette between two, in eight steps, so the sprite cache stays small. */
export function paletteAt(from: PaletteName, to: PaletteName, t: number): Palette {
  const q = Math.round(Math.max(0, Math.min(1, t)) * 8) / 8;
  if (q === 0) return PALETTES[from];
  if (q === 1) return PALETTES[to];
  const key = `${from}>${to}@${q}`;
  let p = mixed.get(key);
  if (!p) mixed.set(key, (p = mixPalette(PALETTES[from], PALETTES[to], q)));
  return p;
}

export interface Puff {
  hx: number;
  hy: number;
  r: number;
  lit: boolean;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  ph: number;
  a: number;
  s: number;
}

/** The cloud's far side drawn out after a pigeon that shoots out of it (see `sleevePuffs`). */
export interface SleeveShape {
  x: number;
  y0: number;
  w: number;
  len: number;
  relax: number;
  seed: number;
  drift: number;
}

export interface Cloud {
  w: number;
  hgt: number;
  puffs: Puff[];
  sleeves: SleeveShape[];
  buf: HTMLCanvasElement | null;
  bufPen: Pen | null;
  /** the tunnels cut through it, and the shade along their walls, in the cloud's own space */
  cut: Pen | null;
  rim: Pen | null;
}

/** A few big lobes in the middle and a ring of smaller ones round the edge make a cumulus seen from above. */
export function makeCloud(seed: number, w: number, hgt = w * 0.6): Cloud {
  const r = rng(seed);
  const puffs: Puff[] = [];
  const add = (x: number, y: number, rad: number, lit: boolean): void => {
    puffs.push({ hx: x, hy: y, r: rad, lit, dx: 0, dy: 0, vx: 0, vy: 0, ph: r() * 6.28, a: 1, s: 1 });
  };
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.28;
    const f = Math.sqrt(r()) * 0.3;
    add(Math.cos(a) * w * 0.5 * f, Math.sin(a) * hgt * 0.5 * f, w * (0.22 + r() * 0.07), true);
  }
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + (r() - 0.5) * 0.35;
    add(Math.cos(a) * w * (0.33 + r() * 0.05), Math.sin(a) * hgt * (0.3 + r() * 0.05), w * (0.14 + r() * 0.07), Math.cos(a) * 0.6 + Math.sin(a) < 0);
  }
  puffs.sort((a, b) => a.hy - b.hy);
  return { w, hgt, puffs, sleeves: [], buf: null, bufPen: null, cut: null, rim: null };
}

/** Three passes: the cool underside showing below and right of each lobe, the body, then soft light on the tops. */
const PASSES: ReadonlyArray<readonly [number, number, number, boolean]> = [
  [0.13, 0.2, 1, false],
  [-0.03, -0.04, 0.97, false],
  [-0.2, -0.24, 0.72, true],
];

/**
 * Paints a cloud at (cx, cy). `sun` from 0 to 1 lights it as a low sun would: a warm haze about it, a warm rim on its
 * sunward side, laid between the underside and the body, and a brighter edge over its lit tops.
 */
export function paintCloud(g: Pen, cloud: Cloud, cx: number, cy: number, pal: Palette, grow: number, time: number, breathe = 1, sun = 0): void {
  const all = cloud.sleeves.length ? cloud.puffs.concat(sleevePuffs(cloud)) : cloud.puffs;
  const lay = (sp: HTMLCanvasElement, ox: number, oy: number, sc: number, alpha: number, litOnly: boolean): void => {
    for (const p of all) {
      if (p.a <= 0.02 || (litOnly && !p.lit)) continue;
      const rad = p.r * grow * p.s * sc;
      const wob = Math.sin(time * 0.7 + p.ph) * 1.2 * breathe;
      const x = cx + (p.hx * grow + p.dx) + p.r * grow * ox + wob;
      const y = cy + (p.hy * grow + p.dy) + p.r * grow * oy + Math.cos(time * 0.6 + p.ph) * breathe;
      g.globalAlpha = p.a * alpha;
      g.drawImage(sp, x - rad, y - rad, rad * 2, rad * 2);
    }
  };
  if (sun > 0.01) lay(puffSprite(SUN_RIM, true), -0.06, -0.08, 1.4, 0.2 * sun, false);
  for (let k = 0; k < 3; k++) {
    const [ox, oy, sc, soft] = PASSES[k]!;
    lay(puffSprite(pal[k]!, soft), ox, oy, sc, soft ? 0.9 : 1, soft);
    if (k === 0 && sun > 0.01) lay(puffSprite(SUN_RIM), -0.11, -0.14, 1, 0.85 * sun, false);
  }
  if (sun > 0.01) lay(puffSprite('#ffffff', true), -0.27, -0.31, 0.5, 0.8 * sun, true);
  g.globalAlpha = 1;
}

/**
 * Like smoke behind a bullet, the cloud's far side is drawn out after a pigeon that shoots out of it: a cone flaring
 * from the cloud's edge and closing to a wisp where the pigeon went, hollow down its middle, that springs back a little
 * and frays as it settles.
 */
function sleevePuffs(cloud: Cloud): Puff[] {
  const out: Puff[] = [];
  for (const s of cloud.sleeves) {
    const len = s.len * (1 - 0.28 * s.relax);
    const n = Math.max(3, Math.ceil(len / 4));
    const spread = 1 + s.relax * 0.5;
    const fade = 1 - s.relax * 0.6;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const flare = (1 - u) ** 2.4;
      const r = (s.w * (0.2 + 0.36 * flare) + 1.5) * (1 - 0.4 * u) * spread;
      const half = s.w * (0.1 + 0.3 * (1 - u) + 0.5 * flare);
      for (const side of [-1, 1]) {
        const wob = Math.sin(i * 1.3 + s.seed + side * 2) * s.w * 0.1 * u * spread;
        out.push({
          hx: s.x + side * half + wob + s.drift * s.relax * u * u * s.w * 0.7,
          hy: s.y0 - len * u,
          r,
          lit: side > 0,
          dx: 0,
          dy: 0,
          vx: 0,
          vy: 0,
          ph: i + side,
          a: (0.9 - 0.62 * u) * fade,
          s: 1,
        });
      }
    }
  }
  return out;
}

/** Room round a cloud's own buffer for its puffs to drift and its sleeves to reach. */
const MARGIN = 110;

/** Each answer cloud is painted whole into its own buffer, then laid down at one alpha, so overlapping puffs never blotch. */
export function drawCloud(g: Pen, cloud: Cloud, cx: number, cy: number, pal: Palette, grow: number, alpha: number, time: number, S: number, sun = 0): void {
  const m = MARGIN;
  const bw = Math.ceil((cloud.w + m * 2) * S);
  const bh = Math.ceil((cloud.hgt + m * 2) * S);
  if (!cloud.buf || cloud.buf.width !== bw) {
    const made = sheet(bw, bh);
    cloud.buf = made.canvas;
    cloud.bufPen = made.pen;
  }
  const b = cloud.bufPen;
  if (!b) return;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, bw, bh);
  b.setTransform(S, 0, 0, S, 0, 0);
  paintCloud(b, cloud, cloud.w / 2 + m, cloud.hgt / 2 + m, pal, grow, time, 1, sun);
  if (cloud.cut && cloud.rim) {
    // the tunnels: their walls darken on the side away from the sun, then the smoke inside is cut away to the land
    const x = cloud.w / 2 + m;
    const y = cloud.hgt / 2 + m;
    const dw = (cloud.w + m * 2) * grow;
    const dh = (cloud.hgt + m * 2) * grow;
    b.globalCompositeOperation = 'source-atop';
    b.drawImage(cloud.rim.canvas, x - dw / 2, y - dh / 2, dw, dh);
    b.globalCompositeOperation = 'destination-out';
    b.drawImage(cloud.cut.canvas, x - dw / 2, y - dh / 2, dw, dh);
    b.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = alpha;
  g.drawImage(cloud.buf, cx - cloud.w / 2 - m, cy - cloud.hgt / 2 - m, bw / S, bh / S);
  g.globalAlpha = 1;
}

/** A tunnel's brush: a firm oval feathered at its edge; steps of it laid close together make a clean channel. */
let cutBrush: HTMLCanvasElement | null = null;
function cutSprite(): HTMLCanvasElement {
  if (cutBrush) return cutBrush;
  const { canvas, pen: g } = sheet(64, 48);
  if (g) {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(0.35, 'rgba(0,0,0,0.65)');
    gr.addColorStop(0.75, 'rgba(0,0,0,0.18)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.translate(32, 24);
    g.scale(32, 24);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
  }
  cutBrush = canvas;
  return canvas;
}

let rimBrush: HTMLCanvasElement | null = null;
function rimSprite(): HTMLCanvasElement {
  if (rimBrush) return rimBrush;
  const { canvas, pen: g } = sheet(64, 64);
  if (g) {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(70,88,118,1)');
    gr.addColorStop(0.6, 'rgba(70,88,118,0.7)');
    gr.addColorStop(1, 'rgba(70,88,118,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }
  rimBrush = canvas;
  return canvas;
}

/** One step of a tunnel, in the cloud's own unscaled space, so it keeps its place as the cloud swells and drifts. */
export function carve(cloud: Cloud, x: number, y: number, width: number, S: number, strength = 1): void {
  if (!cloud.cut || !cloud.rim) {
    const layer = (): Pen | null => {
      const { pen } = sheet((cloud.w + MARGIN * 2) * S, (cloud.hgt + MARGIN * 2) * S);
      pen?.setTransform(S, 0, 0, S, 0, 0);
      return pen;
    };
    cloud.cut = layer();
    cloud.rim = layer();
    if (!cloud.cut || !cloud.rim) return;
  }
  const cx = cloud.w / 2 + MARGIN + x;
  const cy = cloud.hgt / 2 + MARGIN + y;
  cloud.rim.globalAlpha = 0.1 * strength;
  cloud.rim.drawImage(rimSprite(), cx - width * 0.8 - 3, cy - 14, width * 1.5, 28);
  cloud.cut.globalAlpha = strength;
  cloud.cut.drawImage(cutSprite(), cx - width / 2, cy - 12, width, 24);
}

/** Smoke shoved aside heaps up along a tunnel's walls: a small new puff, kept in the cloud's paint order. */
export function heap(cloud: Cloud, x: number, y: number, r: number, lit: boolean): void {
  const p: Puff = { hx: x, hy: y, r, lit, dx: 0, dy: 0, vx: 0, vy: 0, ph: Math.random() * 6.28, a: 0.95, s: 1 };
  const i = cloud.puffs.findIndex((o) => o.hy > y);
  cloud.puffs.splice(i < 0 ? cloud.puffs.length : i, 0, p);
}

/** Where a cloud is tunnelled, the sun reaches the land through it. */
export function pierceShadow(g: Pen, cloud: Cloud, cx: number, cy: number, scale: number): void {
  if (!cloud.cut) return;
  const dw = (cloud.w + MARGIN * 2) * scale;
  const dh = (cloud.hgt + MARGIN * 2) * scale;
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(cloud.cut.canvas, cx - dw / 2, cy - dh / 2, dw, dh);
  g.globalCompositeOperation = 'source-over';
}

/** A cloud's shadow on the land far below: its core puffs stamped soft and dark onto the shared shadow layer. */
export function stampShadow(g: Pen, cloud: Cloud, cx: number, cy: number, grow: number, k = 1): void {
  const sp = shadowSprite();
  for (const p of cloud.puffs) {
    if (p.a < 0.3) continue;
    const rad = p.r * grow * p.s * 1.35 * k;
    g.globalAlpha = p.a;
    g.drawImage(sp, cx + (p.hx * grow + p.dx) * k - rad, cy + (p.hy * grow + p.dy) * k - rad, rad * 2, rad * 2);
  }
  g.globalAlpha = 1;
}
