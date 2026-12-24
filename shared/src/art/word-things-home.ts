/** Word pictures of things in a house (word-pictures.ts): the kitchen's, the rooms', and what hangs by the door. */
import { VALLEY } from './valley.js';
import {
  BLUE, CLAY, COPPER, CREAM, E, GLASS, GOLD, INK, LAMP, LEAF, O, PAPER, RED, STEEL, STRAW, WHITE, WOOD, box, diamond, oval, poly, type Draw, type Tone,
} from './word-brush.js';

const WINE: Tone = [VALLEY.red, VALLEY.redDark, '#dc6b5c'];
const IRON: Tone = ['#565b66', '#3b3f49', '#868c98'];
const GREEN: Tone = ['#4f8f72', '#36694f', '#8abf9f'];

/** A row of lozenges along a line: the band a kilim, a glove or a pot wears. */
const lozenges = (y: number, from: number, to: number, count: number, rx: number, ry: number): string =>
  Array.from({ length: count }, (_, i) => diamond(from + ((to - from) * i) / (count - 1), y, rx, ry)).join('');

export const HOME = {
  fork: (b) => {
    b.ground(30);
    b.group('translate(2 5) rotate(35 60 58)', () => {
      b.form('M44 8C46 6 49 7 49 10V30H53V9C53 6 58 6 58 9V30H62V9C62 6 67 6 67 9V30H71V10C71 7 74 6 76 8V34C76 44 70 49 64 51L63.5 84C67 90 67 100 60 104C53 100 53 90 56.5 84L56 51C50 49 44 44 44 34Z', STEEL, 48, 20, 0.94);
    });
  },

  plate: (b) => {
    b.ground(48);
    b.form(O(60, 58, 47), WHITE, 36, 30, 0.95);
    b.line(O(58, 56, 38), VALLEY.gate, 3);
    b.fill(Array.from({ length: 12 }, (_, i) => diamond(58 + Math.cos(i * 0.5236) * 33, 56 + Math.sin(i * 0.5236) * 33, 3, 3)).join(''), VALLEY.red);
    b.fill(O(58, 56, 26), WHITE[1]);
    b.fill(O(59, 57, 24.4), '#ffffff');
  },

  bowl: (b) => {
    b.ground(40);
    b.fill(box(40, 95, 40, 9, 3), BLUE[1]);
    b.form('M12 46H108C108 78 88 98 60 98C32 98 12 78 12 46Z', BLUE, 24, 46, 0.94);
    b.fill('M14 58H106C105 63 104 67 102 71H18C16 67 15 63 14 58Z', CREAM);
    b.fill(lozenges(64.5, 26, 94, 6, 5, 5), WINE[0]);
    b.fill(E(60, 46, 48, 10), BLUE[2]);
    b.fill(E(60, 47, 42, 7.6), BLUE[1]);
  },

  pot: (b) => {
    b.ground(46);
    b.line('M22 60H10V72H20M98 60H110V72H100', COPPER[1], 6);
    b.form('M20 48H100V88C100 98 92 104 82 104H38C28 104 20 98 20 88Z', COPPER, 24, 50, 0.95);
    b.fill(oval(30, 74, 3, 16, 0), COPPER[2]);
    b.form('M16 46C18 32 36 26 60 26C84 26 102 32 104 46C104 50 101 51 98 51H22C19 51 16 50 16 46Z', COPPER, 32, 28, 0.93);
    b.fill(box(16, 46, 88, 6, 3), COPPER[1]);
    b.form(O(60, 21, 7), WOOD, 56, 17, 0.84);
  },

  pan: (b) => {
    b.ground(48);
    b.group('rotate(-24 50 64)', () => {
      b.form(box(82, 57, 40, 12, 6), WOOD, 84, 58, 0.93);
      b.fill(O(114, 63, 2.6), WOOD[1]);
    });
    b.form(O(48, 66, 38), IRON, 28, 44, 0.95);
    b.fill(O(48, 66, 30), IRON[1]);
    b.fill('M28 62C28 48 42 46 52 48C66 48 72 58 68 70C66 82 54 86 44 82C32 82 26 74 28 62Z', '#ffffff');
    b.form(O(48, 65, 10), ['#f6b933', '#d9951f', '#fbd87e'], 42, 58, 0.88);
  },

  tray: (b) => {
    b.ground(52);
    b.form(E(60, 70, 54, 30), COPPER, 40, 48, 0.96);
    b.fill(E(60, 69, 46, 24), COPPER[1]);
    b.fill(E(60, 71, 45, 23), '#dc8f50');
    b.line(E(60, 71, 34, 16.5), COPPER[2], 1.8);
    b.fill(Array.from({ length: 8 }, (_, i) => diamond(60 + Math.cos(i * 0.785) * 23, 71 + Math.sin(i * 0.785) * 11, 4, 2.6)).join('') + diamond(60, 71, 7, 4.4), COPPER[2]);
    b.line('M6 64C0 60 0 74 7 77M114 64C120 60 120 74 113 77', COPPER[1], 4);
  },

  bottle: (b) => {
    const t: Tone = ['#6fb08a', '#4a8565', '#a9d6b9'];
    b.ground(26);
    b.form('M50 24H70V42C70 50 82 54 82 66V96C82 102 78 105 73 105H47C42 105 38 102 38 96V66C38 54 50 50 50 42Z', t, 42, 40, 0.93);
    b.fill(box(38, 70, 44, 22), PAPER[0]);
    b.fill(lozenges(81, 46, 74, 4, 4, 5.4), GOLD[0]);
    b.fill(oval(45, 62, 2.6, 6, 20) + box(53, 28, 3, 14, 1.5), t[2]);
    b.fill(box(48, 20, 24, 6, 3), t[1]);
    b.form(box(51, 8, 18, 14, 3), WOOD, 52, 9, 0.88);
  },

  fridge: (b) => {
    const t: Tone = ['#a9cfcf', '#7daaab', '#d3e8e6'];
    b.ground(34);
    b.fill(box(34, 100, 10, 6, 2) + box(76, 100, 10, 6, 2), IRON[1]);
    b.form(box(28, 8, 64, 94, 10), t, 30, 10, 0.96);
    b.line('M29 42H88', t[1], 2.6);
    b.line('M36 22V34M36 50V70', STEEL[2], 4.4);
    b.fill(box(58, 52, 16, 13, 2), PAPER[0]);
    b.fill('M66 62C63 60 61 58 61 56C61 54 64 54 66 55.4C68 54 71 54 71 56C71 58 69 60 66 62Z', RED[0]);
    b.fill(O(66, 52, 1.8), GOLD[0]);
  },

  teaglass: (b) => {
    b.ground(42);
    b.fill(E(60, 97, 42, 9), WHITE[1]);
    b.fill(E(60, 94, 42, 9), WHITE[0]);
    b.line(E(60, 94, 34, 6.6), VALLEY.red, 1.8);
    b.fill('M40 20H80C80 38 70 44 70 56C70 68 82 70 80 84C79 92 72 95 60 95C48 95 41 92 40 84C38 70 50 68 50 56C50 44 40 38 40 20Z', GLASS[0]);
    b.fill('M41.5 32H78.5C76 42 70 46 70 56C70 68 82 70 80 82C79 90 72 93 60 93C48 93 41 90 40 82C38 70 50 68 50 56C50 46 44 42 41.5 32Z', '#b8482a');
    b.fill('M66 32H78.5C76 42 70 46 70 56C70 68 82 70 80 82C79 90 72 93 64 93C74 84 66 72 64 58C64 48 66 40 66 32Z', '#93351d');
    b.fill(E(60, 32, 18.4, 3), '#dc7a4c');
    b.line(E(60, 20, 20, 3.4), GLASS[1], 2);
    b.fill(oval(48, 78, 2.6, 6, 14) + oval(47, 34, 1.6, 6, -14), '#ffffff', ' fill-opacity="0.7"');
  },

  stove: (b) => {
    b.ground(38);
    b.fill(box(72, 4, 14, 38, 2), IRON[1]);
    b.fill(box(72, 4, 8, 38, 2), IRON[0]);
    b.line('M36 94L30 104M84 94L90 104', IRON[1], 6);
    b.form(box(26, 40, 68, 58, 8), IRON, 28, 42, 0.95);
    b.fill(box(20, 36, 80, 9, 4), IRON[2]);
    b.fill(box(38, 54, 44, 30, 6), IRON[1]);
    b.glow('M46 82C42 72 50 70 50 62C56 66 56 72 58 72C62 68 60 62 64 58C72 66 78 74 73 82Z', VALLEY.fire);
    b.glow('M54 82C52 76 58 74 60 70C64 74 68 78 66 82Z', VALLEY.fireCore);
    b.fill(box(48, 88, 24, 4, 2), IRON[2]);
  },

  samovar: (b) => {
    b.ground(34);
    b.fill(box(40, 96, 40, 9, 3), GOLD[1]);
    b.fill('M50 82H70L74 98H46Z', GOLD[1]);
    b.line('M30 46C14 44 14 66 32 64M90 46C106 44 106 66 88 64', GOLD[1], 5);
    b.form('M34 36H86C92 50 88 70 74 86H46C32 70 28 50 34 36Z', GOLD, 40, 38, 0.93);
    b.fill(oval(42, 54, 3.6, 13, 8), GOLD[2]);
    b.fill(box(30, 32, 60, 7, 3), GOLD[1]);
    b.form('M42 32C42 24 50 20 60 20C70 20 78 24 78 32Z', GOLD, 46, 22, 0.9);
    b.line('M50 16L40 8M71 9C80 8 80 18 71 17', WINE[1], 3.6);
    b.form('M48 16C46 8 52 6 60 6C68 6 74 8 72 16C70 22 50 22 48 16Z', WINE, 52, 8, 0.88);
    b.fill(O(60, 4.6, 2.6), WINE[1]);
    b.line('M60 74V84M54 74H66', IRON[0], 4);
    b.fill(lozenges(58, 52, 74, 3, 4.4, 5.4), WINE[0]);
  },

  sieve: (b) => {
    b.ground(48);
    b.fill('M12 56H108V72C108 92 86 105 60 105C34 105 12 92 12 72Z', WOOD[1]);
    b.fill('M12 56H90V98C82 103 72 105 60 105C34 105 12 92 12 72Z', WOOD[0]);
    b.fill(E(60, 56, 48, 31), WOOD[2]);
    b.fill(E(60, 57, 42, 26), '#e9dcc0');
    b.line('M24 46H96M19 54H101M19 62H101M25 70H95M36 78H84M36 36V78M48 32V82M60 31V83M72 32V82M84 36V78M24 44V70M96 44V70M40 38H80', '#bfa87f', 1.4);
  },

  rollingpin: (b) => {
    b.ground(48);
    b.fill('M14 98C30 88 80 84 106 92C112 98 100 104 60 105C30 105 8 104 14 98Z', PAPER[0]);
    b.group('rotate(-24 60 60)', () => {
      b.form(box(4, 54, 22, 11, 5.5), WINE, 6, 55, 0.9);
      b.form(box(94, 54, 22, 11, 5.5), WINE, 96, 55, 0.9);
      b.form(box(20, 45, 80, 29, 8), WOOD, 24, 47, 0.94);
      b.line('M30 52H84', WOOD[2], 3);
    });
  },

  lamp: (b) => {
    b.ground(30);
    b.fill(E(60, 100, 24, 6), COPPER[1]);
    b.fill(E(60, 98, 24, 6), COPPER[0]);
    b.form('M54 60H66V74C76 78 76 92 66 98H54C44 92 44 78 54 74Z', BLUE, 50, 72, 0.9);
    b.lit('M38 16H82L98 62C74 68 46 68 22 62Z', '#f6d58a', LAMP);
    b.shade('M66 16H82L98 62C88 65 80 66 72 66C76 50 72 30 66 16Z', 0.12);
    b.fill('M25 53L22 62C46 68 74 68 98 62L95 53C72 59 48 59 25 53Z', WINE[0]);
    b.line('M39 17H81', WINE[0], 4);
  },

  candle: (b) => {
    b.ground(34);
    b.fill(E(58, 98, 34, 7.6), GOLD[1]);
    b.fill(E(58, 95.6, 34, 7.6), GOLD[0]);
    b.line('M90 94C102 88 104 78 94 78', GOLD[1], 4.4);
    b.form('M44 48C48 44 72 44 74 48V94C70 98 48 98 44 94Z', PAPER, 46, 50, 0.92);
    b.fill('M44 48C48 44 72 44 74 48V54C70 60 68 54 66 58C64 66 60 66 58 58C55 54 50 60 44 56Z', '#fffaf0');
    b.line('M59 48V40', INK, 2.6);
    b.glow('M59 10C68 22 72 28 70 36C68 43 64 45 59 45C54 45 50 43 48 36C46 28 52 22 59 10Z', VALLEY.fire);
    b.glow('M59 24C63 30 65 33 64 38C63 42 61 43 59 43C57 43 55 42 54 38C53 33 55 30 59 24Z', VALLEY.fireCore);
  },

  carpet: (b) => {
    b.ground(54, 60, 101);
    b.line('M8 92l-4 5M16 92l-4 5M24 92l-4 5M96 92l4 5M104 92l4 5M112 92l4 5M34 92l-3 5M46 92l-2 5M74 92l2 5M86 92l3 5M60 92v5', CREAM, 2.4);
    b.fill(poly(26, 34, 94, 34, 114, 92, 6, 92), WINE[1]);
    b.fill(poly(27, 34, 93, 34, 112, 89, 8, 89), WINE[0]);
    b.fill(poly(33, 40, 87, 40, 101, 82, 19, 82), VALLEY.indigo);
    b.fill(poly(36, 43, 84, 43, 96, 79, 24, 79), CREAM);
    b.fill(poly(60, 45, 86, 61, 60, 77, 34, 61), WINE[0]);
    b.fill(poly(60, 51, 75, 61, 60, 71, 45, 61), GOLD[0]);
    b.fill(poly(60, 56, 67, 61, 60, 66, 53, 61), VALLEY.indigo);
    b.fill(diamond(38, 49, 4, 3) + diamond(82, 49, 4, 3) + diamond(32, 73, 5, 3.6) + diamond(88, 73, 5, 3.6), VALLEY.gate);
    b.line('M30 30l-1 4M40 30v4M50 30v4M60 30v4M70 30v4M80 30v4M90 30l1 4', CREAM, 2);
  },

  curtain: (b) => {
    const t: Tone = ['#d98a63', '#b3643f', '#f0b795'];
    b.ground(50, 60, 106);
    b.fill(box(30, 20, 60, 72, 3), WHITE[0]);
    b.lit(box(35, 25, 50, 62, 2), '#c4e4f1', LAMP);
    b.fill(box(58, 25, 4, 62) + box(35, 54, 50, 4), WHITE[0]);
    b.form('M10 18H46C46 44 40 60 26 70C32 80 34 92 34 104H10Z', t, 12, 20, 0.95);
    b.form('M110 18H74C74 44 80 60 94 70C88 80 86 92 86 104H110Z', t, 78, 20, 0.95);
    b.line('M20 22C20 44 18 58 16 68M32 22C32 42 28 56 22 66M100 22C100 44 102 58 104 68M88 22C88 42 92 56 98 66M18 78V100M26 78V100M102 78V100M94 78V100', t[1], 2);
    b.fill(box(8, 67, 20, 6, 3) + box(92, 67, 20, 6, 3), GOLD[0]);
    b.line('M6 15H114', WOOD[1], 5);
    b.fill(O(6, 15, 4.6) + O(114, 15, 4.6), WOOD[0]);
  },

  broom: (b) => {
    b.ground(36, 54);
    b.group('rotate(16 60 60)', () => {
      b.line('M60 4V56', WOOD[1], 7);
      b.line('M59 4V56', WOOD[0], 4.6);
      b.form('M50 54H70C78 70 86 88 90 106H30C34 88 42 70 50 54Z', STRAW, 46, 56, 0.93);
      b.line('M54 62L42 102M58 62L54 104M62 62L66 104M66 62L78 102', STRAW[1], 2);
      b.fill('M48 58H72L76 67H44Z', WINE[0]);
    });
  },

  soap: (b) => {
    const t: Tone = ['#f0c3b4', '#d29a88', '#fbe0d6'];
    b.ground(46);
    b.fill('M12 82H108C108 96 96 104 84 104H36C24 104 12 96 12 82Z', BLUE[1]);
    b.fill('M12 82H100C98 94 88 100 78 100H36C24 100 12 94 12 82Z', BLUE[0]);
    b.form(box(24, 54, 72, 32, 14), t, 28, 56, 0.93);
    b.line(box(38, 62, 40, 14, 7), t[1], 2);
    b.fill(E(60, 82, 48, 5), BLUE[2]);
    b.fill(O(34, 52, 11) + O(50, 44, 9) + O(24, 42, 6), '#ffffff');
    b.fill(O(37, 54, 8) + O(52, 46, 6) + O(25.6, 43.4, 4), '#d8edf5');
    b.fill(O(74, 28, 7) + O(88, 42, 4.4), '#ffffff');
    b.fill(O(75.6, 29.6, 5) + O(89, 43, 3), '#d8edf5');
  },

  stairs: (b) => {
    const t: Tone = ['#d9c7a6', '#ab9671', '#f1e5cc'];
    b.ground(52);
    const steps = [0, 1, 2, 3, 4];
    b.fill(steps.map((i) => poly(10 + i * 18, 88 - i * 17, 28 + i * 18, 88 - i * 17, 28 + i * 18, 104, 10 + i * 18, 104)).join(''), t[0]);
    b.fill(steps.map((i) => poly(10 + i * 18, 88 - i * 17, 28 + i * 18, 88 - i * 17, 32 + i * 18, 82 - i * 17, 14 + i * 18, 82 - i * 17)).join(''), t[2]);
    b.fill(steps.slice(0, 4).map((i) => poly(28 + i * 18, 88 - i * 17, 32 + i * 18, 82 - i * 17, 32 + i * 18, 71 - i * 17, 28 + i * 18, 71 - i * 17)).join('') + poly(100, 20, 106, 14, 106, 98, 100, 104), t[1]);
  },

  vase: (b) => {
    const t: Tone = CLAY;
    b.ground(30);
    b.line('M56 52C54 38 46 30 38 24M60 52C60 36 60 24 62 16M64 52C66 40 76 34 86 30', LEAF[1], 3.4);
    b.fill(oval(46, 44, 9, 4, 40) + oval(76, 44, 9, 4, -34), LEAF[0]);
    for (const [x, y, c] of [[36, 22, RED[0]], [62, 14, VALLEY.gold], [87, 29, '#f2a5a0']] as const) {
      let petals = '';
      for (let i = 0; i < 6; i++) petals += O(x + Math.cos(i * 1.047) * 7, y + Math.sin(i * 1.047) * 7, 4.8);
      b.fill(petals, c);
      b.fill(O(x, y, 4.4), CREAM);
    }
    b.form('M48 50H72C70 58 74 60 80 68C90 82 82 104 60 104C38 104 30 82 40 68C46 60 50 58 48 50Z', t, 44, 56, 0.92);
    b.fill('M35 82H85C85 86 84 89 82 92H38C36 89 35 86 35 82Z', CREAM);
    b.fill(lozenges(87, 43, 77, 5, 3.6, 4), VALLEY.indigo);
    b.fill(box(45, 47, 30, 6, 3), t[2]);
  },

  sofa: (b) => {
    b.ground(54);
    b.fill(box(18, 92, 8, 12, 2) + box(94, 92, 8, 12, 2), WOOD[1]);
    b.form(box(18, 32, 84, 46, 12), GREEN, 22, 34, 0.95);
    b.line('M60 38V64', GREEN[1], 2.4);
    b.form(box(20, 62, 80, 22, 6), GREEN, 24, 63, 0.95);
    b.line('M60 64V82', GREEN[1], 2.4);
    b.form(box(6, 50, 20, 44, 9), GREEN, 8, 52, 0.92);
    b.form(box(94, 50, 20, 44, 9), GREEN, 96, 52, 0.92);
    b.fill(box(24, 82, 72, 12, 3), GREEN[1]);
    b.group('rotate(12 80 54)', () => {
      b.form(box(68, 42, 24, 24, 5), WINE, 70, 44, 0.93);
      b.fill(diamond(80, 54, 7, 7), GOLD[0]);
    });
  },

  padlock: (b) => {
    b.ground(36);
    b.line('M40 54V36C40 10 80 10 80 36V54', STEEL[1], 11);
    b.line('M39 54V36C39 11 79 11 79 36', STEEL[0], 6.4);
    b.form(box(24, 50, 72, 54, 10), GOLD, 28, 52, 0.94);
    b.fill(box(32, 57, 40, 4, 2), GOLD[2]);
    b.fill(O(60, 73, 7) + poly(57, 76, 54, 92, 66, 92, 63, 76), VALLEY.indigo);
  },

  lantern: (b) => {
    b.ground(32);
    b.line('M36 34C28 4 92 4 84 34', IRON[1], 4);
    b.form('M46 26H74L80 38H40Z', WINE, 48, 27, 0.9);
    b.fill(box(52, 18, 16, 9, 3), WINE[1]);
    b.fill('M42 40H78C88 52 88 72 78 84H42C32 72 32 52 42 40Z', GLASS[0]);
    b.glow('M60 48C67 58 72 64 69 73C67 79 64 81 60 81C56 81 53 79 51 73C48 64 53 58 60 48Z', VALLEY.fire);
    b.glow('M60 62C64 67 65 70 64 74C63 78 62 79 60 79C58 79 57 78 56 74C55 70 56 67 60 62Z', VALLEY.fireCore);
    b.line('M36 40C28 54 28 70 36 84M84 40C92 54 92 70 84 84', WINE[1], 4);
    b.fill(oval(43, 58, 2.4, 9, 8), '#ffffff', ' fill-opacity="0.8"');
    b.form('M36 82H84L92 98C92 103 88 105 84 105H36C32 105 28 103 28 98Z', WINE, 40, 83, 0.92);
  },

  bucket: (b) => {
    b.ground(34);
    b.line('M24 42C24 6 96 6 96 42', IRON[0], 4);
    b.form('M22 42H98L88 98C87 102 84 105 80 105H40C36 105 33 102 32 98Z', STEEL, 28, 44, 0.94);
    b.line('M27 62C46 68 74 68 93 62M30 82C48 88 72 88 90 82', STEEL[1], 2.6);
    b.fill(E(60, 42, 39, 9), STEEL[2]);
    b.fill(E(60, 43.4, 34, 6.8), '#5aaee0');
    b.fill(oval(52, 42, 12, 1.8, 0), '#cdeaf6');
    b.fill(O(24, 43, 4) + O(96, 43, 4), IRON[1]);
  },

  brush: (b) => {
    b.ground(44);
    b.group('rotate(-20 60 64)', () => {
      b.fill(box(38, 68, 74, 22, 3), STRAW[1]);
      b.line('M44 72V90M51 72V91M58 72V90M65 72V91M72 72V90M79 72V91M86 72V90M93 72V91M100 72V90M107 72V90', STRAW[2], 4);
      b.form('M2 56C2 48 12 48 22 50C32 52 36 50 44 50H106C114 50 118 56 118 62C118 68 114 72 106 72H42C34 72 30 66 20 65C10 64 2 64 2 56Z', WOOD, 20, 50, 0.95);
      b.fill(O(11, 56.6, 2.8), WOOD[1]);
      b.line('M46 56H102', WOOD[2], 2.6);
    });
  },

  cupboard: (b) => {
    b.ground(44);
    b.fill(box(24, 96, 10, 9, 2) + box(86, 96, 10, 9, 2), WOOD[1]);
    b.form(box(18, 16, 84, 84, 4), WOOD, 20, 18, 0.96);
    b.fill(box(13, 10, 94, 9, 3), WOOD[2]);
    b.line(box(25, 27, 31, 62, 2) + box(63, 27, 31, 62, 2), WOOD[1], 2.4);
    b.fill(diamond(40.5, 46, 9, 12) + diamond(78.5, 46, 9, 12), GOLD[0]);
    b.fill(diamond(40.5, 46, 4, 5.6) + diamond(78.5, 46, 4, 5.6), WINE[0]);
    b.fill(O(52, 64, 2.8) + O(67, 64, 2.8), IRON[1]);
  },

  glove: (b) => {
    const t: Tone = ['#4d88b8', '#336690', '#8ab8da'];
    b.ground(34, 62);
    b.group('rotate(8 60 60)', () => {
      b.form('M42 78C42 62 40 48 42 34C44 20 54 12 66 12C80 12 88 22 88 36C88 52 84 64 82 78Z', t, 46, 20, 0.94);
      b.form('M46 76C36 66 26 58 22 48C20 40 30 36 35 42C40 48 44 50 50 56Z', t, 26, 42, 0.92);
      b.fill('M41 46C41 41 41 38 42 34H88C88 38 87.6 42 87 46Z', CREAM);
      b.fill(lozenges(40, 49, 81, 4, 5, 5), WINE[0]);
      b.form(box(36, 76, 52, 28, 7), WINE, 38, 78, 0.93);
      b.line('M46 80V100M54 80V100M62 80V100M70 80V100M78 80V100', WINE[1], 2);
    });
  },

  coat: (b) => {
    const t: Tone = ['#a86a4a', '#7e4a30', '#cd9576'];
    b.ground(40);
    b.line('M60 18C60 10 70 12 67 5', IRON[0], 3);
    b.form('M34 28C22 32 16 44 12 82L24 86L34 58Z', t, 18, 40, 0.94);
    b.form('M86 28C98 32 104 44 108 82L96 86L86 58Z', t, 92, 40, 0.94);
    b.form('M46 18H74L90 30C88 54 92 78 98 104H22C28 78 32 54 30 30Z', t, 34, 24, 0.95);
    b.line('M60 42V102', t[1], 2.4);
    b.fill('M46 18L60 44L74 18L82 25L68 54L60 44L52 54L38 25Z', t[1]);
    b.fill('M48 18H72L60 40Z', CREAM);
    b.fill(O(66, 62, 3) + O(66, 76, 3) + O(66, 90, 3), GOLD[0]);
    b.line('M34 80L46 78M74 78L86 80', t[1], 3.4);
  },

  scarf: (b) => {
    const t: Tone = WINE;
    b.ground(48);
    b.line('M22 90v12M30 91v12M38 92v12M46 92v12M54 92v12M62 92v12M70 92v12M78 91v12', CREAM, 3);
    b.form('M30 20H96C102 20 105 24 105 30V74C105 80 101 83 96 83H40Z', [t[1], '#7c2821', t[0]], 40, 22, 0.96);
    b.form('M24 18H76C82 18 85 21 85 27V92C64 96 36 96 15 92V28C15 22 18 18 24 18Z', t, 18, 20, 0.96);
    b.fill('M15 66C36 70 64 70 85 66V84C64 88 36 88 15 84Z', CREAM);
    b.fill(lozenges(77, 25, 75, 5, 5.6, 6.4), VALLEY.indigo);
    b.fill(lozenges(77, 25, 75, 5, 2.4, 2.8), GOLD[0]);
    b.line('M16 60C36 64 64 64 84 60', GOLD[0], 2.6);
    b.fill([34, 48].flatMap((y) => [30, 50, 70].map((x) => diamond(x + (y === 48 ? -10 : 0), y, 3, 3.4))).join(''), t[2]);
  },

  boot: (b) => {
    const t: Tone = ['#8a5636', '#603820', '#b98360'];
    b.ground(48, 62);
    b.form('M28 14H66C64 34 64 48 68 58C80 64 98 68 106 80C109 86 109 92 108 96H28C26 78 32 60 30 44C29 34 28 24 28 14Z', t, 34, 24, 0.95);
    b.fill('M26 94H109C110 100 108 105 102 105H34C28 105 25 101 26 94Z', INK);
    b.fill(box(25, 10, 44, 10, 4), t[2]);
    b.line('M48 34L64 32M48 46L65 44M50 58L69 58', CREAM, 3);
    b.fill('M84 66C96 69 104 75 107 84C98 82 88 78 84 66Z', t[2]);
  },

  button: (b) => {
    b.ground(40);
    b.form(O(60, 58, 44), BLUE, 36, 34, 0.94);
    b.line(O(58, 56, 32), BLUE[1], 3.4);
    b.fill(O(49, 47, 5.4) + O(68, 47, 5.4) + O(49, 66, 5.4) + O(68, 66, 5.4), VALLEY.indigo);
    b.line('M49 47L68 66M68 47L49 66', RED[0], 4);
    b.fill(oval(28, 38, 3, 8, 38), BLUE[2]);
  },

  hat: (b) => {
    const t: Tone = STRAW;
    b.ground(50);
    b.form('M6 84C6 74 30 68 60 68C90 68 114 74 114 84C114 95 90 101 60 101C30 101 6 95 6 84Z', t, 34, 72, 0.95);
    b.fill('M30 82C36 88 84 88 90 82L88 76H32Z', t[1]);
    b.form('M30 80C32 54 38 34 60 34C82 34 88 54 90 80C78 86 42 86 30 80Z', t, 42, 42, 0.94);
    b.fill('M31 66C46 72 74 72 89 66L90.4 80C76 86 44 86 29.6 80Z', WINE[0]);
    b.line('M40 58C44 48 50 43 58 42', t[2], 3);
  },
} as const satisfies Readonly<Record<string, Draw>>;
