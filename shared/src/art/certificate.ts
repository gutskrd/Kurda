/**
 * The road certificate's sheet, drawn as a security printer would: ivory paper; a woven band of fine green lines round
 * it with a kilim star in each corner; Hevalo's deer in a corded roundel above the title; a faint lace rosette behind
 * the words whose curves are worked out from the certificate's own number, so no two sheets share one; the QR code that
 * opens the page checking it; and the wax seal on its green silk ribbon, pressed with the road's apples (one,
 * two, or three in gold) round a ring of the sun's 21 rays. The words are the apps' (shared `CERTIFICATE_LINES`), laid
 * over the sheet, so every language and name is set in real type. The paper is the same by day and by night.
 */
import type { CertificateTier } from '../certificate.js';
import { applePath, sealApples } from '../lesson-rounds.js';
import { qrModules } from '../qr.js';
import { DEER_MARK_VIEW, deerMarkPath } from './deer-mark.js';
import { PATH_WAX, type PathWaxColours } from './path-land.js';
import { escapeXml, mix, n, n2, prefixFor, seeded, type Pt } from './svg.js';
import { ellipsePath, fill, smoothPath, stroke } from './valley.js';

/** The sheet's own units: A4 lying down. */
export const CERTIFICATE_SHEET = { width: 1400, height: 990 } as const;

/** The paper and its inks; the words are set in `text`, `title` and `soft`. */
export const CERTIFICATE_INK = {
  paper: '#f8f2e3',
  margin: '#efe5cd',
  lace: '#e4e3cf',
  green: '#2d5a45',
  red: '#9a3128',
  gold: '#c8922c',
  text: '#2b241b',
  title: '#24493a',
  soft: '#6b604f',
} as const;

/** Where the seal is pressed and how large, and where the QR code sits, on the sheet. */
export const CERTIFICATE_SEAL = { cx: 700, cy: 758, r: 86 } as const;
export const CERTIFICATE_QR = { cx: 1070, cy: 772, size: 124 } as const;
const EMBLEM = { cx: 700, cy: 152, r: 62 } as const;
const BAND = { outer: 30, inner: 74 } as const;

/** The ribbon: deep green silk with a fine gold line near each edge, a step darker where it turns under the seal. */
const RIBBON = { face: '#2b5c45', shade: '#1d4232', edge: '#d3a53e' } as const;

// ─────────────────────────────────────────────────────────── lines

/** A point relative to another, each first rounded as written, so a long run of relative steps never drifts. */
function rel(from: Pt, to: Pt): string {
  const r = (v: number): number => Math.round(v * 10) / 10;
  return `${n(r(to[0]) - r(from[0]))} ${n(r(to[1]) - r(from[1]))}`;
}

/**
 * Waves along a straight run, as security printers lay them: `strands` sines a quarter turn apart, each written as one
 * cubic per quarter wave so a long band stays small. The run holds a whole number of waves, so both ends meet the
 * corner stars at the same phase.
 */
function waves(from: Pt, to: Pt, amp: number, wave: number, strands: number): string {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dy);
  const u: Pt = [dx / len, dy / len];
  const v: Pt = [-u[1], u[0]];
  const count = Math.max(1, Math.round(len / wave));
  const w = len / count;
  const q = w / 4;
  const k = (2 * Math.PI) / w;
  const at = (s: number, t: number): Pt => [from[0] + u[0] * s + v[0] * t, from[1] + u[1] * s + v[1] * t];
  let d = '';
  for (let i = 0; i < strands; i++) {
    const phase = (i * 2 * Math.PI) / strands;
    const y = (s: number): number => amp * Math.sin(k * s + phase);
    const slope = (s: number): number => amp * k * Math.cos(k * s + phase);
    let here = at(0, y(0));
    d += `M${n(here[0])} ${n(here[1])}`;
    for (let j = 0; j < count * 4; j++) {
      const [s0, s1] = [j * q, (j + 1) * q];
      const c1 = at(s0 + q / 3, y(s0) + (slope(s0) * q) / 3);
      const c2 = at(s1 - q / 3, y(s1) - (slope(s1) * q) / 3);
      const end = at(s1, y(s1));
      d += `c${rel(here, c1)} ${rel(here, c2)} ${rel(here, end)}`;
      here = end;
    }
  }
  return d;
}

/**
 * Closed curves round a centre whose radius swells and falls `lobes` times, `strands` of them turned evenly apart, each
 * written as one cubic per quarter lobe from its exact slope, so the lace stays small however fine it is.
 */
function lace(cx: number, cy: number, r: number, amp: number, lobes: number, strands: number, turn = 0): string {
  let d = '';
  const steps = lobes * 4;
  const h = (2 * Math.PI) / steps;
  for (let i = 0; i < strands; i++) {
    const phase = turn + (i * 2 * Math.PI) / strands;
    const at = (a: number): { p: Pt; v: Pt } => {
      const rho = r + amp * Math.sin(lobes * a + phase);
      const drho = amp * lobes * Math.cos(lobes * a + phase);
      return { p: [cx + rho * Math.cos(a), cy + rho * Math.sin(a)], v: [drho * Math.cos(a) - rho * Math.sin(a), drho * Math.sin(a) + rho * Math.cos(a)] };
    };
    let here = at(0);
    d += `M${n(here.p[0])} ${n(here.p[1])}`;
    for (let j = 1; j <= steps; j++) {
      const next = at(j * h);
      const c1: Pt = [here.p[0] + (here.v[0] * h) / 3, here.p[1] + (here.v[1] * h) / 3];
      const c2: Pt = [next.p[0] - (next.v[0] * h) / 3, next.p[1] - (next.v[1] * h) / 3];
      d += `c${rel(here.p, c1)} ${rel(here.p, c2)} ${rel(here.p, next.p)}`;
      here = next;
    }
    d += 'Z';
  }
  return d;
}

/** A rectangle's outline as a path, for the rules round the sheet. */
const rect = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;

/**
 * A kilim's stepped diamond: flat at its four tips, `step` wide, and climbing in square steps between them, as a
 * weaver's diamond does. Its half-width is `r`, a whole number of steps and a half.
 */
function stepped(cx: number, cy: number, r: number, step: number): string {
  const k = Math.max(0, Math.round((r - step / 2) / step));
  const half = step / 2;
  const quarter: Pt[] = [[half, -(half + k * step)]];
  for (let i = 0; i < k; i++) {
    const [x, y] = quarter[quarter.length - 1]!;
    quarter.push([x, y + step], [x + step, y + step]);
  }
  // One quarter, from the top tip's right corner round to the right tip's top corner, turned four times.
  const pts: Pt[] = [];
  for (let turn = 0; turn < 4; turn++) {
    for (const [x, y] of quarter) {
      const [rx, ry] = turn === 0 ? [x, y] : turn === 1 ? [-y, x] : turn === 2 ? [-x, -y] : [y, -x];
      pts.push([cx + rx, cy + ry]);
    }
  }
  return `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
}

// ─────────────────────────────────────────────────────────── parts

/** A corner's kilim star: red, ivory and green diamonds stepped inside each other round a gold heart. */
function kilimStar(cx: number, cy: number): string {
  const { paper, green, red, gold } = CERTIFICATE_INK;
  return (
    fill(stepped(cx, cy, 30, 4), paper) +
    fill(stepped(cx, cy, 26, 4), red) +
    fill(stepped(cx, cy, 18, 4), paper) +
    fill(stepped(cx, cy, 14, 4), green) +
    fill(stepped(cx, cy, 6, 4), gold)
  );
}

/**
 * The band round the sheet: a margin a shade deeper than the paper, a fine rule, a woven run of green lines, and a
 * heavier rule with a fine one inside it; a kilim star at each corner and a small diamond at the middle of each side.
 */
function band(): string {
  const { width: W, height: H } = CERTIFICATE_SHEET;
  const { green, paper, red, gold } = CERTIFICATE_INK;
  const mid = (BAND.outer + BAND.inner) / 2;
  const amp = (BAND.inner - BAND.outer) / 2 - 5;
  const gap = 34;
  const runs: [Pt, Pt][] = [
    [[mid + gap, mid], [W - mid - gap, mid]],
    [[W - mid, mid + gap], [W - mid, H - mid - gap]],
    [[W - mid - gap, H - mid], [mid + gap, H - mid]],
    [[mid, H - mid - gap], [mid, mid + gap]],
  ];
  let out = `<path d="${rect(0, 0, W, H)}${rect(BAND.outer, BAND.outer, W - 2 * BAND.outer, H - 2 * BAND.outer)}" fill="${CERTIFICATE_INK.margin}" fill-rule="evenodd"/>`;
  out += `<path d="${runs.map(([a, b]) => waves(a, b, amp, 44, 4)).join('')}" fill="none" stroke="${green}" stroke-width="0.9"/>`;
  out += `<path d="${rect(BAND.outer, BAND.outer, W - 2 * BAND.outer, H - 2 * BAND.outer)}" fill="none" stroke="${green}" stroke-width="1.2"/>`;
  out += `<path d="${rect(BAND.inner, BAND.inner, W - 2 * BAND.inner, H - 2 * BAND.inner)}" fill="none" stroke="${green}" stroke-width="2"/>`;
  out += `<path d="${rect(BAND.inner + 7, BAND.inner + 7, W - 2 * (BAND.inner + 7), H - 2 * (BAND.inner + 7))}" fill="none" stroke="${green}" stroke-width="0.7"/>`;
  for (const [x, y] of [[mid, mid], [W - mid, mid], [W - mid, H - mid], [mid, H - mid]] as const) out += kilimStar(x, y);
  for (const [x, y] of [[W / 2, mid], [W - mid, H / 2], [W / 2, H - mid], [mid, H / 2]] as const) {
    out += fill(stepped(x, y, 14, 4), paper) + fill(stepped(x, y, 10, 4), red) + fill(stepped(x, y, 2, 4), gold);
  }
  return out;
}

/** The faint lace behind the words, its lobes, swell and turn worked out from the number, so each sheet's is its own. */
function underprint(code: string): string {
  const rand = seeded(`certificate|${code}`);
  const lobes = 26 + Math.floor(rand() * 10);
  const swell = 26 + rand() * 14;
  const turn = rand() * Math.PI * 2;
  const inner = 15 + Math.floor(rand() * 7);
  const { lace: ink } = CERTIFICATE_INK;
  const cx = CERTIFICATE_SHEET.width / 2;
  const cy = 470;
  return (
    `<path d="${lace(cx, cy, 300, swell, lobes, 6, turn)}" fill="none" stroke="${ink}" stroke-width="0.9"/>` +
    `<path d="${lace(cx, cy, 236, swell * 0.55, lobes * 2, 3, -turn)}" fill="none" stroke="${ink}" stroke-width="0.7"/>` +
    `<path d="${lace(cx, cy, 150, swell * 0.7, inner, 5, turn / 2)}" fill="none" stroke="${ink}" stroke-width="0.7"/>`
  );
}

/** Hevalo's deer in green inside a corded roundel. */
function emblem(): string {
  const { cx, cy, r } = EMBLEM;
  const { green, paper } = CERTIFICATE_INK;
  const deer = r * 1.2;
  const s = deer / DEER_MARK_VIEW;
  return (
    fill(ellipsePath(cx, cy, r + 6, r + 6), paper) +
    `<path d="${lace(cx, cy, r, 3.2, 44, 3)}" fill="none" stroke="${green}" stroke-width="0.8"/>` +
    stroke(ellipsePath(cx, cy, r + 6, r + 6), green, 1.2) +
    stroke(ellipsePath(cx, cy, r - 6, r - 6), green, 1.6) +
    `<g transform="translate(${n(cx - deer / 2)} ${n(cy - deer / 2 + 2)}) scale(${n2(s)})"><path d="${deerMarkPath()}" fill="${green}"/></g>`
  );
}

/** The QR code in a fine frame with its corners marked, on clear paper so it scans. */
function qrBlock(url: string | undefined): string {
  const { cx, cy, size } = CERTIFICATE_QR;
  const { green, text, paper } = CERTIFICATE_INK;
  const [x0, y0] = [cx - size / 2, cy - size / 2];
  let out = fill(rect(x0 - 10, y0 - 10, size + 20, size + 20), paper) + stroke(rect(x0 - 10, y0 - 10, size + 20, size + 20), green, 0.8);
  const tick = 12;
  const corners = [[x0 - 16, y0 - 16, 1, 1], [x0 + size + 16, y0 - 16, -1, 1], [x0 + size + 16, y0 + size + 16, -1, -1], [x0 - 16, y0 + size + 16, 1, -1]] as const;
  out += stroke(corners.map(([x, y, sx, sy]) => `M${n(x + sx * tick)} ${n(y)}H${n(x)}V${n(y + sy * tick)}`).join(''), green, 1.6);
  if (!url) return out;
  const grid = qrModules(url);
  const m = size / grid.length;
  let d = '';
  grid.forEach((row, r) => {
    for (let c = 0; c < row.length; ) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      let run = 1;
      while (row[c + run]) run += 1;
      d += `M${n(x0 + c * m)} ${n(y0 + r * m)}h${n(run * m)}v${n(m)}h${n(-run * m)}Z`;
      c += run;
    }
  });
  return out + `<path d="${d}" fill="${text}" shape-rendering="crispEdges"/>`;
}

/** The fine rules the date and the name stand on, each with a small diamond at its ends. */
function rules(): string {
  const { green } = CERTIFICATE_INK;
  const line = (x0: number, x1: number, y: number): string =>
    stroke(`M${n(x0)} ${n(y)}H${n(x1)}`, green, 1) + fill(stepped(x0 - 6, y, 4, 2) + stepped(x1 + 6, y, 4, 2), green);
  return line(370, 1030, 500) + line(220, 440, 812);
}

// ─────────────────────────────────────────────────────────── the seal

/** The ribbon's two tails hanging from under the seal, leaning apart, each cut in a swallowtail. */
function ribbon(cx: number, cy: number, r: number): string {
  let out = '';
  for (const lean of [-1, 1]) {
    const a = (lean * 20 * Math.PI) / 180;
    const along: Pt = [Math.sin(a), Math.cos(a)];
    const across: Pt = [along[1], -along[0]];
    const [w, len, notch] = [r * 0.6, r * 1.46, r * 0.22];
    const at = (s: number, t: number): Pt => [cx + along[0] * s + across[0] * t, cy + r * 0.1 + along[1] * s + across[1] * t];
    // How far the cut end reaches `t` across the tail: furthest at the edges, least in the middle.
    const end = (t: number): number => len - notch * (1 - Math.abs(t) / (w / 2));
    const poly = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
    const strip = (t0: number, t1: number, from = 0): string => {
      const pts: Pt[] = [at(from, t0), at(end(t0), t0)];
      if (t0 < 0 && t1 > 0) pts.push(at(end(0), 0));
      pts.push(at(end(t1), t1), at(from, t1));
      return poly(pts);
    };
    out += fill(strip(-w / 2, w / 2), RIBBON.face);
    const [e0, e1] = [w * 0.34, w * 0.4];
    out += fill(strip(-e1, -e0) + strip(e0, e1), RIBBON.edge);
    // Where the tail turns under the seal, a band of its own shade.
    out += fill(poly([at(r * 0.5, -w / 2), at(r * 0.86, -w / 2), at(r * 0.86, w / 2), at(r * 0.5, w / 2)]), RIBBON.shade);
  }
  return out;
}

/**
 * The seal itself at (`cx`, `cy`), `r` across its pour: a poured disc, its edge swelling unevenly where the wax was
 * pressed out, lit along its upper left and shaded below with a gloss on its lip; pressed into it, a beaded rim, the
 * sun's 21 rays, and the field with an apple for each full round, raised as the road's seals are.
 */
function sealBody(cx: number, cy: number, r: number, tier: CertificateTier, defs: (d: string) => string): string {
  const wax: PathWaxColours = PATH_WAX[tier === 3 ? 'gold' : 'red'].light;
  const rand = seeded(`certificate-seal|${tier}`);
  const ph = Array.from({ length: 4 }, () => rand() * Math.PI * 2);
  const edge = (dx = 0, dy = 0, grow = 1): string =>
    smoothPath(
      Array.from({ length: 72 }, (_, i): Pt => {
        const a = (i / 72) * Math.PI * 2;
        const k = 1 + 0.016 * Math.sin(3 * a + ph[0]!) + 0.014 * Math.sin(5 * a + ph[1]!) + 0.009 * Math.sin(9 * a + ph[2]!) + 0.03 * Math.max(0, Math.sin(a + ph[3]!)) ** 8;
        return [cx + dx + Math.cos(a) * r * k * grow, cy + dy + Math.sin(a) * r * k * grow];
      }),
      true,
    );
  const circle = (x: number, y: number, radius: number): string => ellipsePath(x, y, radius, radius);
  // A raised form: lit by a copy moved down and right showing above it, shaded by one moved up and left showing below.
  const raised = (d: string, at: (dx: number, dy: number) => string, k: number, light: string, shade: string): string =>
    `<g clip-path="url(#${defs(d)})"><path d="${d}${at(k, k * 1.15)}" fill="${light}" fill-rule="evenodd"/><path d="${d}${at(-k, -k * 1.15)}" fill="${shade}" fill-rule="evenodd"/></g>`;
  let out = '';
  out += `<path d="${edge(3, 6)}" fill="#17242b" fill-opacity="0.18"/>`;
  out += fill(edge(1.5, 3.5), wax.shade);
  const outline = edge();
  out += fill(outline, wax.face) + raised(outline, edge, 3.2, wax.light, wax.shade);
  const arc = (radius: number, from: number, to: number): string => {
    const [a0, a1] = [(from * Math.PI) / 180, (to * Math.PI) / 180];
    return `M${n(cx + Math.cos(a0) * radius)} ${n(cy + Math.sin(a0) * radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(cx + Math.cos(a1) * radius)} ${n(cy + Math.sin(a1) * radius)}`;
  };
  out += stroke(arc(r * 0.91, 228, 282), wax.gloss, 2.2) + stroke(arc(r * 0.86, 186, 222), wax.gloss, 1.6);
  // The press: a round hollow, its wall shaded where the lip overhangs it and lit across.
  const [wall, rim, rays0, rays1, field] = [r * 0.8, r * 0.72, r * 0.66, r * 0.52, r * 0.48];
  const hollow = circle(cx, cy, wall);
  out += fill(hollow, wax.wallLight) + `<g clip-path="url(#${defs(hollow)})">${fill(circle(cx - 1.6, cy - 1.8, wall), wax.wallShade)}</g>`;
  const floor = circle(cx, cy, wall - 2.6);
  out += fill(floor, wax.field);
  // The beaded rim and the fine ring inside it.
  const beads = Array.from({ length: 44 }, (_, i) => {
    const a = (i / 44) * Math.PI * 2;
    return circle(cx + Math.cos(a) * rim, cy + Math.sin(a) * rim, r * 0.022);
  }).join('');
  const atBeads = (dx: number, dy: number): string =>
    Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * Math.PI * 2;
      return circle(cx + dx + Math.cos(a) * rim, cy + dy + Math.sin(a) * rim, r * 0.022);
    }).join('');
  out += fill(atBeads(0.8, 0.9), wax.wallShade) + fill(atBeads(-0.6, -0.7), wax.wallLight) + fill(beads, mix(wax.face, wax.light, 0.3));
  out += stroke(circle(cx, cy, rays0 + 3), wax.wallShade, 0.9) + stroke(circle(cx + 0.5, cy + 0.6, rays0 + 3), wax.wallLight, 0.6);
  // The sun's 21 rays, raised wedges round the field.
  const rays = (dx: number, dy: number): string =>
    Array.from({ length: 21 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 21) * Math.PI * 2;
      const spread = (Math.PI / 21) * 0.62;
      const p = (rad: number, aa: number): string => `${n(cx + dx + Math.cos(aa) * rad)} ${n(cy + dy + Math.sin(aa) * rad)}`;
      return `M${p(rays1, a - spread)}L${p(rays0, a)}L${p(rays1, a + spread)}Z`;
    }).join('');
  out += fill(rays(0.9, 1), wax.wallShade) + fill(rays(-0.7, -0.8), wax.wallLight) + fill(rays(0, 0), mix(wax.face, wax.light, 0.25));
  // The field, sunk a little more, ringed by a fine line, and the apples raised in it.
  const sunk = circle(cx, cy, field);
  out += fill(sunk, wax.field) + `<g clip-path="url(#${defs(sunk)})">${fill(`${sunk}${circle(cx + 2, cy + 2.3, field)}`, mix(wax.field, wax.wallShade, 0.45)).replace('<path', '<path fill-rule="evenodd"')}</g>`;
  // The road's apple layout fills a field ringed at 0.615 of its seal; here it fills this field.
  const scale = field / 0.615;
  const apples = sealApples(tier).map((a) => ({ x: cx + a.x * scale, y: cy + a.y * scale, reach: a.r * scale }));
  const apple = (dx: number, dy: number): string => apples.map((a) => applePath(a.x + dx, a.y + dy, a.reach)).join('');
  out += `<path d="${apple(1.1, 1.3)}" fill="${wax.wallShade}"/><path d="${apple(-0.9, -1.05)}" fill="${wax.wallLight}"/>`;
  // Gold apples catch more of the light, so the gilded seal reads as the prize it is.
  out += fill(apple(0, 0), mix(wax.face, wax.light, tier === 3 ? 0.6 : 0.3));
  return out;
}

// ─────────────────────────────────────────────────────────── drawings

export interface CertificateArtOptions {
  /** The certificate's number: its lace is worked out from it. */
  code: string;
  tier: CertificateTier;
  /** The address its QR code opens; without one the frame stays empty, as in the moment before it is issued. */
  checkUrl?: string;
  /** Leave the seal and its ribbon off, for the moment they are pressed on. */
  seal?: boolean;
  /** Display width; the height follows the sheet. */
  width?: number;
  /** The accessible label; without one the sheet is decorative and hidden. */
  title?: string;
  idPrefix?: string;
}

/** The whole sheet without its words, on `CERTIFICATE_SHEET`'s units. */
export function certificateSvg(opts: CertificateArtOptions): string {
  const { width: W, height: H } = CERTIFICATE_SHEET;
  const width = opts.width ?? W;
  if (!(width > 0) || !Number.isFinite(width)) throw new RangeError(`art: width must be a positive number, got ${String(opts.width)}`);
  const prefix = prefixFor(opts.idPrefix, 'certificate', opts.code, opts.tier, opts.seal !== false, opts.checkUrl);
  let defs = '';
  let count = 0;
  const clip = (d: string): string => {
    count += 1;
    const id = `${prefix}c${count}`;
    defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return id;
  };
  let body = fill(rect(0, 0, W, H), CERTIFICATE_INK.paper);
  body += underprint(opts.code) + band() + emblem() + rules() + qrBlock(opts.checkUrl);
  if (opts.seal !== false) {
    const { cx, cy, r } = CERTIFICATE_SEAL;
    body += ribbon(cx, cy, r) + sealBody(cx, cy, r, opts.tier, clip);
  }
  const label = opts.title ? `<title id="${prefix}t">${escapeXml(opts.title)}</title>` : '';
  const a11y = opts.title ? `role="img" aria-labelledby="${prefix}t"` : 'aria-hidden="true" focusable="false"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(width)}" height="${n2((width * H) / W)}" viewBox="0 0 ${W} ${H}" ${a11y}>` +
    `${label}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** The seal and its ribbon alone, on a square of its own, for the moment it is pressed onto the sheet. */
export function certificateSealSvg(opts: { tier: CertificateTier; size?: number; idPrefix?: string }): string {
  const size = opts.size ?? 200;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(opts.size)}`);
  const prefix = prefixFor(opts.idPrefix, 'certificate-seal', opts.tier);
  const B = 240;
  let defs = '';
  let count = 0;
  const clip = (d: string): string => {
    count += 1;
    const id = `${prefix}c${count}`;
    defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return id;
  };
  const [cx, cy, r] = [B / 2, B * 0.42, CERTIFICATE_SEAL.r];
  const body = ribbon(cx, cy, r) + sealBody(cx, cy, r, opts.tier, clip);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${B} ${B}" aria-hidden="true" focusable="false">` +
    `${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** Where the lone seal's middle sits on its square, as a share of the square, so the apps can land it on the sheet's. */
export const CERTIFICATE_SEAL_ALONE = { box: 240, cx: 0.5, cy: 0.42 } as const;
