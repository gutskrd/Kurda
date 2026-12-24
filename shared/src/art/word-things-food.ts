/** Word pictures of things to eat and drink (word-pictures.ts): fruit, vegetables and what stands on the table. */
import { VALLEY } from './valley.js';
import { BARK, CREAM, E, GLASS, GOLD, INK, LEAF, O, PAPER, RED, STEEL, WHITE, box, diamond, f, oval, poly, type Brush, type Draw, type Tone } from './word-brush.js';

const ORANGE: Tone = ['#ef9433', '#c56f1d', '#f8bd74'];
const BROWN: Tone = ['#9a5d33', '#6f3f1f', '#c98f5e'];
const CRUST: Tone = ['#e2a95c', '#b07a34', '#f6cf94'];
const STEAM = '#d3d8d6';

/** A leaf from its stalk at (x, y), `len` long and `w` wide, pointing `deg` degrees round from the right. */
function blade(b: Brush, x: number, y: number, len: number, w: number, deg: number, t: Tone = LEAF): void {
  b.group(`translate(${f(x)} ${f(y)}) rotate(${f(deg)})`, () => {
    b.fill(`M0.1 0C${f(len * 0.25)} ${f(-w)} ${f(len * 0.7)} ${f(-w)} ${f(len)} 0C${f(len * 0.7)} ${f(w)} ${f(len * 0.25)} ${f(w)} 0.1 0Z`, t[0]);
    b.fill(`M0.1 0H${f(len)}C${f(len * 0.7)} ${f(w)} ${f(len * 0.25)} ${f(w)} 0.1 0Z`, t[1]);
  });
}

/** Two or three curls of steam over something hot. */
const steam = (b: Brush, y: number, ...xs: readonly number[]): void =>
  b.line(xs.map((x) => `M${f(x)} ${f(y)}c-5 -6 5 -9 0 -16`).join(''), STEAM, 3);

/** A round plate seen from a little above. */
function plate(b: Brush, cy: number, rx: number, rim: string = VALLEY.gate): void {
  b.fill(E(60, cy + 3, rx, rx * 0.26), WHITE[1]);
  b.fill(E(60, cy, rx, rx * 0.26), WHITE[0]);
  b.line(E(60, cy, rx * 0.84, rx * 0.205), rim, 1.8);
}

/** A bowl from the front: its rim's ellipse at `y`, `r` wide, painted with a band of lozenges, and what it holds. */
function bowl(b: Brush, y: number, r: number, t: Tone, holds: string): void {
  const foot = y + r * 0.98;
  b.fill(box(60 - r * 0.42, foot - 5, r * 0.84, 7, 2), t[1]);
  b.form(`M${f(60 - r)} ${f(y)}H${f(60 + r)}C${f(60 + r)} ${f(y + r * 0.62)} ${f(60 + r * 0.6)} ${f(foot)} 60 ${f(foot)}C${f(60 - r * 0.6)} ${f(foot)} ${f(60 - r)} ${f(y + r * 0.62)} ${f(60 - r)} ${f(y)}Z`, t, 60 - r * 0.8, y, 0.94);
  b.fill([-0.62, -0.31, 0, 0.31, 0.62].map((k) => diamond(60 + r * k, y + r * 0.34, 4, 4.4)).join(''), CREAM);
  b.fill(E(60, y, r, r * 0.2), t[2]);
  b.fill(E(60, y + 0.6, r * 0.9, r * 0.155), holds);
}

export const FOOD = {
  pear: (b) => {
    const t: Tone = ['#c5cf58', '#98a236', '#e6eb9c'];
    b.ground(32);
    b.line('M60 28C59 20 62 14 67 10', BARK[0], 4.5);
    blade(b, 63, 20, 28, 9, -14);
    b.form('M60 24C71 24 76 34 78 46C81 58 92 66 92 82C92 97 78 104 60 104C42 104 28 97 28 82C28 66 39 58 42 46C44 34 49 24 60 24Z', t, 38, 34, 0.9);
    b.fill(oval(43, 77, 5, 11, 18) + oval(52, 40, 3, 7, 12), t[2]);
  },

  banana: (b) => {
    const t: Tone = ['#f3cf45', '#cfa229', '#fbe894'];
    b.ground(44);
    b.form('M38 20C54 40 78 48 102 48C108 48 110 56 105 61C78 72 44 60 28 28Z', t, 34, 22, 0.92);
    b.form('M26 24C24 58 44 88 84 96C91 98 95 92 92 87C66 76 48 54 42 22Z', t, 30, 30, 0.93);
    b.line('M34 30C36 56 54 78 84 91', t[2], 2);
    b.fill('M24 26L28 12L38 10L43 23Z', t[1]);
    b.fill(box(27, 7, 12, 7, 3) + O(88, 92, 3.4) + O(105, 54, 3.4), '#7a5a2a');
  },

  lemon: (b) => {
    const t: Tone = ['#f4d63f', '#cfa92a', '#fcef9f'];
    b.ground(44, 60, 102);
    blade(b, 24, 54, 26, 9, -58);
    b.form('M10 70C17 66 20 54 32 46C50 34 74 36 86 48C94 56 97 65 107 69C98 74 95 82 86 90C72 101 46 101 32 91C22 84 18 74 10 70Z', t, 22, 50, 0.92);
    b.fill(oval(42, 58, 10, 5, -30), t[2]);
    b.fill(O(60, 60, 1.4) + O(74, 66, 1.4) + O(54, 78, 1.4) + O(68, 84, 1.4) + O(40, 74, 1.4) + O(84, 74, 1.4), t[1]);
  },

  orange: (b) => {
    b.ground(46);
    blade(b, 50, 34, 28, 9, -20);
    b.form(O(48, 69, 35), ORANGE, 24, 46, 0.9);
    b.fill(O(49, 37, 2.6), '#6d8a3a');
    b.fill(oval(32, 57, 6, 10, 28), ORANGE[2]);
    b.fill(O(35, 78, 1.4) + O(48, 86, 1.4) + O(56, 74, 1.4) + O(46, 66, 1.4), ORANGE[1]);
    b.fill('M62 84A24 24 0 0 0 110 84Z', ORANGE[1]);
    b.fill('M64.5 84A21.5 21.5 0 0 0 107.5 84Z', '#fbe9c8');
    b.fill('M84.5 85.5L67 85.5A19 19 0 0 0 73 97Z' + 'M85.6 87L75 99A19 19 0 0 0 85 103Z' + 'M87 87L87.6 103A19 19 0 0 0 97.4 99Z' + 'M88 85.5L105.4 85.5A19 19 0 0 1 99.4 97Z', '#f6a648');
  },

  strawberry: (b) => {
    b.ground(26);
    b.line('M60 32C60 24 63 18 69 15', LEAF[1], 4);
    b.form('M60 105C44 99 26 78 26 58C26 44 38 36 50 40C56 42 64 42 70 40C82 36 94 44 94 58C94 78 76 99 60 105Z', RED, 34, 42, 0.92);
    const seeds: readonly (readonly [number, number])[] = [[42, 62], [56, 60], [70, 61], [83, 62], [48, 74], [62, 74], [76, 74], [54, 87], [68, 87], [36, 54]];
    b.fill(seeds.map(([x, y]) => E(x, y, 1.6, 2.5)).join(''), '#f8dc97');
    b.fill('M60 30C52 22 38 26 30 36C38 38 43 42 45 52C51 46 56 46 60 54C64 46 69 46 75 52C77 42 82 38 90 36C82 26 68 22 60 30Z', LEAF[1]);
    b.fill('M59 30C52 24 40 27 33 35C40 37 45 41 47 47C52 42 56 42 59 48Z', LEAF[0]);
  },

  cherry: (b) => {
    const t: Tone = ['#c9303a', '#97202b', '#ee8a86'];
    b.ground(42);
    b.line('M36 66C38 44 48 28 66 16M82 70C82 48 76 30 66 16', '#6d8a3a', 3.6);
    blade(b, 66, 17, 36, 11, 14);
    b.form(O(36, 82, 21), t, 24, 70, 0.9);
    b.form(O(82, 84, 20), t, 70, 72, 0.9);
    b.fill(oval(28, 75, 3.4, 6, 30) + oval(74, 77, 3.4, 6, 30), t[2]);
  },

  peach: (b) => {
    const t: Tone = ['#f6ae78', '#d6824f', '#fcd6b0'];
    b.ground(38);
    b.line('M60 40C60 32 62 26 66 22', BARK[0], 4.5);
    blade(b, 62, 33, 38, 11, -16);
    b.form('M58 40C78 28 102 40 102 68C102 90 82 104 60 104C38 104 18 90 18 68C18 40 40 28 58 40Z', t, 30, 44, 0.92);
    b.fill('M66 40C82 32 97 44 97 66C97 84 84 96 68 99C82 84 82 58 66 40Z', '#ea8a5e');
    b.line('M58 40C46 56 47 78 58 92', t[1], 2.6);
    b.fill(oval(34, 58, 5, 10, 24), t[2]);
  },

  apricot: (b) => {
    const t: Tone = ['#f2a93b', '#cb8021', '#fbd58b'];
    b.ground(46);
    blade(b, 40, 40, 30, 10, -24);
    b.form(O(42, 70, 30), t, 24, 50, 0.9);
    b.line('M44 41C34 54 34 78 44 96', t[1], 2.4);
    b.fill(oval(27, 62, 4, 9, 22), t[2]);
    b.fill(O(84, 80, 24), t[1]);
    b.fill(O(83.4, 79, 22), t[0]);
    b.fill(O(83.4, 79, 18.5), '#fbd07d');
    b.form(oval(83, 80, 8, 11, 24), BROWN, 77, 72, 0.86);
  },

  fig: (b) => {
    const t: Tone = ['#6b4556', '#4d2f3e', '#9c7384'];
    b.ground(46);
    b.form('M44 24C48 24 50 32 52 40C60 48 74 58 74 78C74 95 60 104 44 104C28 104 14 95 14 78C14 58 28 48 36 40C38 32 40 24 44 24Z', t, 24, 44, 0.92);
    b.line('M40 42C28 56 24 76 32 96M47 42C46 60 45 80 45 100M52 48C62 62 64 80 58 95', t[2], 1.6);
    b.fill(box(40, 18, 8, 9, 3), '#7f9a4a');
    b.fill(O(88, 81, 23), t[1]);
    b.fill(O(87.4, 80, 20.6), '#f3e3c4');
    b.fill(O(87.4, 80, 15.6), '#d56a5c');
    b.fill(oval(87.4, 80, 6, 7.5, 0), '#b84a48');
    let seeds = '';
    for (let i = 0; i < 10; i++) seeds += O(87.4 + Math.cos(i * 0.628) * 11, 80 + Math.sin(i * 0.628) * 11, 1.2);
    b.fill(seeds, '#fbe6a8');
  },

  melon: (b) => {
    const t: Tone = ['#e8c659', '#bd9433', '#f6e1a0'];
    b.ground(50);
    b.line('M92 40C98 34 102 34 106 28', '#7f9a4a', 5);
    b.form(oval(54, 64, 49, 33, -16), t, 22, 44, 0.93);
    b.line('M12 62C36 60 66 46 84 32M10 76C40 74 76 58 98 40M20 90C48 88 82 72 102 54M22 46C28 62 30 78 28 94M42 36C52 52 58 72 56 96M66 30C80 44 86 62 84 86', '#fbeec2', 1.8);
    b.fill('M46 78C58 108 100 108 116 74C98 88 66 90 46 78Z', t[1]);
    b.fill('M48 78C62 102 98 102 113 75C96 88 68 90 48 78Z', '#cfdc8a');
    b.fill('M50 78C66 97 96 97 111 76C95 87 70 89 50 78Z', '#fbeec6');
    b.fill(oval(70, 87, 3, 1.5, 12) + oval(80, 88.5, 3, 1.5, 0) + oval(90, 87.5, 3, 1.5, -12), '#dcb05a');
  },

  kiwi: (b) => {
    const t: Tone = ['#94703f', '#6c4e29', '#b99560'];
    b.ground(46);
    b.form(oval(42, 66, 33, 27, -18), t, 22, 48, 0.92);
    b.line('M24 58l3 -4M34 50l3 -4M46 46l3 -4M30 72l3 -4M42 64l3 -4M54 60l3 -4M38 84l3 -4M50 78l3 -4', t[2], 1.8);
    b.fill(O(82, 78, 25), t[1]);
    b.fill(O(81.4, 77, 22.6), '#7fb238');
    b.fill(O(81.4, 77, 17.5), '#98c752');
    b.fill(O(81.4, 77, 8), '#f1f2c8');
    let seeds = '';
    for (let i = 0; i < 14; i++) seeds += oval(81.4 + Math.cos(i * 0.4488) * 12, 77 + Math.sin(i * 0.4488) * 12, 2, 1.1, i * 25.7);
    b.fill(seeds, INK);
  },

  pineapple: (b) => {
    const t: Tone = ['#e5ab3c', '#b87d23', '#f5d184'];
    b.ground(30);
    for (const [deg, len] of [[-150, 30], [-30, 30], [-125, 36], [-55, 36], [-90, 42]] as const) blade(b, 60, 46, len, 7, deg);
    b.form('M60 40C78 40 88 54 88 72C88 92 78 105 60 105C42 105 32 92 32 72C32 54 42 40 60 40Z', t, 42, 50, 0.92);
    b.line('M36 58L74 102M34 74L62 104M46 45L86 88M62 41L88 70M84 58L46 102M86 74L58 104M74 45L34 88M58 41L32 70', t[1], 1.8);
    b.fill(oval(43, 60, 3, 7, 16), t[2]);
  },

  carrot: (b) => {
    b.ground(44);
    b.group('translate(0 9) rotate(30 60 62)', () => {
      blade(b, 30, 60, 30, 7, 156);
      blade(b, 30, 60, 30, 7, 206);
      blade(b, 30, 60, 34, 7, 181);
      b.form('M24 60C24 48 34 43 46 45C74 48 98 54 116 61C98 68 74 73 46 76C34 78 24 72 24 60Z', ORANGE, 30, 50, 0.93);
      b.line('M44 48V56M62 50V56M56 74V67M76 71V65M88 54V59', ORANGE[1], 2);
      b.line('M38 52C56 52 72 54 88 57', ORANGE[2], 2.4);
    });
  },

  garlic: (b) => {
    const t: Tone = ['#f4ede1', '#d3c4b2', '#ffffff'];
    b.ground(38);
    b.form('M54 14C58 11 64 12 65 16C65 28 65 36 70 42C86 50 99 62 97 80C95 98 78 104 60 104C42 104 25 98 23 80C21 62 34 50 50 42C55 34 55 24 54 14Z', t, 36, 46, 0.93);
    b.line('M57 38C38 54 36 84 50 101M63 38C82 54 84 84 70 101M60 40V100', '#c9a9a6', 2.2);
    b.fill(oval(33, 74, 3.6, 11, 14), t[2]);
    b.line('M54 104l-3 4M60 104v4M66 104l3 4', '#b99c78', 2);
  },

  pepper: (b) => {
    b.ground(46);
    b.line('M38 26C38 18 34 13 28 11', LEAF[1], 6);
    b.form('M24 38C24 26 34 22 44 24C54 26 57 34 60 44C66 64 84 82 108 88C104 98 86 101 68 95C42 86 24 62 24 38Z', RED, 32, 34, 0.93);
    b.fill('M22 36C22 24 32 19 42 21C52 22 58 28 58 36C52 34 49 38 47 43C44 37 38 37 35 43C32 37 27 34 22 36Z', LEAF[0]);
    b.line('M36 50C42 66 54 80 70 87', RED[2], 3);
  },

  cabbage: (b) => {
    const t: Tone = ['#a9cf7a', '#7ba552', '#d5ebb0'];
    b.ground(46);
    b.fill('M14 58C6 86 28 106 60 106C92 106 114 86 106 58C96 46 86 44 78 52H42C34 44 24 46 14 58Z', t[1]);
    b.form(O(60, 60, 38), t, 40, 38, 0.93);
    b.fill('M16 62C12 88 32 105 58 105C44 92 40 74 36 62C30 54 22 54 16 62Z', '#8fbc62');
    b.fill('M104 62C108 88 88 105 62 105C76 92 80 74 84 62C90 54 98 54 104 62Z', '#86b259');
    b.line('M56 102C40 92 30 78 25 64M64 102C80 92 90 78 95 64M40 86L27 82M80 86L93 82', t[2], 2);
    b.line('M60 96C58 74 60 48 66 30M60 74C52 64 46 54 44 42M61 62C68 56 76 50 80 42', t[2], 2.2);
  },

  aubergine: (b) => {
    const t: Tone = ['#5b3a49', '#3e2631', '#93707f'];
    b.ground(44);
    b.group('rotate(48 60 62)', () => {
      b.form('M60 24C72 24 76 36 78 50C81 64 90 72 90 88C90 104 77 114 60 114C43 114 30 104 30 88C30 72 39 64 42 50C44 36 48 24 60 24Z', t, 40, 40, 0.93);
      b.fill(oval(42, 84, 4, 13, 12) + oval(50, 54, 2.6, 7, 10), t[2]);
      b.fill('M60 14C74 14 80 22 81 36C74 33 70 36 68 44C64 38 56 38 52 44C50 36 46 33 39 36C40 22 46 14 60 14Z', LEAF[0]);
      b.fill(box(56, 2, 8, 15, 3), LEAF[1]);
    });
  },

  mushroom: (b) => {
    const t: Tone = ['#c98a58', '#9e6538', '#e6b98c'];
    b.ground(38);
    b.form('M48 58H72C70 76 72 90 78 101C74 106 46 106 42 101C48 90 50 76 48 58Z', PAPER, 48, 60, 0.92);
    b.fill('M22 62C30 72 90 72 98 62C98 56 22 56 22 62Z', PAPER[1]);
    b.form('M12 58C12 34 34 18 60 18C86 18 108 34 108 58C108 66 98 67 90 65C72 60 48 60 30 65C22 67 12 66 12 58Z', t, 34, 24, 0.93);
    b.fill(oval(38, 38, 9, 5, -24) + oval(62, 30, 6, 3.6, 0) + oval(82, 44, 7, 4.4, 20), t[2]);
  },

  date: (b) => {
    const t: Tone = ['#97562a', '#693718', '#cd9460'];
    b.ground(44);
    b.line('M66 14C62 24 46 32 40 46M66 14C64 28 62 34 62 46M66 14C70 26 82 32 86 48', GOLD[1], 3.6);
    b.form(oval(34, 72, 14, 27, 16), t, 26, 54, 0.92);
    b.form(oval(88, 74, 14, 27, -14), t, 80, 56, 0.92);
    b.form(oval(61, 74, 14.5, 28, 0), t, 53, 54, 0.92);
    b.fill(oval(28, 68, 2.8, 9, 16) + oval(55, 68, 2.8, 9, 0) + oval(80, 70, 2.8, 9, -14), t[2]);
    b.fill(oval(41, 47, 6, 3.6, 16) + E(61, 47, 6.4, 3.6) + oval(82, 48, 6, 3.6, -14), GOLD[0]);
  },

  almond: (b) => {
    const t: Tone = ['#b9753d', '#8a5025', '#dfab78'];
    const one = (): void => {
      b.form('M0 -32C14 -20 21 -4 19 11C17 25 9 31 0 31C-9 31 -17 25 -19 11C-21 -4 -14 -20 0 -32Z', t, -10, -16, 0.92);
      b.line('M0 -24V25M-5 -16C-10 -2 -10 10 -7 22M5 -16C10 -2 10 10 7 22', t[1], 1.6);
      b.fill(oval(-10, 0, 2, 8, 6), t[2]);
    };
    b.ground(46);
    b.group('translate(82 66) rotate(38)', one);
    b.group('translate(38 72) rotate(-20)', one);
  },

  mint: (b) => {
    const t: Tone = ['#63ad5e', '#3f8246', '#a4d79b'];
    b.ground(24);
    b.line('M60 106C61 78 59 50 60 26', t[1], 4);
    for (const [y, len, deg] of [[88, 40, -14], [66, 36, -22], [46, 28, -32]] as const) {
      blade(b, 60, y, len, len * 0.38, deg, t);
      blade(b, 60, y, len, len * 0.38, 180 - deg, t);
    }
    blade(b, 60, 34, 24, 8, -110, t);
    blade(b, 60, 34, 24, 8, -70, t);
    b.line('M60 88L88 81M60 88L32 81M60 66L84 56M60 66L36 56M60 46L77 35M60 46L43 35', t[2], 1.4);
  },

  rice: (b) => {
    b.ground(48);
    plate(b, 88, 52);
    b.fill('M20 86C22 56 40 36 60 36C80 36 98 56 100 86C88 96 32 96 20 86Z', WHITE[1]);
    b.fill('M22 84C25 56 42 38 59 38C74 38 88 52 92 82C80 91 34 92 22 84Z', WHITE[0]);
    b.fill('M42 46C50 34 70 34 78 46C74 54 68 50 62 56C56 50 48 54 42 46Z', '#f0b93c');
    const grains: readonly (readonly [number, number, number])[] = [[34, 70, 30], [44, 62, -20], [56, 68, 10], [70, 62, -34], [82, 72, 20], [40, 80, -10], [54, 82, 36], [68, 78, -18], [78, 84, 12], [28, 80, 40]];
    b.fill(grains.map(([x, y, d]) => oval(x, y, 3.4, 1.4, d)).join(''), '#cfc4b2');
    b.fill(oval(54, 42, 3.4, 1.4, 20) + oval(64, 44, 3.4, 1.4, -30) + oval(58, 48, 3.4, 1.4, 6), '#fbe0a0');
  },

  soup: (b) => {
    b.ground(40);
    steam(b, 40, 44, 60, 76);
    b.line('M82 52L104 22', STEEL[1], 5);
    bowl(b, 56, 46, [VALLEY.red, VALLEY.redDark, '#dc6b5c'], '#e59a45');
    b.fill(oval(44, 55, 3, 1.4, 20) + oval(58, 58, 3, 1.4, -16) + oval(70, 54, 3, 1.4, 12) + oval(54, 53, 2.4, 1.2, -30), LEAF[0]);
  },

  butter: (b) => {
    const t: Tone = ['#f7dc7c', '#dcb549', '#fdf0bb'];
    b.ground(50);
    b.fill(E(60, 92, 52, 12), WHITE[1]);
    b.fill(E(60, 89, 52, 12), WHITE[0]);
    b.fill(poly(24, 62, 78, 72, 78, 94, 24, 84), t[0]);
    b.fill(poly(78, 72, 98, 58, 98, 80, 78, 94), t[1]);
    b.fill(poly(24, 62, 46, 48, 98, 58, 78, 72), t[2]);
    b.fill(poly(14, 74, 20, 71, 20, 91, 14, 88), t[0]);
    b.fill(poly(6, 87, 14, 92, 30, 90, 20, 84), t[2]);
    b.line('M36 66V86M48 68V88', t[1], 1.6);
  },

  coffee: (b) => {
    b.ground(48);
    steam(b, 40, 48, 62);
    b.fill(E(56, 96, 46, 9), WHITE[1]);
    b.fill(E(56, 93.5, 46, 9), WHITE[0]);
    b.line('M82 58C98 56 98 78 78 80', WHITE[1], 6);
    b.form('M28 50H84C84 76 76 92 56 92C36 92 28 76 28 50Z', WHITE, 30, 52, 0.94);
    b.fill(E(56, 50, 28, 6.4), '#ffffff');
    b.fill(E(56, 50.4, 24.6, 4.8), '#5d3820');
    b.form(oval(92, 98, 9, 6, -24), ['#7a4a28', '#54301a', '#a87448'], 86, 94, 0.88);
    b.form(oval(106, 90, 8, 5.4, 30), ['#7a4a28', '#54301a', '#a87448'], 100, 86, 0.88);
    b.line('M85 101C90 100 93 97 99 95M100 86C104 90 108 91 112 94', '#3d2210', 1.6);
  },

  jam: (b) => {
    const t: Tone = ['#b72f3c', '#88202c', '#dc6a6c'];
    b.ground(34);
    b.fill(box(36, 32, 48, 14), t[1]);
    b.form('M34 42H86C92 48 94 54 94 62V96C94 102 90 105 84 105H36C30 105 26 102 26 96V62C26 54 28 48 34 42Z', t, 30, 48, 0.94);
    b.fill(oval(34, 74, 3, 18, 0), t[2]);
    b.fill(box(38, 62, 44, 28, 5), PAPER[0]);
    b.fill('M60 86C53 83 47 76 47 71C47 66 53 65 60 68C67 65 73 66 73 71C73 76 67 83 60 86Z', RED[0]);
    b.fill('M60 68L53 63L60 65L67 63Z', LEAF[0]);
    b.form('M26 40C22 30 26 20 34 17H86C94 20 98 30 94 40L84 36L76 42L68 36L60 42L52 36L44 42L36 36Z', [VALLEY.gate, VALLEY.gateDark, '#7fb4e2'], 34, 18, 0.94);
    b.line('M32 31H88', CREAM, 3.4);
  },

  chocolate: (b) => {
    const t: Tone = ['#7a4a2b', '#54301a', '#a06d47'];
    b.ground(42);
    b.group('rotate(-12 60 60)', () => {
      b.form(box(28, 12, 64, 60, 4), t, 30, 14, 0.96);
      const squares: string[] = [];
      for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) squares.push(box(32 + x * 14.6, 17 + y * 15, 12, 12, 2));
      b.fill(squares.join(''), t[2]);
      b.fill(poly(24, 56, 34, 50, 44, 57, 54, 50, 64, 57, 74, 50, 84, 57, 96, 50, 96, 64, 24, 64), STEEL[2]);
      b.form(box(24, 60, 72, 46, 4), RED, 26, 62, 0.95);
      b.fill(box(24, 76, 72, 13), CREAM);
      b.fill(diamond(36, 82.5, 5, 4.6) + diamond(52, 82.5, 5, 4.6) + diamond(68, 82.5, 5, 4.6) + diamond(84, 82.5, 5, 4.6), VALLEY.gate);
    });
  },

  icecream: (b) => {
    const pink: Tone = ['#f3a5a5', '#d67d80', '#fbd0cc'];
    b.ground(18, 60, 107);
    b.form('M38 62H82L62 106C61 108 59 108 58 106Z', CRUST, 44, 62, 0.92);
    b.line('M44 66L70 88M56 64L76 78M76 66L52 90M64 64L46 78', CRUST[1], 1.8);
    b.form(O(46, 48, 20), pink, 36, 36, 0.9);
    b.form(O(74, 48, 20), ['#f6e7c4', '#d9c292', '#fffaf0'], 64, 36, 0.9);
    b.form(O(60, 28, 19), ['#8c5a38', '#633b20', '#b88560'], 50, 18, 0.9);
    b.fill(E(60, 63, 27, 6), CRUST[2]);
    b.fill(oval(52, 20, 5, 3, -36) + oval(38, 42, 4, 6, 24), '#ffffff', ' fill-opacity="0.45"');
  },

  cake: (b) => {
    const cream: Tone = ['#fbeedd', '#e3cba6', '#fffaf2'];
    b.ground(48);
    b.fill(E(60, 99, 52, 8.5), STEEL[1]);
    b.fill(E(60, 97, 52, 8.5), STEEL[2]);
    b.form(box(20, 48, 80, 48, 7), CRUST, 24, 50, 0.95);
    b.fill(box(20, 68, 80, 8), RED[0]);
    b.fill('M20 54C20 46 38 42 60 42C82 42 100 46 100 54V64C100 70 91 70 90 64C89 60 82 60 81 66C80 74 70 74 69 66C68 60 60 60 59 66C58 73 48 73 47 65C46 60 39 60 38 65C37 71 20 71 20 62Z', cream[1]);
    b.fill('M20 53C20 46 38 42 60 42C82 42 100 46 100 53V60C100 66 91 66 90 60C89 57 82 57 81 62C80 70 70 70 69 62C68 57 60 57 59 62C58 69 48 69 47 61C46 57 39 57 38 61C37 67 20 67 20 58Z', cream[0]);
    b.fill(E(60, 52, 38, 8), cream[2]);
    b.fill(O(36, 46, 6) + O(60, 42, 6) + O(84, 46, 6), RED[0]);
    b.fill(O(34, 44, 1.7) + O(58, 40, 1.7) + O(82, 44, 1.7), RED[2]);
  },

  biscuit: (b) => {
    const t: Tone = ['#dca468', '#b07a40', '#f0c998'];
    b.ground(46);
    b.form(O(80, 74, 28), t, 66, 56, 0.93);
    b.form('M44 28C54 28 60 32 62 36C58 40 60 46 66 46C66 52 70 55 74 54C76 62 74 72 68 80C60 91 48 95 36 92C20 88 10 74 13 57C16 39 29 28 44 28Z', t, 28, 40, 0.94);
    b.fill(O(32, 48, 4.4) + O(50, 44, 3.8) + O(28, 66, 4) + O(46, 64, 4.8) + O(62, 68, 4) + O(44, 82, 4.2) + O(90, 62, 3.6) + O(96, 78, 4.2) + O(82, 90, 4), '#5d3820');
    b.fill(oval(24, 54, 2.6, 6, 26), t[2]);
  },

  pizza: (b) => {
    b.ground(30);
    b.form('M16 40C36 24 84 24 104 40L64 105C62 108 58 108 56 105Z', ['#f6cc5e', '#d79f36', '#fbe39b'], 40, 36, 0.93);
    b.form('M10 42C8 34 14 28 22 26C46 16 74 16 98 26C106 28 112 34 110 42C108 48 100 48 94 46C72 38 48 38 26 46C20 48 12 48 10 42Z', CRUST, 24, 26, 0.94);
    b.fill(O(44, 56, 8.5) + O(74, 54, 8.5) + O(60, 78, 8), RED[0]);
    b.fill(O(42, 53.6, 2) + O(72, 51.6, 2) + O(58, 75.6, 2), RED[2]);
    b.fill(oval(58, 60, 5, 2.4, 40) + oval(76, 68, 5, 2.4, -30) + oval(48, 72, 4.4, 2.2, -50) + oval(60, 94, 4, 2, 20), LEAF[0]);
  },

  salt: (b) => {
    b.ground(42);
    b.fill(E(88, 101, 22, 6), WHITE[1]);
    b.fill('M68 100C76 96 82 88 88 88C94 88 100 96 108 100C98 105 78 105 68 100Z', '#ffffff');
    b.fill('M30 42H70L78 98C78 102 75 105 71 105H29C25 105 22 102 22 98Z', GLASS[0]);
    b.fill('M27 62H73L78 98C78 102 75 105 71 105H29C25 105 22 102 22 98Z', '#ffffff');
    b.fill('M62 62H73L78 98C78 102 75 105 71 105H62C66 92 66 76 62 62Z', WHITE[1]);
    b.form('M28 42C28 24 36 16 50 16C64 16 72 24 72 42Z', STEEL, 36, 20, 0.92);
    b.fill(O(42, 25, 2) + O(50, 23, 2) + O(58, 25, 2) + O(46, 31, 2) + O(54, 31, 2), INK);
    b.fill(box(26, 38, 48, 7, 2), STEEL[1]);
    b.fill('M32 50H37L34 98H29Z', GLASS[1], ' fill-opacity="0.6"');
  },

  pasta: (b) => {
    b.ground(50);
    plate(b, 86, 54, VALLEY.red);
    b.fill('M22 84C20 62 38 48 60 48C82 48 100 62 98 84C86 94 34 94 22 84Z', '#d9a83c');
    b.line('M26 82C24 62 48 54 60 62M34 88C30 70 56 60 70 72M50 90C44 76 64 66 82 76M94 82C98 62 74 50 58 58M86 88C92 74 70 64 52 74M68 91C76 80 58 72 40 80M44 56C58 48 78 50 88 60', '#f7dc86', 4.4);
    b.fill('M38 58C42 44 78 42 84 58C86 66 74 64 70 70C64 66 58 72 52 67C46 68 36 66 38 58Z', RED[0]);
    b.fill('M48 52C54 48 64 47 70 50', RED[2]);
    blade(b, 58, 50, 20, 7, -34);
    blade(b, 60, 50, 18, 6, -140);
  },
} as const satisfies Readonly<Record<string, Draw>>;
