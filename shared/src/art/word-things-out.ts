/** Word pictures of what is met outside (word-pictures.ts): plants, the way through town, and animals. */
import { VALLEY } from './valley.js';
import { BARK, BLUE, CREAM, E, GOLD, GRASS, INK, LEAF, O, RED, STEEL, STONE, WATER, WHITE, WOOD, box, oval, poly, type Draw, type Tone } from './word-brush.js';

const IRON: Tone = ['#565b66', '#3b3f49', '#868c98'];
const WINE: Tone = [VALLEY.red, VALLEY.redDark, '#dc6b5c'];
const NEEDLE: Tone = ['#4c8059', '#356145', '#79a985'];

/** An animal's eye with a point of light in it. */
const eye = (x: number, y: number, r = 2.4): readonly [string, string] => [O(x, y, r), O(x - r * 0.3, y - r * 0.35, r * 0.34)];

export const OUTSIDE = {
  grass: (b) => {
    b.ground(48);
    const tuft: readonly (readonly [number, number, number])[] = [[22, 8, 60], [32, 26, 42], [42, 34, 26], [52, 46, 16], [62, 66, 10], [72, 84, 20], [82, 92, 34], [90, 104, 50], [96, 112, 66]];
    b.fill(tuft.map(([x, tip, top]) => `M${x - 5} 104C${x - 4} ${top + 46} ${tip} ${top + 26} ${tip} ${top}C${tip + 5} ${top + 30} ${x + 5} ${top + 52} ${x + 6} 104Z`).join(''), LEAF[1]);
    const front: readonly (readonly [number, number, number])[] = [[28, 16, 56], [38, 40, 44], [50, 38, 50], [60, 58, 34], [70, 78, 48], [80, 74, 42], [90, 102, 62]];
    b.fill(front.map(([x, tip, top]) => `M${x - 5} 104C${x - 4} ${top + 40} ${tip} ${top + 24} ${tip} ${top}C${tip + 5} ${top + 28} ${x + 5} ${top + 46} ${x + 6} 104Z`).join(''), LEAF[0]);
    b.line('M30 100C28 84 24 72 18 64M60 100C60 74 60 60 59 46M80 100C80 78 78 66 76 54', LEAF[2], 1.8);
  },

  branch: (b) => {
    b.ground(46);
    b.group('matrix(0.84 -0.27 0.27 0.84 -9 32)', () => {
      b.line('M8 76C36 74 62 68 110 58', BARK[1], 9);
      b.line('M8 74.6C36 72.6 62 66.6 108 57', BARK[0], 6);
      b.line('M44 72C50 58 56 48 66 40M72 66C80 76 88 82 98 86', BARK[0], 4.4);
      for (const [x, y, d] of [[66, 40, -40], [56, 50, -110], [98, 86, 30], [86, 78, 88], [110, 58, -10], [94, 62, -76], [34, 72, -96]] as const) {
        b.group(`translate(${x} ${y}) rotate(${d})`, () => {
          b.fill('M0.1 0C6 -9 17 -9 24 0C17 9 6 9 0.1 0Z', LEAF[0]);
          b.fill('M0.1 0H24C17 9 6 9 0.1 0Z', LEAF[1]);
        });
      }
    });
  },

  sunflower: (b) => {
    b.ground(26);
    b.line('M60 64C62 80 60 92 60 105', LEAF[1], 5.4);
    b.form('M60 92C70 76 86 74 96 80C90 94 74 100 60 92Z', LEAF, 66, 80, 0.88);
    b.form('M60 98C50 84 36 84 26 90C34 102 48 106 60 98Z', LEAF, 34, 88, 0.88);
    let back = '';
    let front = '';
    for (let i = 0; i < 14; i++) {
      const a = i * 0.4488;
      back += oval(60 + Math.cos(a + 0.22) * 27, 42 + Math.sin(a + 0.22) * 27, 10, 4.6, i * 25.71 + 12.9);
      front += oval(60 + Math.cos(a) * 25, 42 + Math.sin(a) * 25, 10, 4.6, i * 25.71);
    }
    b.fill(back, GOLD[1]);
    b.fill(front, '#f5c13c');
    b.form(O(60, 42, 18), ['#7a4a2b', '#54301a', '#a06d47'], 52, 34, 0.92);
    let seeds = O(60, 42, 1.6);
    for (let i = 1; i < 15; i++) seeds += O(60 + Math.cos(i * 2.4) * 3.7 * Math.sqrt(i), 42 + Math.sin(i * 2.4) * 3.7 * Math.sqrt(i), 1.3);
    b.fill(seeds, '#d9a45c');
  },

  road: (b) => {
    b.ground(56, 60, 106);
    b.fill('M4 106C8 74 32 58 60 56C88 58 112 74 116 106Z', GRASS[0]);
    b.fill('M60 56C88 58 112 74 116 106H88C90 88 80 66 60 56Z', GRASS[1]);
    b.fill('M22 106C40 92 76 90 72 78C70 70 50 70 56 58H64C62 66 88 66 90 78C92 92 78 98 78 106Z', IRON[0]);
    b.line('M50 104C60 98 82 92 81 80C80 72 60 70 60 60', CREAM, 2.2, ' stroke-dasharray="5 6"');
    b.line('M24 76V60M100 84V66', WOOD[1], 3.4);
    b.fill(poly(12, 50, 30, 50, 36, 56, 30, 62, 12, 62), WINE[0]);
    b.fill(O(100, 58, 9), VALLEY.gate);
    b.line('M96 58H104M101 55L104 58L101 61', '#ffffff', 2);
  },

  bridge: (b) => {
    b.ground(56, 60, 104);
    b.fill('M2 92H118C116 102 104 107 60 107C16 107 4 102 2 92Z', WATER[0]);
    b.line('M14 98H34M50 102H72M84 97H102', WATER[2], 2);
    b.fill('M4 92V62C26 60 38 34 60 34C82 34 94 60 116 62V92H98C98 72 82 60 60 60C38 60 22 72 22 92Z', STONE[1]);
    b.fill('M4 90V58C26 56 38 30 60 30C82 30 94 56 116 58V66C94 64 82 40 60 40C38 40 26 64 4 66Z', STONE[2]);
    b.fill('M4 66C26 64 38 40 60 40C82 40 94 64 116 66V90H100C99 70 82 57 60 57C38 57 21 70 20 90H4Z', STONE[0]);
    b.line('M20 90C21 70 38 57 60 57C82 57 99 70 100 90', STONE[1], 4);
    b.line('M60 41V54M48 45L51 57M72 45L69 57M37 55L42 64M83 55L78 64M10 78H18M102 78H110M8 72V84', STONE[1], 1.8);
  },

  wall: (b) => {
    const t: Tone = ['#d58f64', '#a9683f', '#ecb58f'];
    b.ground(54);
    b.fill(box(6, 26, 108, 78, 2), '#e9d9bd');
    const bricks: string[] = [];
    const lit: string[] = [];
    for (let row = 0; row < 6; row++) {
      const y = 28.4 + row * 12.6;
      const cells: readonly (readonly [number, number])[] = row % 2 ? [[8, 11], [21, 24], [47, 24], [73, 24], [99, 13]] : [[8, 24], [34, 24], [60, 24], [86, 26]];
      cells.forEach(([x, w], i) => ((row * 3 + i) % 4 === 0 ? lit : bricks).push(box(x, y, w, 10.4)));
    }
    b.fill(bricks.join(''), t[0]);
    b.fill(lit.join(''), t[1]);
    b.fill(box(2, 20, 116, 8, 2), STONE[2]);
    b.fill('M96 28C94 44 108 48 102 62C98 70 108 74 106 84C114 78 114 66 112 56C116 46 114 36 114 28Z', LEAF[0]);
    b.fill(oval(100, 44, 5, 3.4, 30) + oval(104, 66, 5, 3.4, -30) + oval(108, 80, 5, 3.4, 40) + oval(98, 32, 5, 3.4, 10), LEAF[1]);
  },

  pine: (b) => {
    b.ground(34);
    b.form(box(53, 86, 14, 19, 2), BARK, 54, 88, 0.88);
    b.form('M60 46C70 62 84 78 98 86C88 94 76 90 60 94C44 90 32 94 22 86C36 78 50 62 60 46Z', NEEDLE, 44, 66, 0.94);
    b.form('M60 26C68 40 80 54 90 62C82 70 72 66 60 70C48 66 38 70 30 62C40 54 52 40 60 26Z', NEEDLE, 46, 44, 0.94);
    b.form('M60 6C66 18 76 32 84 40C76 46 68 43 60 46C52 43 44 46 36 40C44 32 54 18 60 6Z', NEEDLE, 50, 22, 0.93);
    b.line('M46 38C50 33 54 27 57 21M40 60C46 55 50 50 53 46M34 84C42 79 47 74 51 70', NEEDLE[2], 2.4);
  },

  daffodil: (b) => {
    b.ground(28);
    b.line('M60 50C62 70 60 90 60 105', LEAF[1], 4.6);
    b.form('M58 104C44 92 34 74 30 54C42 66 54 82 60 104Z', LEAF, 36, 66, 0.9);
    b.form('M62 104C70 88 82 74 94 66C90 82 78 98 62 104Z', LEAF, 82, 78, 0.88);
    let petals = '';
    for (let i = 0; i < 6; i++) petals += oval(60 + Math.cos(i * 1.047 + 0.52) * 19, 38 + Math.sin(i * 1.047 + 0.52) * 19, 14, 8.6, i * 60 + 30);
    b.cut(petals, ['#fffaf0', '#dccfb0', '#ffffff'], 1.6, 1.6);
    b.form(O(60, 38, 13), ['#f3b02f', '#cf8519', '#fbd57e'], 53, 32, 0.9);
    b.fill(O(60.6, 38.6, 7.4), '#d98a1c');
    b.fill(O(58, 36, 1.4) + O(63, 37, 1.4) + O(60, 41, 1.4), '#fde6a6');
  },

  butterfly: (b) => {
    const t: Tone = ['#ee8f3a', '#c56a1e', '#f9c388'];
    b.form('M58 54C50 26 28 14 14 20C4 26 10 50 26 58C36 62 50 62 58 58Z', t, 26, 26, 0.93);
    b.form('M62 54C70 26 92 14 106 20C116 26 110 50 94 58C84 62 70 62 62 58Z', t, 78, 26, 0.93);
    b.form('M58 60C40 58 22 70 24 86C28 100 50 98 58 70Z', t, 34, 72, 0.92);
    b.form('M62 60C80 58 98 70 96 86C92 100 70 98 62 70Z', t, 74, 72, 0.92);
    b.fill(O(28, 36, 6) + O(92, 36, 6) + O(39, 80, 5) + O(81, 80, 5), CREAM);
    b.fill(O(14, 28, 2.4) + O(20, 46, 2.4) + O(106, 28, 2.4) + O(100, 46, 2.4) + O(30, 90, 2.2) + O(90, 90, 2.2), INK);
    b.line('M59 44C56 32 50 26 44 26M61 44C64 32 70 26 76 26', INK, 2);
    b.fill(oval(60, 64, 4.6, 22, 0) + O(60, 43, 5) + O(43.4, 26, 2.4) + O(76.6, 26, 2.4), INK);
  },

  ant: (b) => {
    const t: Tone = ['#7a3f2a', '#512517', '#ab6a4e'];
    b.ground(48);
    b.line('M54 74L40 60L30 100M60 76L58 100L50 104M66 74L82 62L88 102M58 72L46 90L42 104M66 76L74 90L72 104', t[1], 3.6);
    b.line('M96 52C98 40 104 34 112 34M92 50C90 38 94 30 100 26', t[1], 2.6);
    b.form(oval(28, 68, 22, 16, -10), t, 18, 58, 0.9);
    b.form(E(60, 70, 13, 10), t, 54, 64, 0.88);
    b.form(oval(90, 62, 15, 13, 12), t, 84, 54, 0.9);
    const [dark, light] = eye(95, 58, 3);
    b.fill(dark, INK);
    b.fill(light, '#ffffff');
    b.fill(oval(20, 60, 7, 3, -24), t[2]);
  },

  bee: (b) => {
    b.ground(34, 60, 106);
    b.form(oval(50, 30, 13, 22, -24), ['#e6f1f5', '#bcd3dd', '#ffffff'], 42, 18, 0.92);
    b.form(oval(72, 30, 12, 21, 18), ['#e6f1f5', '#bcd3dd', '#ffffff'], 66, 18, 0.92);
    b.form('M14 66C16 48 36 42 56 42C80 42 98 52 100 68C100 84 82 92 58 92C36 92 16 84 14 66Z', ['#f2b93a', '#cb8a1f', '#fbdc8f'], 36, 48, 0.93);
    b.fill('M34 46C28 58 28 76 36 88C40 90 44 91 48 91C40 76 40 58 48 43C42 43 38 44 34 46Z' + 'M60 42C54 58 54 76 60 92C66 92 70 91 74 90C68 76 68 58 74 45C70 43 66 42 60 42Z', INK);
    b.fill(O(96, 67, 14), INK);
    b.fill(O(100, 64, 4), '#ffffff');
    b.fill(O(101, 64.6, 2.4), INK);
    b.line('M96 54C98 46 104 42 110 44M102 56C106 50 112 50 116 53', INK, 2.4);
    b.line('M50 91V98M62 92V99M74 90V97', INK, 2.6);
  },

  snail: (b) => {
    const body: Tone = ['#d9b98a', '#b08d5c', '#efdab4'];
    const shell: Tone = ['#c47a48', '#955329', '#e4a87c'];
    b.ground(52);
    b.line('M96 58L92 38M104 58L108 38', body[1], 3.4);
    b.fill(O(92, 36, 3.6) + O(108, 36, 3.6), INK);
    b.form('M6 102C10 94 30 92 50 92C74 92 84 86 88 72C90 58 96 54 102 54C112 54 114 64 112 74C108 94 96 104 78 104H10C6 104 5 104 6 102Z', body, 88, 66, 0.95);
    b.form(O(50, 62, 36), shell, 32, 44, 0.94);
    b.line('M50 66C46 62 52 56 57 60C64 66 56 78 46 76C32 74 30 54 44 47C60 40 78 54 72 74C70 82 64 88 56 91', shell[1], 4.6);
    b.line('M24 52C28 42 36 36 46 34', shell[2], 3);
    b.line('M101 80C104 81 107 80 109 78', body[1], 2);
  },

  duck: (b) => {
    const t: Tone = ['#f8f3e6', '#d6cbb4', '#ffffff'];
    b.ground(46);
    b.line('M46 90V102M62 90V102M40 103H52M56 103H68', '#d97a24', 4);
    b.form('M12 62C10 50 20 52 28 56C40 58 54 58 66 56C68 48 68 42 66 34C66 20 78 12 90 14C102 16 108 28 102 40C96 50 96 58 96 66C94 84 76 94 54 94C30 94 14 82 12 62Z', t, 40, 50, 0.94);
    b.form('M30 66C44 62 62 64 74 70C68 84 40 88 30 66Z', [t[1], '#b9ac92', t[0]], 40, 66, 0.9);
    b.form('M100 28C108 28 116 32 118 36C114 42 104 42 98 40Z', ['#ee9434', '#c46d1c', '#f9c281'], 102, 30, 0.86);
    const [dark, light] = eye(89, 27, 3);
    b.fill(dark, INK);
    b.fill(light, '#ffffff');
    b.fill('M67 48C76 54 88 54 97 48L96 56C86 60 76 60 67 55Z', '#4f8a6e');
  },

  pigeon: (b) => {
    const t: Tone = ['#9fa9b6', '#747f8e', '#c9d0d9'];
    b.ground(44);
    b.line('M54 88V102M66 88V102M48 103H60M60 103H72', '#d9695a', 3.6);
    b.form('M4 82C16 72 26 64 34 54C42 42 56 38 68 38C68 30 70 18 82 16C94 14 100 24 98 34C96 42 96 52 94 62C90 82 74 92 56 90C42 88 32 84 22 84Z', t, 52, 40, 0.94);
    b.fill('M69 38C78 44 90 42 97 38C97 48 96 54 94 62C86 60 74 52 69 38Z', '#5f9c86');
    b.fill('M69 38C78 44 90 42 97 38L96.6 44C88 48 78 48 71 44Z', '#7fb8a2');
    b.form('M14 82C26 74 34 58 50 54C62 52 72 58 74 66C66 80 40 84 14 82Z', [t[2], '#a7b0bc', '#e4e8ed'], 48, 58, 0.93);
    b.line('M36 78C42 74 46 68 48 62M48 78C54 74 58 68 60 62', '#565f6c', 4);
    b.fill(poly(97, 24, 108, 29, 97, 31), '#4c505a');
    b.fill(O(88, 25, 4), '#f0a04a');
    b.fill(O(88.4, 25, 2.2), INK);
  },

  rabbit: (b) => {
    const t: Tone = ['#c9a27c', '#a07a56', '#e6cbae'];
    b.ground(46);
    b.fill(O(16, 82, 9), WHITE[0]);
    b.form('M74 46C66 32 64 12 70 6C78 4 84 22 84 40Z', t, 72, 14, 0.9);
    b.form('M86 42C86 26 92 10 99 8C105 12 102 32 95 46Z', t, 94, 16, 0.9);
    b.line('M74 16C74 26 76 34 79 40M97 18C95 28 93 34 91 40', '#eeb0a0', 3.4);
    b.form('M14 80C14 60 34 50 54 54C62 56 68 54 72 50C74 40 86 36 96 42C108 48 108 62 98 68C94 72 90 72 88 74C90 84 88 94 84 102H30C20 100 14 92 14 80Z', t, 44, 58, 0.95);
    b.form('M26 88C26 74 42 68 54 74C64 80 64 94 54 102H34C28 98 26 94 26 88Z', t, 36, 76, 0.92);
    b.fill(oval(44, 101, 15, 4, 0) + oval(80, 101, 9, 4, 0), t[2]);
    const [dark, light] = eye(92, 51, 3);
    b.fill(dark, INK);
    b.fill(light, '#ffffff');
    b.fill(oval(104, 56, 2.8, 2.2, 20), '#c9685e');
    b.line('M98 62L108 64M98 60L109 60', t[1], 1.2);
  },

  tortoise: (b) => {
    const skin: Tone = ['#9fae5e', '#76853c', '#c6d28e'];
    const shell: Tone = ['#8d6a3c', '#654825', '#b9935e'];
    b.ground(52);
    b.form('M92 72C94 58 104 52 112 58C118 64 116 74 106 78C100 82 94 84 88 86Z', skin, 100, 60, 0.92);
    b.form(box(22, 84, 18, 20, 7), skin, 24, 86, 0.9);
    b.form(box(72, 84, 18, 20, 7), skin, 74, 86, 0.9);
    b.fill('M14 86L4 92L16 94Z', skin[1]);
    b.form('M10 86C10 56 30 36 56 36C82 36 102 56 102 86C102 92 98 94 92 94H20C14 94 10 92 10 86Z', shell, 34, 44, 0.94);
    b.fill(poly(44, 46, 66, 46, 74, 62, 56, 74, 38, 62) + poly(36, 49, 31, 62, 47, 76, 42, 84, 18, 84, 20, 66) + poly(75, 48, 81, 62, 65, 76, 69, 84, 93, 84, 90, 64), shell[2]);
    b.fill(box(8, 84, 96, 8, 4), shell[1]);
    const [dark, light] = eye(108, 63, 2.6);
    b.fill(dark, INK);
    b.fill(light, '#ffffff');
    b.line('M106 72C109 73 112 72 114 70', skin[1], 1.8);
  },

  rooster: (b) => {
    const t: Tone = ['#d98a3a', '#a9611d', '#f2b877'];
    b.ground(40);
    b.fill('M34 66C14 66 2 48 8 26C16 34 20 36 24 30C22 22 28 14 36 14C32 30 44 44 52 54Z', NEEDLE[1]);
    b.fill('M36 64C20 60 12 46 14 32C22 42 28 42 32 36C32 46 42 54 50 58Z', NEEDLE[0]);
    b.line('M52 88V102M64 88V102M46 103H58M58 103H71', '#e0a12e', 3.8);
    b.form('M28 62C38 70 52 66 60 54C66 44 68 34 74 26C80 20 92 22 94 32C96 42 94 54 90 64C86 82 72 92 56 90C38 88 28 78 28 62Z', t, 60, 40, 0.94);
    b.form('M38 66C50 74 64 70 72 62C74 76 60 84 50 80C44 78 40 74 38 66Z', WINE, 52, 68, 0.9);
    b.fill('M74 26C70 16 76 10 80 16C80 6 88 6 88 14C94 8 100 14 94 26C88 22 80 22 74 26Z' + 'M94 38C102 38 102 52 95 54C90 50 90 42 94 38Z', RED[0]);
    b.fill(poly(95, 28, 107, 34, 95, 37), GOLD[0]);
    const [dark, light] = eye(86, 30, 2.6);
    b.fill(dark, INK);
    b.fill(light, '#ffffff');
  },

  motorbike: (b) => {
    b.ground(54);
    for (const x of [24, 96]) {
      b.line(O(x, 84, 16), INK, 8);
      b.fill(O(x, 84, 5), STEEL[1]);
      b.line(`M${x - 11} 84H${x + 11}M${x} 73V95M${x - 8} 76L${x + 8} 92M${x + 8} 76L${x - 8} 92`, STEEL[1], 1.4);
    }
    b.line('M24 84L44 62M96 84L80 40', IRON[0], 5);
    b.line('M80 42L68 36M74 34L84 32', IRON[1], 4.4);
    b.form(box(42, 66, 34, 24, 6), IRON, 44, 68, 0.92);
    b.line('M44 74H72M44 81H72', IRON[2], 2.2);
    b.line('M62 90H22', STEEL[1], 6);
    b.form('M46 60C48 48 60 42 78 46C84 50 84 60 78 66H52C48 66 46 64 46 60Z', WINE, 56, 48, 0.93);
    b.form('M12 58C12 50 22 48 30 50C38 54 46 54 50 58C50 64 46 66 40 66H22C16 66 12 64 12 58Z', ['#6b4428', '#472a16', '#9b6c48'], 20, 52, 0.92);
    b.fill(O(88, 48, 7), STEEL[1]);
    b.fill(O(89.6, 48, 5), '#fbeec0');
  },

  truck: (b) => {
    b.ground(56);
    b.form(box(4, 28, 68, 56, 4), GOLD, 8, 30, 0.96);
    b.line('M16 34V78M27 34V78M38 34V78M49 34V78M60 34V78', GOLD[1], 2);
    b.form('M74 42H94C98 42 100 44 102 48L114 66C116 68 116 70 116 74V84H74Z', BLUE, 78, 44, 0.95);
    b.fill('M82 49H93C95 49 96 50 97 52L105 65H82Z', '#d8eef8');
    b.fill(box(2, 82, 114, 8, 2), IRON[1]);
    b.fill(box(110, 74, 6, 6, 2), '#fbeec0');
    b.fill(O(24, 92, 12.5) + O(48, 92, 12.5) + O(96, 92, 12.5), INK);
    b.fill(O(24, 92, 5.4) + O(48, 92, 5.4) + O(96, 92, 5.4), STEEL[0]);
  },

  boat: (b) => {
    b.ground(56, 60, 104);
    b.fill('M2 88C14 82 24 92 36 88C48 82 58 92 70 88C82 82 92 92 104 88C110 86 114 86 118 88C114 102 96 108 60 108C24 108 6 102 2 88Z', WATER[1]);
    b.line('M84 38L44 98', WOOD[1], 4);
    b.fill(oval(40, 101, 4.6, 9, 34), WOOD[2]);
    b.form('M6 62C24 70 96 70 114 58C112 80 100 96 86 96H34C18 96 8 80 6 62Z', WINE, 30, 68, 0.94);
    b.fill('M6 62C24 70 96 70 114 58L113.4 65C94 77 26 77 7 69Z', CREAM);
    b.fill('M16 64C36 56 84 55 104 61C86 68 36 69 16 64Z', WOOD[1]);
    b.fill(box(38, 58, 10, 8, 1) + box(70, 57, 10, 9, 1), WOOD[2]);
    b.line('M4 94C16 88 26 98 38 94C50 88 60 98 72 94C84 88 94 98 106 94C110 92 113 92 116 93', WATER[0], 4);
    b.line('M20 102H40M66 103H90', WATER[2], 2);
  },

  sand: (b) => {
    const t: Tone = ['#e9cc8d', '#c5a35d', '#f8e6bb'];
    b.ground(56);
    b.form('M4 104C16 78 32 50 50 46C66 44 86 76 116 104Z', t, 34, 64, 0.95);
    b.fill([[34, 80], [48, 66], [60, 82], [44, 94], [72, 92], [28, 96], [86, 98], [54, 54], [66, 70]].map(([x, y]) => O(x!, y!, 1.5)).join(''), t[1]);
    b.fill(oval(40, 66, 9, 3.4, -50), t[2]);
    b.group('rotate(28 86 56)', () => {
      b.line('M86 10V44', WOOD[1], 5);
      b.fill(box(78, 6, 16, 7, 3), WINE[0]);
      b.form('M74 42H98V66C98 76 92 80 86 84C80 80 74 76 74 66Z', WINE, 78, 44, 0.92);
    });
    b.fill('M62 82C70 72 87 73 95 88C86 97 68 94 62 82Z', t[0]);
  },
} as const satisfies Readonly<Record<string, Draw>>;
