/**
 * Hevalo's logo on its own days: his portrait as it is, with something happening to his face. Each is drawn over the
 * portrait in a space 1000 wide that leans with him, up being his own up; his eyes, nose and mouth lie where the portrait
 * has them. The ground behind him is one flat colour and holds nothing else.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { withNeck } from './portrait.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPLASH = fs.readFileSync(path.join(ROOT, 'mobile', 'src', 'navigation', 'launch', 'splash.ts'), 'utf8');
const LEAN = -Number(/SPLASH_LEAN = ([\d.]+)/.exec(SPLASH)[1]);

const [INK, LINE] = ['#4E2623', '#3F1B1C'];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const place = (x, y, turn, s, inside) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${inside}</g>`;
const fill = (d, colour, more = '') => `<path d="${d}" fill="${colour}"${more}/>`;
const line = (d, w = 24, colour = LINE) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shade = (id, about, ...stops) =>
  `<linearGradient id="${id}" ${about}>${stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('')}</linearGradient>`;
const DOWN = 'x1="0" y1="0" x2="0" y2="1"';
const blur = (id, by) => `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${by}"/></filter>`;

const DEFS = [
  shade('lid', DOWN, [0, '#C6854C'], [0.6, '#D3954F'], [1, '#DDA558']),
  shade('fur', DOWN, [0, '#C98743'], [1, '#B3712F']),
  shade('cream', DOWN, [0, '#EBC27F'], [1, '#E2AE68']),
  shade('throat', DOWN, [0, '#4A1318'], [1, '#7A1F27']),
  shade('tongue', DOWN, [0, '#D94A5E'], [0.35, '#F2667A'], [1, '#F4788A']),
  // Where the let-down jaw comes out of his cheeks.
  shade('chin', 'gradientUnits="userSpaceOnUse" x1="0" y1="808" x2="0" y2="872"', [0, '#000'], [1, '#fff']),
  '<mask id="jaw"><rect x="0" y="700" width="1000" height="700" fill="url(#chin)"/></mask>',
  '<radialGradient id="puff" cx=".5" cy=".5" r=".62"><stop offset="0" stop-color="#DDA557"/><stop offset=".55" stop-color="#CD8D44"/>' +
    '<stop offset="1" stop-color="#B8712F"/></radialGradient>',
  blur('soft', 26),
  blur('soft2', 14),
].join('');

// ── his face ─────────────────────────────────────────────────────────────

const EYES = [350, 643];
/** An open eye looking to (dx, dy); a small `k` makes the pupil small with surprise. */
const eye = (i, dx = 0, dy = 0, k = 1) => {
  const [cx, x, y] = [EYES[i], EYES[i] + dx, 551 + dy];
  const white = `cx="${cx}" cy="550" rx="103" ry="119"`;
  return `<ellipse ${white} fill="#fff"/><clipPath id="eye${i}"><ellipse ${white}/></clipPath><g clip-path="url(#eye${i})">
<ellipse cx="${x}" cy="${y}" rx="${46 * k}" ry="${68 * k}" fill="${INK}"/><circle cx="${x - 20 * k}" cy="${y - 31 * k}" r="${22 * k}" fill="#fff"/></g>`;
};
const eyes = (dx, dy, k) => eye(0, dx, dy, k) + eye(1, -dx, dy, k);
const socket = (i) => `<ellipse cx="${EYES[i] + (i ? 2 : -7)}" cy="538" rx="124" ry="147" fill="url(#lid)"/>`;
/** Shut with joy, an arch; shut in sleep, a bowl with lashes; winking, a sideways point. */
const glad = (i) => socket(i) + line(`M${EYES[i] - 82},588 C${EYES[i] - 58},492 ${EYES[i] + 58},492 ${EYES[i] + 82},588`, 27);
const asleep = (i) => {
  const [s, c] = [i ? 1 : -1, EYES[i]];
  const lashes = `M${c + s * 66},584 L${c + s * 92},604 M${c + s * 30},602 L${c + s * 42},630`;
  return socket(i) + line(`M${c - 80},556 C${c - 50},616 ${c + 50},616 ${c + 80},556`, 25) + line(lashes, 15);
};
const wink = (i) => {
  const [s, c] = [i ? -1 : 1, EYES[i]];
  return socket(i) + line(`M${c - s * 74},494 L${c + s * 62},556 L${c - s * 74},614`, 27);
};

const NOSE = 'M498,705 C560,705 586,718 586,744 C586,786 546,822 498,822 C450,822 411,786 411,744 C411,718 436,705 498,705 Z';
/** His nose again, over a mouth that has covered its foot. */
const nose =
  fill(NOSE, '#4A2322') +
  fill('M498,705 C560,705 586,718 586,744 C586,752 585,758 583,764 C560,742 440,742 414,764 C412,758 411,752 411,744 C411,718 436,705 498,705 Z', '#5A2C2A') +
  '<ellipse cx="498" cy="728" rx="54" ry="14" fill="#8A5A54"/>';

/** The jaw let down by `d`, `w` times as wide as his mouth, with the mouth open in it and `inside` lying in the mouth. */
const open = (d, w = 1, { tongue = true, teeth = true, inside = '' } = {}) => {
  const [L, R, B] = [498 - 128 * w, 498 + 128 * w, 905 + d];
  const [l, r] = [Math.max(L - 62, 312), Math.min(R + 62, 684)];
  const jaw = `M${l},800 C${l + 4},900 ${L - 6},${B + 44} 498,${B + 44} C${R + 6},${B + 44} ${r - 4},900 ${r},800 Z`;
  const muzzle = `M${L - 16},838 C${L - 14},${B - 20} ${L + 40},${B + 22} 498,${B + 22} C${R - 40},${B + 22} ${R + 14},${B - 20} ${R + 16},838 Z`;
  const mouth =
    `M${L},838 C${L + 50},866 460,858 498,836 C536,858 ${R - 50},866 ${R},838 ` +
    `C${R + 4},${B - 40} ${R - 44},${B - 6} 498,${B - 6} C${L + 44},${B - 6} ${L - 4},${B - 40} ${L},838 Z`;
  const row =
    `M${L + 4},830 C${L + 50},872 460,864 498,842 C536,864 ${R - 50},872 ${R - 4},830 ` +
    `L${R - 14},872 C${R - 60},898 ${L + 60},898 ${L + 14},872 Z`;
  const lying = `<ellipse cx="498" cy="${B + 6}" rx="${92 * w}" ry="${56 + d * 0.16}" fill="#EE6478"/>${line(`M498,${B - 44} L498,${B}`, 8, '#D44A60')}`;
  return [
    `<g mask="url(#jaw)">${fill(jaw, 'url(#fur)')}</g>${fill(muzzle, 'url(#cream)')}<clipPath id="mouth"><path d="${mouth}"/></clipPath>`,
    `<g clip-path="url(#mouth)"><rect x="200" y="820" width="600" height="400" fill="url(#throat)"/>`,
    `${tongue ? lying : ''}${teeth ? fill(row, '#fff') : ''}${inside}</g>`,
    line(`M${L - 10},830 C${L + 40},866 460,858 498,836 C536,858 ${R - 40},866 ${R + 10},830`, 15),
  ].join('');
};

// ── what happens to him ──────────────────────────────────────────────────

/** The points of his antlers. */
const TIPS = [[180, 22], [297, 72], [395, 152], [820, 22], [703, 72], [605, 152]];
const FLAME = [
  ['M0,34 C-74,30 -92,-34 -66,-92 C-58,-74 -48,-68 -38,-66 C-50,-132 -8,-186 26,-222 C22,-180 44,-156 62,-128 C68,-138 70,-150 68,-164 C98,-122 108,-70 92,-22 C80,16 48,36 0,34 Z', '#E5432B'],
  ['M4,30 C-48,28 -62,-22 -44,-62 C-36,-48 -26,-44 -18,-44 C-26,-90 4,-128 28,-154 C28,-124 44,-104 56,-84 C62,-90 64,-98 64,-106 C82,-74 86,-36 74,-6 C64,20 40,32 4,30 Z', '#F98A2E'],
  ['M8,26 C-22,24 -32,-6 -20,-34 C-14,-26 -8,-24 -2,-24 C-4,-52 12,-74 28,-92 C28,-70 40,-56 46,-40 C56,-12 42,24 8,26 Z', '#FFDE8A'],
];
const flame = (x, y, s, turn, flip) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s * flip} ${s})">${FLAME.map(([d, colour]) => fill(d, colour)).join('')}</g>`;

const seed = (x, y, turn) =>
  place(
    x, y, turn, 1.02,
    fill('M0,-25 C15,-13 21,1 18,14 C14,27 -14,27 -18,14 C-21,1 -15,-13 0,-25 Z', '#D21F3C') + line('M-8,-4 C-12,4 -12,10 -9,15', 7, '#FF9BA6'),
  );
/** Four rows of pomegranate, each seed turned its own way. */
const SEEDS = [
  '<rect x="300" y="820" width="400" height="200" fill="#8C1027"/>',
  ...range(4).flatMap((r) => range(11).map((k) => seed(290 + (k + (r % 2) / 2) * 40, 846 + r * 38, ((k * 37 + r * 53) % 30) - 15))),
].join('');
const CHEEKS = [
  { d: 'M196,560 C150,640 104,700 116,790 C130,884 236,946 372,934 C440,900 420,700 330,600 Z', x: -22 },
  { d: 'M800,560 C846,640 892,700 880,790 C866,884 760,946 624,934 C556,900 576,700 666,600 Z', x: 22 },
];
const puffed = CHEEKS.map(
  ({ d, x }, i) =>
    `<mask id="puffed${i}"><path d="${d}" fill="#fff" filter="url(#soft)" transform="translate(${x} 14)"/></mask>` +
    `<g mask="url(#puffed${i})">${fill(d, 'url(#puff)')}</g>`,
).join('');
/** The pale spots on his cheeks, moved out with them. */
const SPOTS = [[196, 740, 19, 14, 40], [166, 800, 15, 12, 40], [232, 806, 16, 13, 40], [800, 740, 19, 14, -40], [830, 800, 15, 12, -40], [764, 806, 16, 13, -40]]
  .map(([x, y, a, b, r]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${r} ${x} ${y})" fill="#F0CB95"/>`)
  .join('');

/** Ê, as an outline, so that no typeface has to be there. */
const LETTER = 'M552 1077.4V1094H470.7V1077.4ZM474.8 940.4V1094H454.4V940.4ZM541.2 1006.5V1023H470.7V1006.5ZM550.9 940.4V957.1H470.7V940.4ZM507.8 898 534 926.8V927.9H517.7L501.9 910.1L486.2 927.9H470.2V926.7L496 898Z';
const TONGUE =
  fill('M392,868 C398,892 392,960 394,1010 C396,1088 440,1130 498,1130 C556,1130 600,1088 602,1010 C604,960 598,892 604,868 C566,886 430,886 392,868 Z', 'url(#tongue)') +
  fill('M392,868 C396,884 396,900 395,918 C440,936 556,936 601,918 C600,900 600,884 604,868 C566,886 430,886 392,868 Z', '#B93349', ' opacity=".45"') +
  fill(LETTER, '#fff', ' stroke="#fff" stroke-width="8"');

const [RED, WHITE, GREEN, SUN] = ['#E0313A', '#FFFDF6', '#2C9A4B', '#F7B21C'];
/** The flag, painted on a cheek by hand. */
const flag = (x, y, turn) => {
  const [w, h] = [146, 146 * 0.68];
  const r = h * 0.13;
  const band = (a, b, colour) => {
    const right = w / 2 - (b === h ? 8 : 1);
    const top = `M${-w / 2 + (a ? 3 : 7)},${a} C${-w * 0.2},${a - 5} ${w * 0.2},${a + 5} ${w / 2},${a}`;
    return fill(`${top} L${right},${b} C${w * 0.2},${b + 5} ${-w * 0.2},${b - 5} ${-w / 2 + 2},${b} Z`, colour);
  };
  const rays = range(21).map((i) => `<path transform="rotate(${(i * 360) / 21})" d="M-4,${-r} L0,${-r * 2.05} L4,${-r} Z" fill="${SUN}"/>`).join('');
  const bands = band(0, h / 3 + 1, RED) + band(h / 3, (2 * h) / 3 + 1, WHITE) + band((2 * h) / 3, h, GREEN);
  const sun = `<g transform="translate(0 ${h / 2})">${rays}<circle r="${r + 1}" fill="${SUN}"/></g>`;
  return `<g transform="translate(${x} ${y}) rotate(${turn}) translate(0 ${-h / 2})">${bands}${sun}</g>`;
};
/** The points of his antlers dipped in paint: x, y, turn, colour. */
const DIPPED = [[180, 74, 0, RED], [300, 118, 20, WHITE], [392, 192, 48, GREEN], [820, 74, 0, RED], [700, 118, -20, WHITE], [608, 192, -48, GREEN]]
  .map(([x, y, turn, colour]) => place(x, y, turn, 1, fill('M-62,-90 L62,-90 L62,2 C40,-10 22,12 0,4 C-22,-6 -40,10 -62,0 Z', colour)))
  .join('');
const PAINTED =
  [284, 713].map((x) => `<ellipse cx="${x}" cy="700" rx="66" ry="50" fill="#CB8F50" filter="url(#soft2)"/>`).join('') +
  flag(300, 750, 15) +
  flag(692, 750, -15);

const blossom = (x, y, s, turn) => {
  const petal = 'M0,-6 C-26,-14 -30,-46 -10,-56 L0,-48 L10,-56 C30,-46 26,-14 0,-6 Z';
  const petals = range(5).map((i) => `<path transform="rotate(${i * 72})" d="${petal}" fill="#fff"/>`).join('');
  const dots = range(5).map((i) => `<circle transform="rotate(${i * 72 + 36})" cy="-21" r="4.5" fill="#E3486A"/>`).join('');
  return place(x, y, turn, s, `${petals}<circle r="13" fill="#E3486A"/>${dots}`);
};
const leaf = (x, y, s, turn) => place(x, y, turn, s, fill('M0,0 C-22,-18 -20,-50 0,-70 C20,-50 22,-18 0,0 Z', '#3F9A4B'));
const IN_BLOSSOM = [
  ...[[150, 120, 1, -50], [330, 210, 0.9, 60], [860, 110, 1, 60], [660, 214, 0.9, -60], [236, 60, 0.8, 10], [764, 60, 0.8, -10]].map((at) => leaf(...at)),
  ...[[180, 34, 1.15, 10], [300, 84, 0.95, 40], [400, 160, 0.9, 0], [196, 176, 0.85, 20]].map((at) => blossom(...at)),
  ...[[820, 34, 1.15, 30], [700, 84, 0.95, 0], [600, 160, 0.9, 50], [804, 176, 0.85, 5]].map((at) => blossom(...at)),
].join('');
const both = (draw) => draw + `<g transform="scale(-1 1)">${draw}</g>`;
const BUTTERFLY = place(498, 742, -8, 0.92, [
  both(fill('M0,6 C34,-74 128,-104 134,-44 C138,-6 84,14 0,10 Z', '#F0702B')),
  both(fill('M0,8 C62,10 98,36 74,64 C52,86 14,52 0,14 Z', '#F98A2E')),
  ...[[-100, -50, 13], [100, -50, 13], [-62, 48, 9], [62, 48, 9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`),
  line('M0,-26 L0,44', 17),
  line('M-3,-26 C-8,-52 -22,-62 -34,-66 M3,-26 C8,-52 22,-62 34,-66', 7),
].join(''));

/** Snow on his head, on each point of his antlers and on his ears. */
const SNOW = [
  'M286,330 C300,262 372,238 420,250 C462,214 548,212 586,248 C640,236 704,268 716,330 C690,352 664,330 640,348 C606,374 584,340 548,356 C508,376 478,342 440,358 C402,374 384,336 350,350 C326,360 304,350 286,330 Z',
  'M126,44 C118,-22 172,-40 206,-22 C238,-8 238,34 226,58 C210,44 196,62 176,52 C160,44 144,58 126,44 Z',
  'M250,86 C244,36 284,26 316,38 C346,52 344,86 336,102 C318,90 306,106 288,96 C274,90 262,98 250,86 Z',
  'M352,168 C348,126 384,114 410,124 C438,136 442,166 434,182 C418,172 408,186 392,176 C376,168 364,180 352,168 Z',
  'M0,226 C60,184 180,216 226,268 C200,284 178,262 150,268 C112,270 100,244 66,250 C40,254 18,250 0,226 Z',
];
const SNOWED = SNOW.map((d, i) => {
  const cap = fill(d, '#fff');
  return i ? `${cap}<g transform="translate(1000 0) scale(-1 1)">${cap}</g>` : cap;
}).join('');
const GRIN = 'M412,836 C440,828 556,828 584,836 C606,842 606,884 584,890 C556,898 440,898 412,890 C390,884 390,842 412,836 Z';
/** His teeth chattering, his nose gone blue, and two icicles from it. */
const COLD = [
  fill('M384,826 C420,812 576,812 612,826 C628,870 600,916 498,916 C396,916 368,870 384,826 Z', 'url(#cream)'),
  `<clipPath id="grin"><path d="${GRIN}"/></clipPath><g clip-path="url(#grin)"><rect x="380" y="820" width="240" height="90" fill="#fff"/>`,
  line('M380,862 L402,870 L426,856 L450,870 L474,856 L498,870 L522,856 L546,870 L570,856 L594,870 L620,860', 9),
  ...range(7).map((i) => `<path d="M${426 + i * 24},820 L${426 + i * 24},910" stroke="${LINE}" stroke-width="5" opacity=".35"/>`),
  `</g>${line(GRIN, 13)}${fill(NOSE, '#5FA9D6')}<ellipse cx="498" cy="728" rx="54" ry="14" fill="#C4E6F6"/>`,
  ...[[446, 800, 58], [552, 798, 46]].map(([x, y, l]) => {
    const side = (way) => `${x + 12 * way},${y + l * 0.5} ${x + 4 * way},${y + l * 0.7}`;
    return fill(`M${x - 15},${y - 8} L${x + 15},${y - 8} C${side(1)} ${x},${y + l} C${x - 4},${y + l * 0.7} ${x - 12},${y + l * 0.5} ${x - 15},${y - 8} Z`, '#DDF3FC');
  }),
].join('');

const BUBBLE = [
  fill('M546,790 C566,790 580,800 590,812 L578,846 C566,832 552,820 540,812 Z', '#D9F1FA', ' opacity=".9"'),
  '<circle cx="676" cy="862" r="122" fill="#D9F1FA" opacity=".82"/><circle cx="676" cy="862" r="118" fill="none" stroke="#fff" stroke-width="10"/>',
  line('M604,822 C614,792 640,772 668,768', 20, '#fff'),
].join('');

const APPLE = [
  fill('M498,868 C540,842 626,850 640,930 C654,1010 596,1084 540,1078 C522,1076 514,1070 498,1070 C482,1070 474,1076 456,1078 C400,1084 342,1010 356,930 C370,850 456,842 498,868 Z', '#DB3440'),
  fill('M640,930 C654,1010 596,1084 540,1078 C522,1076 514,1070 498,1070 C482,1070 474,1076 456,1078 C440,1080 424,1074 410,1064 C520,1062 600,1010 616,868 C628,884 637,904 640,930 Z', '#B9242F'),
  '<ellipse cx="412" cy="918" rx="20" ry="36" transform="rotate(24 412 918)" fill="#F58A80"/>',
  fill('M340,842 C396,874 460,866 498,842 C536,866 600,874 656,842 L648,872 C606,902 548,900 522,888 L498,896 L474,888 C448,900 390,902 348,872 Z', '#fff'),
  line('M330,832 C396,870 460,862 498,838 C536,862 600,870 666,832', 15),
].join('');
const APPLE_LEAF = fill('M566,872 C600,812 668,806 704,836 C680,884 614,900 566,872 Z', '#4DA64F') + line('M572,870 C616,852 650,842 690,838', 7, '#2F7E3A');

/**
 * Each day's logo: the ground, where the middle of his face stands in a square of 1, how big his head is, how much of the
 * logo's lean he keeps, what lies behind him, what is painted onto him alone, and what lies over him. `up` turns a thing
 * that must stand upright whichever way he leans.
 */
export const MOODS = {
  // His antlers are the torches, and he is delighted about it.
  newroz: {
    ground: '#1F6F8B', face: [0.5, 0.665], r: 0.42, lean: 0.35,
    behind: (up) => TIPS.map(([x, y], i) => flame(x, y + 62, [1.02, 0.86, 0.78][i % 3], up, i > 2 ? -1 : 1)).join(''),
    over: open(70) + nose + eyes(22, -46),
  },
  // The longest night: caught with his cheeks and his grin full of pomegranate.
  yelda: {
    ground: '#D8475A', face: [0.5, 0.55], r: 0.49,
    behind: () => CHEEKS.map(({ d }) => fill(d, '#BE7836')).join(''),
    over: puffed + SPOTS + open(34, 1.16, { tongue: false, teeth: false, inside: SEEDS }) + nose + eye(0, 60, 4) + eye(1, 60, 4),
  },
  // "Ziman" is the tongue and the language.
  ziman: { ground: '#7CC46B', face: [0.45, 0.46], r: 0.49, lean: 0.8, over: open(24, 1.08, { tongue: false }) + nose + TONGUE + eye(0, 8, 4) + wink(1) },
  // A fan on Flag Day: the colours on his cheeks and on every point of his antlers.
  ala: { ground: '#4FB3E3', face: [0.515, 0.615], r: 0.44, lean: 0.7, painted: DIPPED + PAINTED, over: open(74, 1.04) + nose + glad(0) + glad(1) },
  // The first warm day: his antlers are in blossom and somebody has landed on his nose.
  behar: { ground: '#F6A9B8', face: [0.51, 0.62], r: 0.44, lean: 0.7, over: eyes(54, 40) + IN_BLOSSOM + BUTTERFLY },
  // First snow: it has all landed on him.
  berf: { ground: '#7DC4E8', face: [0.525, 0.61], r: 0.44, lean: 0.75, over: eyes(28, 0, 0.62) + COLD + SNOWED },
  // Fast asleep, a bubble at his nose.
  xew: { ground: '#4A78B5', face: [0.48, 0.56], r: 0.5, over: asleep(0) + asleep(1) + BUBBLE },
  // A whole apple at once: he has bitten off a big one.
  sev: { ground: '#BFE08A', face: [0.47, 0.49], r: 0.49, lean: 0.8, over: open(96, 1.2, { tongue: false, teeth: false }) + APPLE + nose + APPLE_LEAF + eyes(46, 52) },
};

/** The portrait with its edge drawn in, since a strange ground shows the half-clear rim that the logo's green hides. */
async function crisp() {
  const portrait = await withNeck();
  const { data, info } = await sharp(portrait.png).raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) data[i] = Math.max(0, Math.min(255, (data[i] - 120) * 2));
  return { ...portrait, png: await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer() };
}
let drawnOnce;

/** One day's Hevalo on a clear ground, as an SVG whose square of 1024 has `room` more on every side. */
export async function moodSvg(name, room = 0) {
  drawnOnce ??= crisp();
  const { png, width, height, pad } = await drawnOnce;
  const { face, r, lean = 1, behind, painted, over } = MOODS[name];
  const turn = LEAN * lean;
  const him = `<image href="data:image/png;base64,${png.toString('base64')}" x="${-pad}" y="0" width="${width}" height="${height}"/>`;
  // The portrait is 738 pixels wide.
  const own = (inside) => (inside ? `<g transform="scale(.738)">${inside}</g>` : '');
  const onlyHim = painted ? `<mask id="him" style="mask-type:alpha">${him}</mask><g mask="url(#him)">${own(painted)}</g>` : '';
  const move = `translate(${face[0] * 1024} ${face[1] * 1024}) rotate(${turn}) scale(${(r * 1024) / 385}) translate(-369 -443)`;
  const side = 1024 + 2 * room;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="${-room} ${-room} ${side} ${side}"><defs>${DEFS}</defs>
<g transform="${move}">${own(behind?.(-turn))}${him}${onlyHim}${own(over)}</g></svg>`;
}
