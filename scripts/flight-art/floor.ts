/**
 * The floor of the valley the pigeon flies along, seen from above: fields of wheat, clover, poppies and turned earth on both
 * banks of a river, with their hedges, tracks and furrows. It is painted once into a strip laid
 * along the river (across is `u`, along is `s`), whose two ends meet. The light comes from ahead and to the left.
 */
import { TAU, rng, sheet, shadeHex } from '../../web/src/games/flight/engine/paint';
import { FLOOR, FLOOR_HALF, noise, riverHalf } from '../../web/src/games/flight/engine/scene/valley';

const WIDE = FLOOR_HALF * 2;

interface Crop {
  ink: string;
  /** the darker colour its furrows are in */
  sown: string;
  share: number;
  rows?: boolean;
}
const CROPS: readonly Crop[] = [
  { ink: '#a9945c', sown: '#8f7b48', share: 4, rows: true },
  { ink: '#b6a578', sown: '#9c8b5e', share: 2.6, rows: true },
  { ink: '#66753c', sown: '#566531', share: 4 },
  { ink: '#5a6a36', sown: '#4b5a2c', share: 3.4, rows: true },
  { ink: '#7d664b', sown: '#69533b', share: 2.6, rows: true },
  { ink: '#8b8455', sown: '#777145', share: 3 },
];

interface Field {
  side: number;
  s0: number;
  s1: number;
  a: number;
  b: number;
  lean: number;
  crop: Crop;
  across: boolean;
  orchard: boolean;
}

const pick = (r: number): Crop => {
  let at = r * CROPS.reduce((n, c) => n + c.share, 0);
  for (const c of CROPS) if ((at -= c.share) < 0) return c;
  return CROPS[0]!;
};

export function buildFloor(S: number): HTMLCanvasElement | null {
  const r = rng(1979);
  const { canvas: map, pen: m } = sheet(WIDE, FLOOR);
  if (!m) return null;
  m.translate(FLOOR_HALF, 0);
  const wrap = (s: number, reach: number, draw: (os: number) => void): void => {
    draw(s);
    if (s < reach) draw(s + FLOOR);
    if (s > FLOOR - reach) draw(s - FLOOR);
  };
  m.fillStyle = '#6a6f40';
  m.fillRect(-FLOOR_HALF, 0, WIDE, FLOOR);

  // 1. the fields, flat
  const bank = (s: number): number => riverHalf(s) + 8;
  const fields: Field[] = [];
  for (const side of [-1, 1]) {
    let s = 0;
    while (s < FLOOR - 1) {
      const left = FLOOR - s;
      const long = left < 74 ? left : 34 + r() * 30;
      const cuts = [0];
      let at = 0;
      while (at < 88) {
        at += 24 + r() * 26;
        cuts.push(at);
      }
      const lean = (r() - 0.5) * 0.12;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const crop = pick(r());
        fields.push({ side, s0: s, s1: s + long, a: cuts[i]!, b: cuts[i + 1]!, lean, crop, across: r() < 0.55, orchard: r() < 0.14 });
      }
      s += long;
    }
  }
  const outline = (f: Field, inset: number, os = 0): Path2D => {
    const p = new Path2D();
    const edge = (t: number, s: number): number => f.side * (bank(s) + t + (s - f.s0) * f.lean * (t > 1 ? 1 : 0));
    p.moveTo(edge(f.a, f.s0) + f.side * inset, f.s0 + inset + os);
    p.lineTo(edge(f.b, f.s0) - f.side * inset, f.s0 + inset + os);
    p.lineTo(edge(f.b, f.s1) - f.side * inset, f.s1 - inset + os);
    p.lineTo(edge(f.a, f.s1) + f.side * inset, f.s1 - inset + os);
    p.closePath();
    return p;
  };
  for (const f of fields) {
    m.save();
    m.clip(outline(f, 0.7));
    m.fillStyle = f.orchard ? '#6b7541' : f.crop.ink;
    m.fillRect(-FLOOR_HALF, f.s0 - 1, WIDE, f.s1 - f.s0 + 2);
    m.restore();
  }
  // the river between its pebbled banks, and a path beside the fields
  const ribbon = (half: (s: number) => number, ink: string): void => {
    m.fillStyle = ink;
    m.beginPath();
    for (let s = -4; s <= FLOOR + 4; s += 4) m.lineTo(-half(s), s);
    for (let s = FLOOR + 4; s >= -4; s -= 4) m.lineTo(half(s), s);
    m.fill();
  };
  ribbon((s) => riverHalf(s) + 7.4 + Math.sin((TAU * 11 * s) / FLOOR) * 0.8, '#565f36');
  ribbon((s) => riverHalf(s) + 2.6 + Math.sin((TAU * 17 * s) / FLOOR) * 0.9, '#a89c80');
  ribbon((s) => riverHalf(s), '#5f6f62');
  const pathAt = (s: number): number => -(bank(s) + 27 + 9 * Math.sin((TAU * 2 * s) / FLOOR) + 3 * Math.sin((TAU * 7 * s) / FLOOR));
  m.strokeStyle = '#a5946f';
  m.lineWidth = 1.7;
  m.beginPath();
  for (let s = -5; s <= FLOOR + 5; s += 5) m.lineTo(pathAt(s), s);
  m.stroke();
  const flat = m.getImageData(0, 0, WIDE, FLOOR).data;

  // 2. painted over in strokes that follow the rows, each taking its colour from the flat map
  const { canvas, pen: g } = sheet(WIDE * S, FLOOR * S);
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(map, 0, 0, WIDE * S, FLOOR * S);
  g.scale(S, S);
  g.translate(FLOOR_HALF, 0);
  g.lineCap = 'round';
  const fieldAt = (u: number, s: number): Field | undefined => {
    const side = u < 0 ? -1 : 1;
    const t = Math.abs(u) - bank(s);
    if (t < 0) return undefined;
    return fields.find((f) => f.side === side && s >= f.s0 && s < f.s1 && t >= f.a + (s - f.s0) * f.lean * (f.a > 1 ? 1 : 0) && t < f.b + (s - f.s0) * f.lean);
  };
  const tone = (u: number, s: number, jitter: number): string => {
    const i = (Math.min(FLOOR - 1, Math.max(0, Math.round(s))) * WIDE + Math.min(WIDE - 1, Math.max(0, Math.round(u + FLOOR_HALF)))) * 4;
    const v = (r() - 0.5) * jitter + (noise(u * 3, s * 3, 90, 13) - 0.5) * 30;
    return `rgb(${(flat[i]! + v + (r() - 0.5) * 6) | 0},${(flat[i + 1]! + v) | 0},${(flat[i + 2]! + v - (r() - 0.5) * 6) | 0})`;
  };
  const strokes = (count: number, short: number, long: number, thin: number, thick: number, jitter: number, alpha: number): void => {
    g.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const u = (r() - 0.5) * WIDE;
      const s = r() * FLOOR;
      const f = fieldAt(u, s);
      const a = (f?.across ? 0 : Math.PI / 2) + (r() - 0.5) * 0.18;
      const len = short + r() * (long - short);
      const du = (Math.cos(a) * len) / 2;
      const ds = (Math.sin(a) * len) / 2;
      g.strokeStyle = tone(u, s, jitter);
      g.lineWidth = thin + r() * (thick - thin);
      wrap(s, long, (at) => {
        g.beginPath();
        g.moveTo(u - du, at - ds);
        g.lineTo(u + du, at + ds);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
  };
  strokes(Math.round((WIDE * FLOOR) / 2), 1.4, 4, 0.5, 1.2, 14, 0.5);
  strokes(Math.round((WIDE * FLOOR) * 1.4), 0.4, 1.5, 0.2, 0.5, 26, 0.6);

  // 3. rows sown in lines, hedges with their shade, flowers, pebbles
  for (const f of fields) {
    if (!f.crop.rows || f.orchard) continue;
    g.save();
    g.clip(outline(f, 0.9));
    g.strokeStyle = f.crop.sown;
    g.globalAlpha = 0.34;
    g.lineWidth = 0.4;
    if (f.across) {
      for (let s = f.s0; s < f.s1; s += 1.35) {
        g.beginPath();
        g.moveTo(-FLOOR_HALF, s + r() * 0.3);
        g.lineTo(FLOOR_HALF, s + r() * 0.3);
        g.stroke();
      }
    } else {
      for (let u = -FLOOR_HALF; u < FLOOR_HALF; u += 1.35) {
        g.beginPath();
        g.moveTo(u + r() * 0.3, f.s0);
        g.lineTo(u + r() * 0.3 + f.side * f.lean * (f.s1 - f.s0), f.s1);
        g.stroke();
      }
    }
    g.restore();
  }
  const bush = (u: number, s: number, rad: number, ink: string): void => {
    g.fillStyle = 'rgba(38, 48, 44, 0.32)';
    g.beginPath();
    g.ellipse(u + rad * 0.8, s - rad * 0.8, rad * 1.25, rad * 0.95, -0.7, 0, TAU);
    g.fill();
    for (let i = 0; i < 9; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * rad * 0.7;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      g.fillStyle = shadeHex(ink, ((y - x) / rad) * 0.24 + (r() - 0.5) * 0.12);
      g.beginPath();
      g.arc(u + x, s + y, rad * (0.35 + r() * 0.2), 0, TAU);
      g.fill();
    }
  };
  const LEAF = ['#3a4524', '#434f29', '#4f5a30', '#353f20'];
  const leaf = (): string => LEAF[Math.floor(r() * LEAF.length)]!;
  for (const f of fields) {
    const edge = (t: number, s: number): number => f.side * (bank(s) + t + (s - f.s0) * f.lean * (t > 1 ? 1 : 0));
    if (r() < 0.55) for (let s = f.s0; s < f.s1; s += 1.6 + r() * 2.2) wrap(s, 8, (at) => bush(edge(f.b, s) + (r() - 0.5) * 1.2, at, 0.8 + r() * 0.9, leaf()));
    if (r() < 0.5) for (let t = f.a; t < f.b; t += 1.6 + r() * 2.4) wrap(f.s1, 8, (at) => bush(edge(t, f.s1), at + (r() - 0.5), 0.8 + r() * 0.8, leaf()));
    if (f.orchard) {
      // vines, trained along their rows: leaves close together, each row beside its own shade, with a gap where one has died
      for (let t = f.a + 2.6; t < f.b - 1.6; t += 3.3) {
        let gap = 0;
        for (let s = f.s0 + 2.4; s < f.s1 - 1.8; s += 0.62) {
          if (gap > 0) gap -= 1;
          else if (r() < 0.02) gap = 2 + Math.floor(r() * 3);
          else wrap(s, 4, (at) => bush(edge(t, s) + (r() - 0.5) * 0.35, at, 0.5 + r() * 0.34, leaf()));
        }
      }
    } else if (!f.crop.rows) {
      const red = r() < 0.5;
      const cs = f.s0 + r() * (f.s1 - f.s0);
      const ct = f.a + r() * (f.b - f.a);
      g.save();
      g.clip(outline(f, 1));
      for (let i = 0; i < 260; i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * 17;
        g.fillStyle = red ? (r() < 0.8 ? '#c4513b' : '#e07a55') : r() < 0.7 ? '#f3e6a4' : '#fbf6e6';
        g.globalAlpha = 0.85;
        g.fillRect(edge(ct, cs) + Math.cos(a) * d * 0.8, cs + Math.sin(a) * d, 0.55, 0.55);
      }
      g.restore();
    }
  }
  for (let i = 0; i < 5200; i++) {
    const s = r() * FLOOR;
    const side = r() < 0.5 ? -1 : 1;
    const u = side * (riverHalf(s) - 0.4 + r() * 3);
    const v = 105 + r() * 90;
    g.fillStyle = `rgba(${v | 0},${(v * 0.96) | 0},${(v * 0.86) | 0},0.8)`;
    g.beginPath();
    g.ellipse(u, s, 0.2 + r() * 0.5, 0.2 + r() * 0.35, r() * 3, 0, TAU);
    g.fill();
  }
  // tufts and small bushes on the banks; the tall trees there stand in the scene itself
  for (let s = 0; s < FLOOR; s += 2.2) {
    for (const side of [-1, 1]) if (r() < 0.55) wrap(s, 8, (at) => bush(side * (riverHalf(s) + 4 + r() * 4), at, 0.7 + r() * 1.1, leaf()));
  }
  return canvas;
}
