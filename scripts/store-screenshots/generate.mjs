/**
 * The store pictures: the App Store's 6.9-inch iPhone set, Google Play's phone set and Play's feature graphic, made from
 * the app's own screens in screens/<locale>/ and the words in copy.mjs. Run from the repo root:
 *
 *   node scripts/store-screenshots/generate.mjs [--locale en] [--out docs/app-store/screenshots] [--sheet <dir>] [--only ios|play|feature]
 *     [--no-ribbon]
 *
 * Each set is laid out as one long strip and cut into its pictures, so the grass, its light and the kilim ribbon lying
 * in it run on from one picture into the next as the store shows them side by side. The grass is painted stroke by
 * stroke in the page itself (`paintField`): long blades all bent one way by the wind, one band of cool shade along the
 * top cast by trees out of sight, warm sun falling across from the upper left, and small white flowers.
 * The characters are the lesson road's own little scenes (shared/src/art/path-scenes.ts), each coming in from its
 * picture's edge and cut off by it as on the road. A screen is the app in light mode at 1320 × 2868 without the
 * system's status bar, which the phone frame draws at 9:41. `--sheet` also writes each set's whole strip there.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'tsx/esm/api';
import { COPY } from './copy.mjs';
import { paintField } from './grass.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
register();
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const { along, curve } = await load('shared/src/art/gift-paint.ts');
const { seeded } = await load('shared/src/art/svg.ts');
const { letterBirdSvg } = await load('shared/src/art/letters.ts');
const scenes = await load('shared/src/art/path-scenes.ts');
const rigs = await load('shared/src/characters/index.ts');
const { stampOutline, stampShapeFor } = await load('shared/src/art/stamp.ts');
const { HEVALO_LETTERING } = await load('shared/src/brand/hevalo.ts');
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const LOCALE = opt('--locale', 'en');
const OUT = path.resolve(ROOT, opt('--out', 'docs/app-store/screenshots'));
const SHEET = args.includes('--sheet') ? path.resolve(opt('--sheet')) : null;
const WITH_RIBBON = !args.includes('--no-ribbon');
const ONLY = opt('--only', null);
const copy = COPY[LOCALE];
if (!copy) throw new Error(`no words for locale ${LOCALE} in copy.mjs`);

/** The brand green's lip (shared/src/themes.ts ACCENT), for words on the cream badge. */
const BRAND_LIP = '#006129';
/** Under everything, where nothing is painted yet. */
const GROUND = '#2A5548';
/** The kilim's wool: madder, ivory, saffron and indigo, warm as the repainted trees. */
const WOOL = { madder: '#A9432F', ivory: '#F3E5C5', saffron: '#DDA43F', indigo: '#2F4466' };
/** Toward the light, from the upper left; a shadow falls the other way. */
const TOWARD_LIGHT = [-0.6, -0.8];
const SHADE = '#2B0E06';

const shots = new Map();
function screen(name) {
  if (!shots.has(name)) {
    const own = path.join(HERE, 'screens', LOCALE, `${name}.jpg`);
    const file = fs.existsSync(own) ? own : path.join(HERE, 'screens', 'en', `${name}.jpg`);
    shots.set(name, `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}`);
  }
  return shots.get(name);
}

const n = (v) => Math.round(v * 10) / 10;
const poly = (pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ─────────────────────────────────────────────────────────── the kilim ribbon

/** Points every `step` along a polyline, each with the line's unit normal there. */
function resample(dense, step) {
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const out = [];
  let j = 0;
  for (let s = 0; s <= cum[cum.length - 1]; s += step) {
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([dense[j][0] + (dense[j + 1][0] - dense[j][0]) * t, dense[j][1] + (dense[j + 1][1] - dense[j][1]) * t]);
  }
  return out.map((p, i) => {
    const a = out[Math.max(0, i - 2)];
    const b = out[Math.min(out.length - 1, i + 2)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: p[0], y: p[1], nx: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l };
  });
}

/** A lozenge with stepped sides, as slit-tapestry weaves one: `a` long and `b` across from its middle, rows `h` high. */
function stepped(sc, vc, a, b, h) {
  const rows = Math.max(1, Math.round(b / h));
  const dv = b / rows;
  const right = [];
  for (let k = 0; k < rows; k++) {
    const hl = (a * (k + 1)) / rows;
    right.push([sc + hl, vc - b + k * dv], [sc + hl, vc - b + (k + 1) * dv]);
  }
  for (let k = rows - 1; k >= 0; k--) {
    const hl = (a * (k + 1)) / rows;
    right.push([sc + hl, vc + b - (k + 1) * dv], [sc + hl, vc + b - k * dv]);
  }
  return [...right, ...right.map(([s, v]) => [2 * sc - s, v]).reverse()];
}

/**
 * A kilim runner lying in the grass along `points` (in pixels), `u` pixels to the unit and 300 units wide, turning over
 * where `twists` ask (at a centreline x, over a length). Woven as the valley's kilims are: an ivory selvedge, an indigo
 * border of ivory teeth, a saffron line, and down the madder middle stepped lozenges with small eyes between them.
 * Painted flat: edges that wander, a few dry-brush marks, a lit lip on whichever edge faces the light, one shade step
 * along the other, the back of the weave a step deeper where it has turned over, and a soft shadow close under it.
 * Returns the drawing and its outline, which the grass needs to lean over it.
 */
function ribbonSvg(points, u, twists, seed) {
  const rand = seeded(`store-ribbon|${seed}`);
  const step = 4;
  const line = resample(along(points, points.length * 48), step);
  const length = (line.length - 1) * step;
  const at = (s) => {
    const f = Math.min(line.length - 1.001, Math.max(0, s / step));
    const i = Math.floor(f);
    const t = f - i;
    const [p, q] = [line[i], line[i + 1]];
    const nx = p.nx + (q.nx - p.nx) * t;
    const ny = p.ny + (q.ny - p.ny) * t;
    const l = Math.hypot(nx, ny) || 1;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, nx: nx / l, ny: ny / l };
  };
  const turns = twists.map(({ x, len }) => ({ s: line.findIndex((p) => p.x >= x) * step, len: len * u }));
  const face = (s) => Math.cos(turns.reduce((ph, t) => ph + Math.PI * smooth01((s - t.s) / t.len + 0.5), 0));
  const waves = [37, 61, 113].map((k) => [k * u, rand() * Math.PI * 2]);
  const half = (s) => 150 * u + waves.reduce((sum, [k, ph], i) => sum + Math.sin(s / k + ph) * (2.2 - i * 0.5) * u, 0);
  // A point `v` across from the middle: woven (turned over with the ribbon) or as seen (always to the same side).
  const woven = (s, v) => {
    const p = at(s);
    const k = v * face(s);
    return [p.x + p.nx * k, p.y + p.ny * k];
  };
  const seen = (s, v) => {
    const p = at(s);
    return [p.x + p.nx * v, p.y + p.ny * v];
  };
  // A band between two edges along s, each edge a function of s.
  const band = (s0, s1, inner, outer, place = woven) => {
    const a = [];
    const b = [];
    for (let s = Math.max(0, s0); s <= Math.min(length, s1) + 0.01; s += step * 2) {
      a.push(place(s, outer(s)));
      b.push(place(s, inner(s)));
    }
    return a.length > 1 ? poly([...a, ...b.reverse()]) : '';
  };
  const shape = (pts) => poly(pts.map(([s, v]) => woven(s, v + (rand() - 0.5) * 1.6 * u)).map(([x, y]) => [x + (rand() - 0.5) * u, y + (rand() - 0.5) * u]));
  const width = (s) => half(s) * Math.abs(face(s));
  const outline = band(0, length, (s) => -width(s), (s) => width(s), seen);

  const soft = `ribbon-shadow-${seed}`;
  let out = `<defs><filter id="${soft}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${n(5 * u)}"/></filter></defs>`;
  out += `<path d="${outline}" fill="#0A2A24" opacity="0.42" transform="translate(${n(6 * u)} ${n(10 * u)})" filter="url(#${soft})"/>`;
  out += `<path d="${outline}" fill="${WOOL.madder}"/>`;
  for (const sign of [1, -1]) {
    const r = (k) => (s) => sign * half(s) * k;
    out += `<path d="${band(0, length, r(0.93), r(1))}" fill="${WOOL.ivory}"/>`;
    out += `<path d="${band(0, length, r(0.74), r(0.93))}" fill="${WOOL.indigo}"/>`;
    out += `<path d="${band(0, length, r(0.69), r(0.74))}" fill="${WOOL.saffron}"/>`;
    let teeth = '';
    for (let s = 14 * u; s < length; s += 30 * u) {
      const e = half(s);
      teeth += shape([[s - 11 * u, sign * e * 0.765], [s + 11 * u, sign * e * 0.765], [s, sign * e * 0.9]]);
    }
    out += `<path d="${teeth}" fill="${WOOL.ivory}"/>`;
  }
  // Down the middle: a stepped lozenge every `period`, in four colours one inside another, and a small eye between.
  const period = 280 * u;
  const layers = [[110, 96, WOOL.ivory], [82, 70, WOOL.indigo], [54, 46, WOOL.madder], [26, 22, WOOL.saffron]];
  const motifs = { [WOOL.ivory]: '', [WOOL.indigo]: '', [WOOL.madder]: '', [WOOL.saffron]: '' };
  for (let k = 0; (k + 1) * period < length; k++) {
    const sc = k * period + period / 2;
    for (const [a, b, colour] of layers) motifs[colour] += shape(stepped(sc, 0, a * u, b * u, 12 * u));
    const eye = sc + period / 2;
    if (eye < length - 40 * u) {
      motifs[WOOL.ivory] += shape(stepped(eye, 0, 24 * u, 24 * u, 8 * u));
      motifs[WOOL.indigo] += shape(stepped(eye, 0, 10 * u, 10 * u, 5 * u));
      for (const side of [1, -1]) motifs[WOOL.saffron] += shape(stepped(eye, side * 64 * u, 14 * u, 14 * u, 7 * u));
    }
  }
  // Laid in order so each colour sits on the one before it.
  out += [WOOL.ivory, WOOL.indigo, WOOL.madder, WOOL.saffron].map((c) => `<path d="${motifs[c]}" fill="${c}"/>`).join('');
  // Dry-brush marks along the weave, a little light and a little dark.
  let dryLight = '';
  let dryDark = '';
  for (let s = 0; s < length; s += 26 * u) {
    const s0 = s + rand() * 26 * u;
    const len = (60 + rand() * 120) * u;
    const wid = (2.5 + rand() * 4) * u;
    const v0 = (rand() * 2 - 1) * 128 * u;
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push([s0 + (len * i) / 8, v0 - wid * Math.sin((Math.PI * i) / 8)]);
    for (let i = 8; i >= 0; i--) pts.push([s0 + (len * i) / 8, v0 + wid * Math.sin((Math.PI * i) / 8) * (0.8 + rand() * 0.4)]);
    const d = curve(pts.filter(([ps]) => ps < length).map(([ps, v]) => woven(ps, v)));
    if (rand() < 0.5) dryLight += d;
    else dryDark += d;
  }
  out += `<path d="${dryLight}" fill="${WOOL.ivory}" opacity="0.13"/><path d="${dryDark}" fill="${SHADE}" opacity="0.12"/>`;
  // The back of the weave where it has turned over, a step deeper.
  let back = '';
  for (let s = 0; s < length; s += step * 2) {
    if (face(s) >= 0) continue;
    let e = s;
    while (e < length && face(e) < 0) e += step * 2;
    back += band(s, e, (x) => -width(x), (x) => width(x), seen);
    s = e;
  }
  out += `<path d="${back}" fill="${SHADE}" opacity="0.18"/>`;
  // The lit lip on the edge that faces the light, and one shade step along the edge that faces away.
  for (const sign of [1, -1]) {
    const facing = (s) => {
      const p = at(s);
      return sign * (p.nx * TOWARD_LIGHT[0] + p.ny * TOWARD_LIGHT[1]);
    };
    const edge = (s) => sign * width(s);
    const lip = band(0, length, (s) => sign * (width(s) - 8 * u * Math.max(0, facing(s))), edge, seen);
    const shade = band(0, length, (s) => sign * (width(s) - 18 * u * Math.max(0, -facing(s))), edge, seen);
    out += `<path d="${lip}" fill="#FFF6E0" opacity="0.45"/><path d="${shade}" fill="${SHADE}" opacity="0.24"/>`;
  }
  return { svg: out, outline };
}

// ─────────────────────────────────────────────────────────── the phone

/** The iPhone's status bar at 9:41 with full signal and battery, in the screen's own 440-point width. */
const STATUS = `<svg class="status" viewBox="0 0 440 54" xmlns="http://www.w3.org/2000/svg" fill="#111">
  <text x="58" y="37" font-family="'Inter Display','Inter',system-ui,sans-serif" font-size="17.5" font-weight="600" text-anchor="middle">9:41</text>
  <rect x="320" y="29" width="3.2" height="5" rx="1"/><rect x="325.5" y="26.5" width="3.2" height="7.5" rx="1"/>
  <rect x="331" y="24" width="3.2" height="10" rx="1"/><rect x="336.5" y="21.5" width="3.2" height="12.5" rx="1"/>
  <path d="M352.5 24.2a11.5 11.5 0 0 1 15 0l-1.6 1.7a9.2 9.2 0 0 0-11.8 0z
    M355.4 27.3a7.2 7.2 0 0 1 9.2 0l-1.7 1.7a4.8 4.8 0 0 0-5.8 0zM358.3 30.4a3 3 0 0 1 3.4 0L360 32.2z"/>
  <rect x="377" y="22" width="25" height="12.5" rx="3.6" fill="none" stroke="#111" stroke-opacity="0.38" stroke-width="1.1"/>
  <rect x="379" y="24" width="21" height="8.5" rx="2.2"/><path d="M403.6 26.2v4.2a2.2 2.2 0 0 0 0-4.2z" fill-opacity="0.4"/>
</svg>`;

/** A phone at (x, y) `w` wide, turned `turn` degrees, showing a screen; its frame is in proportion to an iPhone's. */
function phone({ src, x, y, w, turn = 0, z = 3 }) {
  return `<div class="phone" style="left:${n(x)}px;top:${n(y)}px;width:${n(w)}px;transform:rotate(${turn}deg);z-index:${z};--w:${n(w)}px">
    <div class="screen"><img src="${screen(src)}" alt="">${STATUS}<div class="island"></div><div class="home"></div></div>
  </div>`;
}

/** Where a phone lies on the grass, a little inside its frame so blades still show round its rounded corners. */
function phoneQuad({ x, y, w, turn = 0 }) {
  const h = (w * 956) / 440;
  const inset = w * 0.08;
  const [ox, oy] = [x + w / 2, y + h * 0.4];
  const a = (turn * Math.PI) / 180;
  return [[x + inset, y + inset], [x + w - inset, y + inset], [x + w - inset, y + h - inset], [x + inset, y + h - inset]].map(([px, py]) => [
    ox + (px - ox) * Math.cos(a) - (py - oy) * Math.sin(a),
    oy + (px - ox) * Math.sin(a) + (py - oy) * Math.cos(a),
  ]);
}

/**
 * Part of a screen lifted out and shown larger beside its phone: `crop` in the screen's points, `scale` times its size.
 * A `stamp` is cut from inside a game stamp's paper and given the app's perforated edge again at its new size.
 */
function callout({ src, crop, x, y, scale, turn = 0, stamp = false }) {
  const w = crop.w * scale;
  const h = crop.h * scale;
  const box = `left:${n(x)}px;top:${n(y)}px;width:${n(w)}px;height:${n(h)}px;transform:rotate(${turn}deg)`;
  const paper = `background-image:url(${screen(src)});background-size:${n(440 * scale)}px ${n(956 * scale)}px;
    background-position:${n(-crop.x * scale)}px ${n(-crop.y * scale)}px`;
  if (!stamp) return `<div class="callout" style="${box};${paper}"></div>`;
  const shape = Object.fromEntries(Object.entries(stampShapeFor(crop.w)).map(([k, v]) => [k, v * scale]));
  // The shadow sits on a wrapper, since the cut would clip a shadow drawn on the stamp itself.
  return `<div class="stamp" style="${box};filter:drop-shadow(${n(18 * scale)}px ${n(26 * scale)}px ${n(16 * scale)}px rgba(8, 30, 28, 0.4))">
    <div style="position:absolute;inset:0;clip-path:path('${stampOutline(w, h, shape)}');background-repeat:no-repeat;${paper}"></div></div>`;
}

// ─────────────────────────────────────────────────────────── the lesson road's scenes

let ids = 0;
const nextId = (name) => `store${name}${(ids += 1)}`;
/** A drawing's insides without its own svg wrapper: a scene's props are drawn in the scene's own points already. */
const insides = (svg) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));

/**
 * A scene's character as the apps lay it (shared `pathSceneStill`): its crop `h` high, the middle of its foot on (ax, ay),
 * leaning in about it, cut at its crop, with the face asked for, and stretched or turned a little more as it reaches.
 */
function actorSvg(layout, face, { stretch = 1, turn = 0 } = {}) {
  const { crop, h, ax, ay, lean } = layout.actor;
  const art = rigs.characterArt(layout.who, nextId(layout.who));
  const box = rigs.cropBox(art, crop);
  const k = h / box.h;
  const clip = nextId('crop');
  const looks = face.brows !== undefined || face.blush !== undefined ? { brows: face.brows, blush: face.blush } : undefined;
  return (
    `<g transform="translate(${ax} ${ay}) rotate(${n(lean + turn)}) scale(${k} ${k * stretch}) translate(${n(-box.x - box.w / 2)} ${n(-box.y - box.h)})">` +
    `<clipPath id="${clip}"><path d="M${n(box.x)} ${n(box.y)}h${n(box.w)}v${n(box.h)}h${n(-box.w)}Z"/></clipPath>` +
    `<g clip-path="url(#${clip})">${rigs.cropBody(art, crop)}${rigs.headGroup(art, face.mouth ?? 'rest', face.eyes ?? 'open', 0, looks)}</g></g>`
  );
}

/** How far above the scene's box a drawing of it reaches, and how wide it is drawn, in the scene's points. */
const SCENE_ABOVE = 80;
const SCENE_WIDE = 180;

/**
 * One of the road's scenes caught mid-moment, as one picture in its own points: its props and its character, then its
 * small things where that moment has them. Drawn for the edge at its left; `flip` turns the slate's letters back so they
 * still read once the whole scene is mirrored for the right edge. It is cut at that edge and at its foot, or where the
 * character runs on below, as on the road.
 */
function sceneSvg(m) {
  const layout = scenes.PATH_SCENES[m.scene];
  const id = nextId(m.scene);
  const prop = (name) => insides(scenes.pathScenePropSvg({ scene: m.scene, prop: name, idPrefix: `${id}${name}` }));
  const sprite = (name, x, y, style = '') =>
    `<g transform="translate(${n(x)} ${n(y)})"${style}>${insides(scenes.pathSceneSpriteSvg({ sprite: name, idPrefix: nextId(name) }))}</g>`;
  const gives = (name) => name in layout.gives;
  const root = layout.gives.bough ?? layout.gives.twig;
  // What gives when tugged or landed on turns about its root at the edge, carrying what hangs from it.
  const sway = (body) => (root && m.tug ? `<g transform="rotate(${m.tug} ${root.x} ${root.y})">${body}</g>` : body);
  let out = Object.keys(layout.back).filter((p) => !gives(p)).map(prop).join('');
  out += sway(Object.keys(layout.back).filter(gives).map(prop).join(''));
  if (layout.who !== 'pigeon') out += actorSvg(layout, m.face ?? {}, m.reach);
  let hanging = Object.keys(layout.front).filter(gives).map(prop).join('');
  const { PATH_APPLE_AT: apple, PATH_SCENE_SPRITE_BOX: sprites } = scenes;
  if (m.scene === 'apple') hanging += sprite(m.apple ?? 'apple-0', apple.x - sprites['apple-0'].w / 2, apple.y);
  out += sway(hanging);
  if (m.scene === 'letter') {
    // The pigeon coming down on the twig's tip with its letter in its beak, moved and tilted from its perch by `pigeon`.
    const size = layout.actor.h;
    const bird = letterBirdSvg({ bird: 0, pose: m.pose ?? 'wings-up', letter: true, size, shadow: false, idPrefix: nextId('bird') });
    const [x, y] = [layout.actor.ax - size / 2 + (m.pigeon?.x ?? 0), layout.actor.ay - (size * 100) / 120 + (m.pigeon?.y ?? 0)];
    const tilt = m.pigeon?.tilt ? ` transform="rotate(${m.pigeon.tilt} ${n(x + size / 2)} ${n(y + (size * 100) / 120)})"` : '';
    out += `<g${tilt}>${bird.replace('<svg ', `<svg x="${n(x)}" y="${n(y)}" overflow="visible" `)}</g>`;
  }
  out += Object.keys(layout.front).filter((p) => !gives(p)).map(prop).join('');
  if (m.crumbs) out += sprite('crumbs', apple.x - 10 + m.crumbs.x, apple.y + 30 + m.crumbs.y);
  if (m.scene === 'tea') {
    const { glass, bowl } = scenes.PATH_TEA_AT;
    out += sprite('steam', glass.x - 7, glass.y - 30, ' opacity="0.9"');
    if (m.splash) out += sprite('splash', glass.x - 8, glass.y - 7);
    // A cube on its hop from the bowl to the glass, `cube` of the way, on the arc the apps throw it on.
    if (m.cube !== undefined) {
      const [dx, dy] = [glass.x - bowl.x, glass.y - bowl.y + 4];
      const t = m.cube;
      const lift = t < 0.5 ? (t / 0.5) * (dy / 2 - 22) : dy / 2 - 22 + ((t - 0.5) / 0.5) * (dy - (dy / 2 - 22));
      out += sprite('cube', bowl.x - 4 + dx * t, bowl.y - 16 + lift);
    }
  }
  if (m.scene === 'slate') {
    const letters = scenes.PATH_SLATE_LETTERS;
    letters.forEach((l, i) => {
      const place = m.flip ? letters[letters.length - 1 - i] : l;
      const box = scenes.PATH_SCENE_SPRITE_BOX[l.sprite];
      const turned = m.flip ? `<g transform="translate(${box.w} 0) scale(-1 1)">` : '<g>';
      const letter = insides(scenes.pathSceneSpriteSvg({ sprite: l.sprite, idPrefix: nextId(l.sprite) }));
      out += `<g transform="translate(${place.x} ${place.y})">${turned}${letter}</g></g>`;
    });
  }
  const foot = scenes.PATH_SCENE_BOX.h + layout.below;
  return `<svg viewBox="0 ${-SCENE_ABOVE} ${SCENE_WIDE} ${foot + SCENE_ABOVE}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${out}</svg>`;
}

/**
 * A scene laid on its picture, `scale` pixels to its point at the canvas's size, on the picture's left edge or, mirrored,
 * its right, its box's top at `y` or its foot on the picture's foot; the picture's edges cut it off, and its shadow falls
 * on the grass below and right.
 */
function sceneHtml(m, { W, H, u, drop }) {
  const s = m.scale * u;
  const layout = scenes.PATH_SCENES[m.scene];
  const foot = scenes.PATH_SCENE_BOX.h + layout.below;
  const [w, h] = [SCENE_WIDE * s, (foot + SCENE_ABOVE) * s];
  const top = m.bottom ? H - scenes.PATH_SCENE_BOX.h * s : (m.y + drop) * u;
  const x = (m.flip ? W - w : 0) + (m.x ?? 0) * u;
  const shadow = `drop-shadow(${n(16 * u)}px ${n(24 * u)}px ${n(14 * u)}px rgba(8, 30, 28, 0.4))`;
  const at = `left:${n(x)}px;top:${n(top - SCENE_ABOVE * s)}px;width:${n(w)}px;height:${n(h)}px`;
  return `<div class="scene" style="${at};z-index:${m.z ?? 5};filter:${shadow}">
    <div class="scene" style="inset:0;${m.flip ? 'transform:scaleX(-1)' : ''}">${sceneSvg(m)}</div></div>`;
}

// ─────────────────────────────────────────────────────────── the pictures

/**
 * Each picture in the order the store shows them, laid out on a 1320 × 2868 canvas: its headline's key in copy.mjs,
 * its phones (back to front), what is lifted out of them, and the road's scene that goes with its headline, caught in
 * the middle of what it does there: Hevalo biting his apple as the bough gives, the pigeon about to land with a letter,
 * Hamo's next sugar cube in the air over his tea, and Xezo winking over ê, ç and ş on her slate.
 */
const PICTURES = [
  {
    key: 'lesson',
    badge: true,
    phones: [{ src: 'lesson', x: 550, y: 800, w: 680, turn: 7 }],
    scene: {
      scene: 'apple', scale: 6.6, x: -110, y: 1480, z: 5, apple: 'apple-1', tug: 3, reach: { stretch: 1.08, turn: -3 },
      crumbs: { x: 2, y: 10 }, face: { eyes: 'happy', mouth: 'mbp' },
    },
  },
  {
    key: 'chat',
    phones: [{ src: 'chat', x: 70, y: 1110, w: 760, turn: -6 }],
    scene: { scene: 'letter', scale: 9, y: 140, z: 5, pose: 'wings-up', tug: 3, pigeon: { x: 2, y: -6, tilt: -10 }, play: { scale: 7.6, y: 300 } },
    callouts: [{ src: 'chat', crop: { x: 244, y: 758, w: 192, h: 72 }, x: 570, y: 2304, scale: 2.6, turn: 3 }],
  },
  {
    key: 'flight',
    phones: [{ src: 'flight', x: 190, y: 720, w: 940, turn: 4 }],
  },
  {
    key: 'road',
    phones: [{ src: 'road', x: 70, y: 760, w: 760, turn: -5 }],
    scene: { scene: 'tea', scale: 7, bottom: true, flip: true, z: 5, cube: 0.5, splash: true, face: { eyes: 'happy', mouth: 'a', brows: 'raised' } },
    callouts: [{ src: 'road', crop: { x: 6, y: 68, w: 334, h: 40 }, x: 540, y: 640, scale: 2.2, turn: 3 }],
  },
  {
    key: 'games',
    phones: [{ src: 'games', x: 420, y: 720, w: 840, turn: 6 }],
    callouts: [{ src: 'games', crop: { x: 114, y: 182, w: 212, h: 279 }, x: 80, y: 790, scale: 1.9, turn: -8, stamp: true }],
  },
  {
    key: 'garden',
    phones: [{ src: 'garden', x: 170, y: 740, w: 980, turn: 0 }],
  },
  {
    key: 'alphabet',
    phones: [
      { src: 'alphabet-kurmanci', x: 150, y: 860, w: 700, turn: -10 },
      { src: 'alphabet-sorani', x: 600, y: 720, w: 720, turn: 8, z: 4 },
    ],
    scene: { scene: 'slate', scale: 6.6, bottom: true, z: 5, face: { eyes: 'wink', mouth: 'grin', blush: true } },
  },
];

/** The ribbon's path through the strip, as (picture, x in it, y) on the 1320 × 2868 canvas, and where it turns over. */
const RIBBON = [
  [0, -320, 2500], [0, 160, 2620], [0, 760, 2380], [0, 1180, 1560],
  [1, 40, 1900], [1, 560, 2560], [1, 1180, 2200],
  [2, 200, 1760], [2, 760, 1420], [2, 1220, 1560],
  [3, 120, 2080], [3, 480, 2540], [3, 1100, 2620],
  [4, 300, 2400], [4, 900, 1500], [4, 1250, 900],
  [5, 300, 820], [5, 1000, 1500], [5, 1260, 2150],
  [6, 300, 2550], [6, 900, 2350], [6, 1640, 1900],
];
const TWISTS = [{ at: [4, 1120], len: 240 }, { at: [5, 1250], len: 260 }];

const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: ${GROUND}; }
  .strip { position: relative; overflow: hidden; }
  .paint { position: absolute; left: 0; top: 0; }
  .cut { position: absolute; top: 0; overflow: hidden; pointer-events: none; }
  .scene { position: absolute; }
  .scene svg { display: block; width: 100%; height: 100%; }
  .headline { position: absolute; z-index: 8; color: #fff; font-family: 'Inter Display', 'Inter', system-ui, sans-serif; font-weight: 700;
    letter-spacing: -0.025em; line-height: 1.04; text-align: center; text-wrap: balance; }
  .badge { position: absolute; z-index: 8; transform: translateX(-50%); white-space: nowrap; color: ${BRAND_LIP}; background: #FFF6DF;
    font-family: 'Inter', system-ui, sans-serif; font-weight: 700; border-radius: 999px; letter-spacing: -0.01em; }
  .phone { position: absolute; aspect-ratio: 440 / 956; padding: calc(var(--w) * 0.028); border-radius: calc(var(--w) * 0.155);
    background: #101614; box-shadow: 0 0 0 calc(var(--w) * 0.006) #3B4440,
    calc(var(--w) * 0.04) calc(var(--w) * 0.06) calc(var(--w) * 0.05) rgba(8, 30, 28, 0.42); transform-origin: 50% 40%; }
  .phone::before, .phone::after { content: ''; position: absolute; width: calc(var(--w) * 0.012); border-radius: 3px; background: #2B3330; }
  .phone::before { left: calc(var(--w) * -0.012); top: 22%; height: 9%; }
  .phone::after { right: calc(var(--w) * -0.012); top: 27%; height: 13%; }
  .screen { position: relative; width: 100%; height: 100%; border-radius: calc(var(--w) * 0.13); overflow: hidden; background: #F7F9FA; }
  .screen img { display: block; width: 100%; height: 100%; }
  .status { position: absolute; left: 0; top: 0; width: 100%; }
  .island { position: absolute; top: 2.4%; left: 50%; width: 28.6%; height: 3.9%; transform: translateX(-50%); background: #000; border-radius: 999px; }
  .home { position: absolute; bottom: 0.9%; left: 50%; width: 33%; height: 0.55%; transform: translateX(-50%); background: #111;
    border-radius: 999px; opacity: 0.85; }
  .stamp { position: absolute; z-index: 5; }
  .callout { position: absolute; border-radius: 28px; background-repeat: no-repeat; z-index: 5;
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.92), 20px 30px 26px rgba(8, 30, 28, 0.38); }
`;

/** The grass's canvases and the ribbon between them; the page paints the grass once it has loaded them. */
function fieldHtml({ width, height, u, panel, seed, heads, holes, ribbon, fallAt = null }) {
  const spec = { width, height, u, panel, seed, heads, holes, fallAt, ribbon: ribbon?.outline ?? null };
  const size = `width="${width}" height="${height}" style="width:${width}px;height:${height}px"`;
  return (
    `<canvas class="paint" id="ground" ${size}></canvas>` +
    (ribbon ? `<svg class="paint" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${ribbon.svg}</svg>` : '') +
    `<canvas class="paint" id="over" ${size}></canvas>` +
    `<script>(${paintField})(document.getElementById('ground'), document.getElementById('over'), ${JSON.stringify(spec)});</script>`
  );
}

/**
 * One set as a strip of pictures, each `W` × `H`. Layout numbers are on the 1320 × 2868 canvas and scale with the
 * width; `drop` moves everything below the headline down (or up) to fit the canvas's height, and a scene may say where
 * it goes instead in a set short of room (`play`).
 */
function stripHtml({ name, W, H, drop, headTop, headSize }) {
  const u = W / 1320;
  const total = PICTURES.length * W;
  const place = (i, x, y) => [i * W + x * u, (y + drop) * u];
  const heads = [];
  const holes = [];
  let html = '';
  PICTURES.forEach((pic, i) => {
    const left = i * W;
    const box = { x: left + 90 * u, y: headTop * u, w: W - 180 * u, h: headSize * 2.1 * u };
    html += `<div class="headline" style="left:${box.x}px;top:${box.y}px;width:${box.w}px;font-size:${headSize * u}px">${esc(copy.headlines[pic.key])}</div>`;
    if (pic.badge) {
      const at = `left:${left + W / 2}px;top:${(headTop + headSize * 2.35) * u}px`;
      html += `<div class="badge" style="${at};font-size:${50 * u}px;padding:${20 * u}px ${46 * u}px">${esc(copy.badge)}</div>`;
      box.h += 170 * u;
    }
    heads.push(box);
    // Everything on a picture is cut off at its edges, so nothing of one shows at the edge of the next.
    let inside = '';
    for (const p of pic.phones) {
      const at = { ...p, x: p.x * u, y: (p.y + drop) * u, w: p.w * u };
      inside += phone(at);
      holes.push(phoneQuad({ ...at, x: left + at.x }));
    }
    for (const c of pic.callouts ?? []) inside += callout({ ...c, x: c.x * u, y: (c.y + drop) * u, scale: c.scale * u });
    if (pic.scene) inside += sceneHtml({ ...pic.scene, ...pic.scene[name] }, { W, H, u, drop });
    html += `<div class="cut" style="left:${left}px;width:${W}px;height:${H}px;z-index:3">${inside}</div>`;
  });
  const ribbon = WITH_RIBBON
    ? ribbonSvg(RIBBON.map(([i, x, y]) => place(i, x, y)), u, TWISTS.map(({ at: [i, x], len }) => ({ x: place(i, x, 0)[0], len })), LOCALE)
    : null;
  const field = fieldHtml({ width: total, height: H, u, panel: W, seed: `store-grass|${LOCALE}|${W}`, heads, holes, ribbon });
  return `<div class="strip" style="width:${total}px;height:${H}px">${html}${field}</div>`;
}

/** Play's feature graphic: Hevalo biting his apple at its edge, the name and line beside him, and two phones leaning in. */
function featureHtml() {
  const [W, H] = [1024, 500];
  let html = sceneHtml({ ...PICTURES[0].scene, scale: 2.35, x: -24, y: 92 }, { W, H, u: 1, drop: 0 });
  // The name in its own lettering, a capital 58 tall.
  const { path: letters, width, height } = HEVALO_LETTERING;
  html += `<svg class="headline" style="left:330px;top:156px" width="${width * 0.58}" height="${height * 0.58}" viewBox="0 0 ${width} ${height}" fill="currentColor"><path d="${letters}"/></svg>`;
  html += `<div class="headline" style="left:332px;top:240px;width:340px;text-align:left;font-size:29px;font-weight:600;letter-spacing:-0.01em;
    color:#E6F6EA">${esc(copy.feature.line)}</div>`;
  const phones = [{ src: 'lesson', x: 660, y: 74, w: 205, turn: -7 }, { src: 'chat', x: 830, y: 40, w: 205, turn: 6, z: 4 }];
  html += phones.map(phone).join('');
  const ribbon = WITH_RIBBON ? ribbonSvg([[-120, 520], [140, 470], [420, 455], [640, 330], [820, 150], [1150, 60]], 0.36, [], `${LOCALE}-feature`) : null;
  const heads = [{ x: 320, y: 140, w: 330, h: 150 }];
  // Sun behind Hevalo rather than more shade: the banner is small and should feel bright.
  const seed = `store-grass|${LOCALE}|feature`;
  const field = fieldHtml({ width: W, height: H, u: 0.5, panel: W, seed, heads, holes: phones.map(phoneQuad), ribbon, fallAt: [[200, 300]] });
  return `<div class="strip" style="width:${W}px;height:${H}px">${html}${field}</div>`;
}

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;

/** The sets: the App Store's 6.9-inch iPhone pictures, and Play's 9:16 phone pictures, which it can feature. */
const SETS = [
  { name: 'ios', W: 1320, H: 2868, drop: 0, headTop: 250, headSize: 118 },
  { name: 'play', W: 1080, H: 1920, drop: -230, headTop: 150, headSize: 112 },
];

const browser = await chromium.launch();
fs.mkdirSync(OUT, { recursive: true });
for (const set of SETS.filter((s) => !ONLY || s.name === ONLY)) {
  const total = PICTURES.length * set.W;
  const tab = await browser.newPage({ viewport: { width: total, height: set.H }, deviceScaleFactor: 1 });
  await tab.setContent(page(stripHtml(set)), { waitUntil: 'load', timeout: 120000 });
  await tab.evaluate(() => document.fonts.ready);
  for (let i = 0; i < PICTURES.length; i++) {
    const file = path.join(OUT, `${set.name}-${String(i + 1).padStart(2, '0')}-${PICTURES[i].key}.jpg`);
    await tab.screenshot({ path: file, type: 'jpeg', quality: 90, clip: { x: i * set.W, y: 0, width: set.W, height: set.H } });
    console.log(`  ${path.relative(ROOT, file)}`);
  }
  if (SHEET) {
    fs.mkdirSync(SHEET, { recursive: true });
    await tab.screenshot({ path: path.join(SHEET, `${set.name}-strip.jpg`), type: 'jpeg', quality: 80 });
  }
  await tab.close();
}
if (!ONLY || ONLY === 'feature') {
  const tab = await browser.newPage({ viewport: { width: 1024, height: 500 } });
  await tab.setContent(page(featureHtml()), { waitUntil: 'load', timeout: 120000 });
  await tab.evaluate(() => document.fonts.ready);
  const feature = path.join(OUT, 'play-feature-graphic.jpg');
  await tab.screenshot({ path: feature, type: 'jpeg', quality: 92 });
  console.log(`  ${path.relative(ROOT, feature)}`);
}
await browser.close();
