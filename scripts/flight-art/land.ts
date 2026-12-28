/**
 * The land far below: a Kurdish river valley of wheat, orchards and green fields, flat-roofed villages on the slopes,
 * sheep and a black tent on the hills, and the long folded ridges of the mountains on either side. It is painted once
 * into a strip that repeats without a seam, so the flight can scroll it for as long as it lasts.
 */
import { TAU, TILE, W, rng, sheet, shadeHex } from '../../web/src/games/flight/engine/paint';

function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise that wraps down the strip, so its two ends meet. */
function vnoise(x: number, y: number, ny: number, seed: number): number {
  const cell = TILE / ny;
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const y0 = ((iy % ny) + ny) % ny;
  const y1 = (y0 + 1) % ny;
  const a = hash(ix, y0, seed);
  const b = hash(ix + 1, y0, seed);
  const c = hash(ix, y1, seed);
  const d = hash(ix + 1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves: number, base = 8): number {
  let s = 0;
  let amp = 0.5;
  let n = base;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    s += amp * vnoise(x, y, n, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    n *= 2;
  }
  return s / norm;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const riverX = (y: number): number =>
  W / 2 + 58 * Math.sin((TAU * y) / TILE + 0.4) + 30 * Math.sin((3 * TAU * y) / TILE + 1.1) + 11 * Math.sin((7 * TAU * y) / TILE + 2.3);
const riverW = (y: number): number => 6.4 + 1.8 * Math.sin((5 * TAU * y) / TILE + 0.6) + 0.8 * Math.sin((13 * TAU * y) / TILE);
const valley = (y: number): number => 112 + 24 * Math.sin((2 * TAU * y) / TILE + 0.9) + 9 * Math.sin((5 * TAU * y) / TILE);

function heightAt(x: number, y: number): { h: number; d: number; n: number } {
  const n = fbm(x, y, 11, 3, 10);
  const d = Math.abs(x - riverX(y)) - valley(y) + (n - 0.5) * 60;
  const rise = smoothstep(-14, 150, d);
  const fold = Math.pow(0.5 + 0.5 * Math.sin(0.05 * x + (TAU * 11 * y) / TILE + (n - 0.5) * 3.2 + Math.sign(x - riverX(y)) * 0.8), 1.6);
  return { h: rise * (0.45 + 0.55 * fold) * (0.75 + 0.5 * fbm(x, y, 23, 2, 6)), d, n };
}

const FIELD_COLOURS: ReadonlyArray<readonly [string, number]> = [
  ['#c9b25e', 5],
  ['#d6c487', 2],
  ['#9fb85a', 4],
  ['#7e9d48', 3],
  ['#9d7f58', 2],
  ['#b9a272', 2],
  ['#8aac52', 3],
];
function pickWeighted(list: ReadonlyArray<readonly [string, number]>, r: number): string {
  const t = list.reduce((s, [, w]) => s + w, 0) * r;
  let a = 0;
  for (const [c, w] of list) {
    a += w;
    if (t < a) return c;
  }
  return list[0]![0];
}
const fieldX = (side: number, y: number, t: number): number => {
  const bank = riverW(y) + 8;
  return riverX(y) + side * (bank + (valley(y) - bank) * t);
};
const roadX = (y: number): number => riverX(y) - valley(y) * 0.98 - 6 + 5 * Math.sin((9 * TAU * y) / TILE);

interface Field {
  side: number;
  y0: number;
  y1: number;
  a: number;
  b: number;
  col: string;
  across: boolean;
  orchard: boolean;
  seed: number;
}

type Rgb = readonly [number, number, number];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * The land at `S` device pixels a point, built in three steps: a flat colour map, then that map repainted in brush
 * strokes that follow the ground (across the fields, along the contours of the hills), then the crisp small things laid
 * on top. Null where the page cannot draw.
 */
export function buildLand(S: number): HTMLCanvasElement | null {
  const T = TILE;
  const r = rng(1979);
  // 1. the colour map, one pixel a point: hills shaded from the upper left in a few flat steps, cool in shade, warm in light
  const { canvas: src, pen: sg } = sheet(W, T);
  if (!sg) return null;
  const img = sg.createImageData(W, T);
  const px = img.data;
  const Hm = new Float32Array(W * T);
  const Dm = new Float32Array(W * T);
  const Nm = new Float32Array(W * T);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < W; x++) {
      const o = heightAt(x, y);
      const i = y * W + x;
      Hm[i] = o.h;
      Dm[i] = o.d;
      Nm[i] = o.n;
    }
  }
  const FLOOR: Rgb = [128, 152, 84];
  const FOOT: Rgb = [142, 152, 88];
  const DRY: Rgb = [192, 174, 120];
  const ROCK: Rgb = [184, 170, 150];
  const SNOW: Rgb = [240, 240, 238];
  const COOL: Rgb = [70, 78, 112];
  const WARM: Rgb = [255, 242, 208];
  const L = [-0.62, -0.68, 0.9] as const;
  const ln = Math.hypot(L[0], L[1], L[2]);
  const flow = new Float32Array(W * T);
  for (let y = 0; y < T; y++) {
    const yu = (y - 1 + T) % T;
    const yd = (y + 1) % T;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const h = Hm[i]!;
      const d = Dm[i]!;
      const n = Nm[i]!;
      const dx = (Hm[y * W + Math.min(W - 1, x + 1)]! - Hm[y * W + Math.max(0, x - 1)]!) * 150;
      const dy = (Hm[yd * W + x]! - Hm[yu * W + x]!) * 150;
      flow[i] = Math.atan2(dy, dx) + Math.PI / 2;
      const nl = Math.hypot(dx, dy, 1);
      const lit = (-dx * L[0] - dy * L[1] + L[2]) / (nl * ln);
      const steps = Math.floor((lit - 0.35) * 5 + (n - 0.5) * 0.8);
      const k = Math.max(-3, Math.min(2, steps - 2)) * 0.1;
      let c: Rgb;
      if (d < 0) c = FLOOR;
      else {
        const t1 = smoothstep(0.02, 0.32, h);
        const t2 = smoothstep(0.45, 0.78, h);
        const t3 = smoothstep(0.9, 0.97, h + (n - 0.5) * 0.12) * smoothstep(0.55, 0.7, fbm(x, y, 77, 2, 8));
        c = blend(blend(blend(FOOT, DRY, t1), ROCK, t2), SNOW, t3 * 0.75);
        // terraces cut into the lower slopes
        const terr = smoothstep(0.03, 0.08, h) * (1 - smoothstep(0.26, 0.36, h)) * smoothstep(0.45, 0.6, fbm(x, y, 41, 2, 5));
        if (terr > 0.2 && (h * 30 + n * 0.6) % 1 < 0.2) c = [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9];
      }
      const j = i * 4;
      for (let q = 0; q < 3; q++) px[j + q] = k < 0 ? c[q]! + (COOL[q]! - c[q]!) * -k * 1.15 : c[q]! + (WARM[q]! - c[q]!) * k;
      px[j + 3] = 255;
    }
  }
  sg.putImageData(img, 0, 0);
  // fields, the river and the road go onto the colour map flat, so the brushes carry them too
  const wrap = (y: number, reach: number, fn: (oy: number) => void): void => {
    fn(0);
    if (y < reach) fn(T);
    if (y > T - reach) fn(-T);
  };
  const fields: Field[] = [];
  for (const side of [-1, 1]) {
    let y = r() * 30;
    while (y < T) {
      const hgt = 30 + r() * 36;
      const cuts = [0];
      const k = 2 + Math.floor(r() * 2);
      for (let i = 1; i < k; i++) cuts.push(i / k + (r() - 0.5) * 0.2);
      cuts.push(1.05 + r() * 0.12);
      for (let i = 0; i < cuts.length - 1; i++) {
        fields.push({ side, y0: y, y1: y + hgt, a: cuts[i]!, b: cuts[i + 1]!, col: pickWeighted(FIELD_COLOURS, r()), across: r() < 0.6, orchard: r() < 0.08, seed: Math.floor(r() * 1e6) });
      }
      y += hgt;
    }
  }
  const fieldPath = (f: Field, oy: number, inset = 0): Path2D => {
    const ys = [f.y0, (f.y0 + f.y1) / 2, f.y1];
    const pts = [...ys.map((y) => [fieldX(f.side, y, f.a) + f.side * inset, y + inset]), ...ys.slice().reverse().map((y) => [fieldX(f.side, y, f.b) - f.side * inset, y - inset])];
    const path = new Path2D();
    path.moveTo(pts[0]![0]!, pts[0]![1]! + oy);
    for (const [x, y] of pts.slice(1)) path.lineTo(x!, y! + oy);
    path.closePath();
    return path;
  };
  for (const f of fields) {
    wrap(f.y0, 80, (oy) => {
      sg.fillStyle = f.orchard ? '#6f8a46' : f.col;
      sg.fill(fieldPath(f, oy, 0.6));
    });
  }
  const ribbon = (half: (y: number) => number, colour: string): void => {
    sg.fillStyle = colour;
    for (const oy of [-T, 0, T]) {
      sg.beginPath();
      for (let y = -10; y <= T + 10; y += 4) sg.lineTo(riverX(y) - half(y), y + oy);
      for (let y = T + 10; y >= -10; y -= 4) sg.lineTo(riverX(y) + half(y), y + oy);
      sg.closePath();
      sg.fill();
    }
  };
  ribbon((y) => riverW(y) + 7, '#5f7f42');
  ribbon((y) => riverW(y) + 1.5, '#d4c9a2');
  ribbon((y) => riverW(y), '#4e93a0');
  sg.strokeStyle = '#ddd1b0';
  sg.lineWidth = 2.6;
  for (const oy of [-T, 0, T]) {
    sg.beginPath();
    for (let y = -10; y <= T + 10; y += 5) sg.lineTo(roadX(y), y + oy);
    sg.stroke();
  }
  const map = sg.getImageData(0, 0, W, T).data;
  const fieldAt = new Int16Array(W * T).fill(-1);
  fields.forEach((f, idx) => {
    for (let y = Math.max(0, Math.floor(f.y0)); y < Math.min(T, Math.ceil(f.y1)); y++) {
      const xa = fieldX(f.side, y, f.a);
      const xb = fieldX(f.side, y, f.b);
      const lo = Math.max(0, Math.ceil(Math.min(xa, xb)));
      const hi = Math.min(W - 1, Math.floor(Math.max(xa, xb)));
      for (let x = lo; x <= hi; x++) fieldAt[y * W + x] = idx;
    }
  });

  // 2. the repaint: an underpainting, then broad strokes, then small ones, each taking its colour from the map
  const { canvas, pen: g } = sheet(W * S, T * S);
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, W * S, T * S);
  g.scale(S, S);
  g.lineCap = 'round';
  const colourAt = (x: number, y: number, jit: number): string => {
    const i = (Math.min(T - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4;
    const v = (r() - 0.5) * jit;
    return `rgb(${(map[i]! + v + (r() - 0.5) * 6) | 0},${(map[i + 1]! + v) | 0},${(map[i + 2]! + v - (r() - 0.5) * 4) | 0})`;
  };
  const angleAt = (x: number, y: number): number => {
    const xi = Math.min(W - 1, Math.max(0, x | 0));
    const yi = Math.min(T - 1, Math.max(0, y | 0));
    const f = fieldAt[yi * W + xi]!;
    if (f >= 0) {
      const tilt = Math.atan2(riverX(y + 4) - riverX(y - 4), 8);
      return fields[f]!.across ? -tilt : Math.PI / 2 - tilt;
    }
    if (Dm[yi * W + xi]! < 0) return Math.PI / 2 - Math.atan2(riverX(y + 4) - riverX(y - 4), 8);
    return flow[yi * W + xi]! + (fbm(x, y, 91, 2, 20) - 0.5) * 0.8;
  };
  const strokes = (count: number, len0: number, len1: number, w0: number, w1: number, jit: number, alpha: number): void => {
    g.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const x = r() * W;
      const y = r() * T;
      const a = angleAt(x, y);
      const len = len0 + r() * (len1 - len0);
      const ca = (Math.cos(a) * len) / 2;
      const sa = (Math.sin(a) * len) / 2;
      g.strokeStyle = colourAt(x, y, jit);
      g.lineWidth = w0 + r() * (w1 - w0);
      wrap(y, len1, (oy) => {
        g.beginPath();
        g.moveTo(x - ca, y - sa + oy);
        g.lineTo(x + ca, y + sa + oy);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
  };
  strokes(Math.round((W * T) / 16), 8, 16, 3.5, 6, 22, 0.8);
  strokes(Math.round((W * T) / 14), 3, 7, 1.4, 2.6, 26, 0.85);

  // 3. the small things, crisp over the paint: tree clumps with long shadows, water glints, villages, sheep, a tent
  const blob = (x: number, y: number, rad: number, col: string, sh = 0.3, len = 1): void => {
    g.fillStyle = `rgba(34, 40, 52, ${sh})`;
    g.beginPath();
    g.ellipse(x + rad * 0.7 * len, y + rad * 0.9 * len, rad * (0.95 + 0.25 * len), rad * 0.95, 0.7, 0, TAU);
    g.fill();
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, rad, 0, TAU);
    g.fill();
    g.fillStyle = shadeHex(col, 0.2);
    g.beginPath();
    g.arc(x - rad * 0.3, y - rad * 0.32, rad * 0.55, 0, TAU);
    g.fill();
  };
  const TREE = ['#4a6431', '#56713a', '#5f7a3c', '#6b8442'];
  const tree = (n: number): string => TREE[Math.floor(n * TREE.length)] ?? TREE[0]!;
  const clump = (x: number, y: number, size: number, n = 4): void => {
    for (let i = 0; i < n; i++) blob(x + (r() - 0.5) * size, y + (r() - 0.5) * size * 0.8, size * (0.32 + r() * 0.25), tree(r()), 0.26, 1.5);
  };
  for (const f of fields) {
    if (f.orchard) {
      wrap(f.y0, 80, (oy) => {
        g.save();
        g.clip(fieldPath(f, oy, 1.5));
        const fr = rng(f.seed);
        for (let yy = f.y0 + oy - 10; yy < f.y1 + oy + 10; yy += 6.4) {
          for (let xx = 0; xx < W; xx += 6.4) blob(xx + (fr() - 0.5) * 1.2, yy + (fr() - 0.5) * 1.2, 2.1 + fr() * 0.6, fr() < 0.5 ? '#557336' : '#62803d', 0.26);
        }
        g.restore();
      });
    } else if (r() < 0.45) {
      const fr = rng(f.seed + 7);
      for (let y = f.y0; y < f.y1; y += 4 + fr() * 3) wrap(y, 10, (oy) => blob(fieldX(f.side, y, f.b) + (fr() - 0.5) * 2, y + oy, 1.7 + fr() * 1.2, tree(fr()), 0.3, 2));
    }
    // wild flowers scattered through the greener fields
    if (!f.orchard && (f.col === '#9fb85a' || f.col === '#8aac52') && r() < 0.6) {
      const fr = rng(f.seed + 3);
      wrap(f.y0, 80, (oy) => {
        g.save();
        g.clip(fieldPath(f, oy, 1));
        const cx = fieldX(f.side, (f.y0 + f.y1) / 2, (f.a + f.b) / 2);
        const cy = (f.y0 + f.y1) / 2 + oy;
        for (let i = 0; i < 70; i++) {
          const a = fr() * TAU;
          const d = Math.sqrt(fr()) * 26;
          g.fillStyle = fr() < 0.75 ? 'rgba(244, 222, 110, 0.8)' : 'rgba(255, 252, 240, 0.85)';
          g.fillRect(cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d, 0.9, 0.9);
        }
        g.restore();
      });
    }
  }
  for (let y = 0; y < T; y += 5) {
    for (const side of [-1, 1]) {
      if (r() < 0.7) wrap(y, 12, (oy) => clump(riverX(y) + side * (riverW(y) + 5 + r() * 4), y + oy, 6 + r() * 4, 2 + Math.floor(r() * 2)));
    }
  }
  g.lineCap = 'round';
  for (let y = 0; y < T; y += 3 + r() * 8) {
    const off = (r() - 0.5) * riverW(y) * 1.1;
    const len = 2 + r() * 6;
    g.strokeStyle = `rgba(226, 246, 248, ${0.25 + r() * 0.45})`;
    wrap(y, 20, (oy) => {
      g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath();
      g.moveTo(riverX(y) + off, y + oy);
      g.lineTo(riverX(y + len) + off, y + len + oy);
      g.stroke();
    });
  }
  for (let i = 0; i < 7000; i++) {
    const x = r() * W;
    const y = r() * T;
    const o = heightAt(x, y);
    if (o.d < 6 || o.h > 0.8) continue;
    const dens = smoothstep(0.38, 0.66, fbm(x, y, 59, 3, 12)) * (1 - smoothstep(0.55, 0.85, o.h));
    if (r() > dens) continue;
    wrap(y, 10, (oy) => (r() < 0.25 ? clump(x, y + oy, 7 + r() * 5, 3) : blob(x, y + oy, 1.4 + r() * 1.6, tree(r()), 0.28, 1.4)));
  }
  const ROOFS = ['#e6dbc3', '#dccaa8', '#d1ba95', '#ece4d3', '#cfb08f', '#e2d2b6'];
  for (const [vy, side] of [[260, -1], [760, 1], [1240, -1], [1730, 1], [2150, -1]] as const) {
    const vx = riverX(vy) + side * (valley(vy) + 16);
    wrap(vy, 80, (oy) => {
      const vr = rng(vy * 13);
      const houses: Array<{ x: number; y: number; w: number; h: number; rot: number; col: string }> = [];
      for (let i = 0; i < 28; i++) {
        const a = vr() * TAU;
        const rr = Math.sqrt(vr()) * 34;
        houses.push({
          x: vx + Math.cos(a) * rr * 1.2 + side * 6,
          y: vy + Math.sin(a) * rr + oy,
          w: 6 + vr() * 6,
          h: 5 + vr() * 5,
          rot: (vr() - 0.5) * 0.25 - 0.35 * side,
          col: ROOFS[Math.floor(vr() * ROOFS.length)] ?? ROOFS[0]!,
        });
      }
      houses.sort((a, b) => a.y - b.y);
      for (const hh of houses) {
        g.save();
        g.translate(hh.x, hh.y);
        g.rotate(hh.rot);
        g.fillStyle = 'rgba(38, 42, 52, 0.36)';
        g.fillRect(-hh.w / 2 + 2.4, -hh.h / 2 + 3, hh.w, hh.h);
        g.fillStyle = hh.col;
        g.fillRect(-hh.w / 2, -hh.h / 2, hh.w, hh.h);
        g.fillStyle = shadeHex(hh.col, -0.12);
        g.fillRect(-hh.w / 2, hh.h / 2 - 1.3, hh.w, 1.3);
        g.fillRect(hh.w / 2 - 1.1, -hh.h / 2, 1.1, hh.h);
        g.fillStyle = shadeHex(hh.col, 0.35);
        g.fillRect(-hh.w / 2, -hh.h / 2, hh.w, 0.8);
        g.restore();
      }
      for (let i = 0; i < 6; i++) clump(vx + (vr() - 0.5) * 80, vy + oy + (vr() - 0.5) * 70, 7 + vr() * 5, 3);
    });
  }
  for (const [fy, side, tent] of [[520, 1, true], [1020, -1, false], [1500, 1, false], [1960, -1, true]] as const) {
    const fx = riverX(fy) + side * (valley(fy) + 62);
    wrap(fy, 60, (oy) => {
      const fr = rng(fy * 7);
      for (let i = 0; i < 24; i++) {
        const x = fx + (fr() - 0.5) * 50;
        const y = fy + oy + (fr() - 0.5) * 28;
        const a = fr() * 0.6 - 0.3;
        g.fillStyle = 'rgba(34, 40, 52, 0.32)';
        g.beginPath();
        g.ellipse(x + 1.2, y + 1.5, 1.7, 1.15, a, 0, TAU);
        g.fill();
        g.fillStyle = '#fbf8f0';
        g.beginPath();
        g.ellipse(x, y, 1.7, 1.15, a, 0, TAU);
        g.fill();
      }
      if (tent) {
        const tx = fx + side * 36;
        const ty = fy + oy - 18;
        g.fillStyle = 'rgba(34, 40, 52, 0.35)';
        g.fillRect(tx - 7 + 2.6, ty - 4 + 3.2, 14, 8);
        g.fillStyle = '#2c2826';
        g.fillRect(tx - 7, ty - 4, 14, 8);
        g.fillStyle = '#4a4440';
        for (let k = -5; k <= 5; k += 3.4) g.fillRect(tx + k, ty - 4, 1, 8);
      }
    });
  }
  // paper grain over everything, as in a printed illustration
  const { canvas: grain, pen: gg } = sheet(128, 128);
  if (gg) {
    const gi = gg.createImageData(128, 128);
    for (let i = 0; i < gi.data.length; i += 4) {
      const v = r() * 255;
      gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = v;
      gi.data[i + 3] = 255;
    }
    gg.putImageData(gi, 0, 0);
    const pattern = g.createPattern(grain, 'repeat');
    if (pattern) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.07;
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = pattern;
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
  }
  return canvas;
}
