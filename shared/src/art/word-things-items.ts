/** Word pictures of things people use, play and make music with (word-pictures.ts). */
import { VALLEY } from './valley.js';
import { BLUE, CREAM, E, GOLD, INK, LEAF, O, PAPER, RED, STEEL, STRAW, WHITE, WOOD, box, diamond, f, oval, poly, type Draw, type Tone } from './word-brush.js';

const WINE: Tone = [VALLEY.red, VALLEY.redDark, '#dc6b5c'];
const IRON: Tone = ['#565b66', '#3b3f49', '#868c98'];
const VARNISH: Tone = ['#b8652f', '#87441b', '#dd9560'];

/** The points of a die, by where they stand on its face from -1 to 1. */
const pips = (cx: number, cy: number, at: readonly (readonly [number, number])[], r = 3.2): string => at.map(([x, y]) => O(cx + x * 9, cy + y * 9, r)).join('');

export const ITEMS = {
  notebook: (b) => {
    b.ground(42);
    b.group('rotate(-6 60 60)', () => {
      b.fill(box(30, 16, 66, 88, 5), PAPER[1]);
      b.form(box(26, 12, 66, 88, 5), BLUE, 28, 14, 0.96);
      b.fill(box(26, 12, 13, 88, 5), BLUE[1]);
      b.fill(box(48, 26, 34, 24, 3), PAPER[0]);
      b.line('M54 34H76M54 42H69', PAPER[1], 2.6);
      b.line('M20 24H31M20 38H31M20 52H31M20 66H31M20 80H31M20 92H31', STEEL[1], 3.4);
    });
  },

  paper: (b) => {
    b.ground(40);
    b.group('rotate(5 60 60)', () => {
      b.fill('M31 15H79L98 34V100C98 102 97 103 95 103H30C28 103 27 102 27 100V18Z', '#c3cfd4');
      b.fill('M27 12H76L95 31V97C95 99 94 100 92 100H27C25 100 24 99 24 97V15C24 13 25 12 27 12Z', '#ffffff');
      b.fill('M76 12L95 31H79C77 31 76 30 76 28Z', WHITE[1]);
      b.line('M34 42H84M34 54H84M34 66H84M34 78H66', '#bcd0dc', 2.8);
    });
  },

  scissors: (b) => {
    b.ground(34);
    b.group('rotate(24 60 60)', () => b.form('M56 8C62 16 65 40 64 66L56 66C54 44 53 24 56 8Z', STEEL, 55, 14, 0.9));
    b.group('rotate(-24 60 60)', () => b.form('M64 8C58 16 55 40 56 66L64 66C66 44 67 24 64 8Z', STEEL, 60, 14, 0.9));
    b.line('M60 60L46 77M60 60L74 77', WINE[1], 7);
    b.line(oval(39, 87, 11, 14, 28) + oval(81, 87, 11, 14, -28), WINE[1], 8);
    b.line(oval(38.4, 86, 11, 14, 28) + oval(80.4, 86, 11, 14, -28), WINE[0], 5.4);
    b.fill(O(60, 60, 4), IRON[0]);
  },

  ruler: (b) => {
    b.ground(48);
    b.group('translate(0 6) rotate(-28 60 60)', () => {
      b.form(box(2, 44, 116, 30, 3), STRAW, 4, 45, 0.97);
      let long = '';
      let short = '';
      for (let i = 0; i < 21; i++) {
        const x = f(9 + i * 5);
        if (i % 5 === 0) long += `M${x} 46V61`;
        else short += `M${x} 46V54`;
      }
      b.line(long, INK, 2);
      b.line(short, INK, 1.4);
      b.fill(O(108, 66, 2.8), STRAW[1]);
    });
  },

  eraser: (b) => {
    b.ground(46);
    b.group('translate(0 7) rotate(-16 60 64)', () => {
      b.fill(poly(12, 56, 72, 56, 72, 86, 12, 86), '#f4a7a0');
      b.fill(poly(12, 56, 28, 42, 108, 42, 92, 56), '#fbd0ca');
      b.fill(poly(46, 56, 92, 56, 92, 86, 46, 86), BLUE[0]);
      b.fill(poly(46, 56, 62, 42, 108, 42, 92, 56), BLUE[2]);
      b.fill(poly(92, 56, 108, 42, 108, 72, 92, 86), BLUE[1]);
      b.fill(box(46, 66, 46, 9), PAPER[0]);
    });
    b.fill(oval(24, 100, 4, 2, 20) + oval(36, 104, 3, 1.6, -20) + oval(14, 104, 2.6, 1.4, 0), '#e58d86');
  },

  newspaper: (b) => {
    const t = PAPER;
    b.ground(46);
    b.group('rotate(-5 60 60)', () => {
      b.fill(box(20, 18, 84, 86, 2), t[1]);
      b.fill(box(16, 14, 84, 86, 2), '#fdf8ec');
      b.fill(box(23, 21, 70, 10, 1), INK);
      b.line('M24 38H92', STEEL[1], 1.8);
      b.fill(box(23, 44, 33, 26, 2), '#a9d2e6');
      b.fill('M23 70V62L33 53L41 61L46 57L56 66V70Z', LEAF[0]);
      b.fill(O(49, 50, 3), GOLD[0]);
      b.line('M63 46H92M63 53H92M63 60H92M63 67H84M24 78H56M24 85H56M24 92H48M63 78H92M63 85H92M63 92H80', '#9aa0a8', 2.4);
    });
  },

  comb: (b) => {
    const t: Tone = ['#2f8f8a', '#1f6865', '#79c4bd'];
    b.ground(48);
    b.group('rotate(-18 60 60)', () => {
      b.dash('M12 72H112', t[1], 32, 3.8, 2.8);
      b.dash('M11 70H112', t[0], 32, 3.8, 2.8);
      b.form('M8 40C8 34 14 32 20 34C46 28 78 28 100 34C106 32 114 34 114 40V56C114 60 112 62 108 62H14C10 62 8 60 8 56Z', t, 20, 34, 0.96);
      b.line('M22 42C46 37 74 37 98 42', t[2], 2.4);
    });
  },

  umbrella: (b) => {
    b.ground(26);
    b.line('M60 16V94C60 106 44 106 44 95', WOOD[1], 5);
    b.form('M8 62C8 34 32 16 60 16C88 16 112 34 112 62C104 54 94 54 86 62C78 53 68 53 60 62C52 53 42 53 34 62C26 54 16 54 8 62Z', WINE, 30, 28, 0.95);
    b.fill('M60 16C48 26 36 42 34 62C42 53 52 53 60 62C68 53 78 53 86 62C84 42 72 26 60 16Z', CREAM);
    b.fill('M60 16C68 28 76 44 74 55C80 55 83 58 86 62C84 42 72 26 60 16Z', PAPER[1]);
    b.line('M60 17V9', WOOD[1], 4);
  },

  television: (b) => {
    b.ground(48);
    b.fill('M52 86H68L74 100H46Z', IRON[1]);
    b.fill(box(36, 98, 48, 6, 3), IRON[0]);
    b.form(box(6, 20, 108, 68, 7), IRON, 8, 22, 0.97);
    b.fill(box(12, 26, 96, 56, 3), '#a5d4ea');
    b.fill('M12 82V68L34 46L52 62L70 40L108 72V79C108 81 107 82 105 82Z', LEAF[0]);
    b.fill('M12 82V74C36 66 72 72 108 78C108 81 107 82 105 82Z', LEAF[2]);
    b.fill(O(92, 40, 7), GOLD[0]);
    b.fill(poly(18, 28, 40, 28, 20, 52, 14, 52), '#ffffff', ' fill-opacity="0.35"');
  },

  radio: (b) => {
    b.ground(48);
    b.line('M86 36L104 8', STEEL[1], 3.4);
    b.fill(O(104, 8, 3.4), STEEL[1]);
    b.line('M34 38V26H76V38', WOOD[1], 5);
    b.form(box(10, 34, 100, 68, 12), VARNISH, 14, 36, 0.96);
    b.fill(box(18, 43, 80, 50, 7), CREAM);
    b.fill(O(42, 68, 19), VARNISH[1]);
    b.line('M28 60H56M25 68H59M28 76H56', CREAM, 2.6);
    b.fill(box(68, 50, 25, 12, 3), INK);
    b.line('M72 56H89', '#8f979f', 1.6);
    b.line('M78 52V60', RED[0], 2.4);
    b.fill(O(74, 78, 6) + O(89, 78, 6), WINE[0]);
    b.line('M74 78V73.6M89 78L92 75', CREAM, 1.8);
  },

  battery: (b) => {
    b.ground(32);
    b.fill(box(50, 8, 20, 12, 3), STEEL[1]);
    b.form(box(34, 16, 52, 88, 8), ['#f0b740', '#c98c24', '#fadc93'], 38, 18, 0.95);
    b.fill(box(34, 50, 52, 54, 8) + box(34, 50, 52, 12), INK);
    b.line('M60 26V42M52 34H68', INK, 5);
    b.line('M52 82H68', CREAM, 5);
    b.fill(box(40, 22, 4, 24, 2), '#fadc93');
  },

  balloon: (b) => {
    b.ground(16, 62, 106);
    b.line('M60 78C52 86 70 92 62 105', STEEL[1], 2.4);
    b.form('M60 6C80 6 92 20 92 38C92 56 76 70 62 76H58C44 70 28 56 28 38C28 20 40 6 60 6Z', RED, 40, 16, 0.93);
    b.fill(poly(60, 73, 66, 82, 54, 82), RED[1]);
    b.fill(oval(42, 28, 5, 11, 28), RED[2]);
  },

  camera: (b) => {
    b.ground(48);
    b.fill(box(20, 26, 18, 8, 3), IRON[2]);
    b.fill('M42 34L48 20H74L80 34Z', IRON[1]);
    b.form(box(8, 32, 104, 70, 11), IRON, 12, 34, 0.96);
    b.fill(box(8, 48, 104, 36), VARNISH[0]);
    b.fill(O(60, 67, 28), STEEL[0]);
    b.fill(O(60, 67, 22), IRON[1]);
    b.fill(O(60, 67, 15), '#3f7fae');
    b.fill(O(60, 67, 7), INK);
    b.fill(oval(53, 60, 3, 5, 40), '#d9eefa');
    b.fill(box(88, 37, 16, 8, 2), '#fbf0c8');
  },

  keyboard: (b) => {
    b.ground(52);
    b.fill('M14 52H106L117 92C118 96 116 98 112 98H8C4 98 2 96 3 92Z', STEEL[1]);
    b.fill('M14 48H106L117 88C118 92 116 94 112 94H8C4 94 2 92 3 88Z', STEEL[2]);
    for (const [y, left, wide] of [[57, 15, 8.18], [67, 12.3, 8.67], [77, 9.6, 9.16]] as const) b.dash(`M${left} ${y}H${120 - left}`, IRON[0], 7.4, wide - 1.6, 1.6);
    b.fill(box(8, 83, 16, 7.4, 1.6) + box(96, 83, 16, 7.4, 1.6), IRON[0]);
    b.fill(box(27, 83, 66, 7.4, 1.6), VALLEY.gate);
  },

  hammer: (b) => {
    b.ground(40);
    b.group('rotate(38 60 60)', () => {
      b.form('M55 34H65L67 112C67 116 53 116 53 112Z', WOOD, 54, 40, 0.92);
      b.form('M36 14H76C86 14 94 20 98 32C90 28 84 28 76 32V34H36Z', IRON, 40, 15, 0.93);
      b.fill(box(24, 10, 16, 28, 4), IRON[1]);
      b.fill(box(24, 10, 12, 26, 4), IRON[2]);
    });
  },

  rope: (b) => {
    b.ground(50);
    const coils: readonly (readonly [number, number, number])[] = [[94, 48, 12], [82, 44, 11], [70, 40, 10]];
    for (const [y, rx, ry] of coils) {
      b.line(E(60, y, rx - 5, ry - 2), STRAW[1], 12);
      b.line(E(60, y - 0.8, rx - 5, ry - 2), STRAW[0], 9);
      b.dash(E(60, y - 0.8, rx - 5, ry - 2), STRAW[1], 9, 1.6, 6);
    }
    b.line('M58 34C70 30 84 36 80 46C76 56 52 56 40 47', STRAW[1], 11);
    b.line('M58 33C70 29 84 35 80 45C76 55 52 55 40 46', STRAW[0], 8.4);
    b.dash('M58 33C70 29 84 35 80 45C76 55 52 55 40 46', STRAW[1], 8.4, 1.6, 6);
    b.line('M52 34l-8 -3M52 36l-9 1M53 38l-7 5', STRAW[1], 2);
  },

  ladder: (b) => {
    b.ground(34);
    b.group('rotate(10 60 60)', () => {
      b.line('M44 22H76M42 38H78M41 54H79M39 70H81M37 86H83', WOOD[1], 6.4);
      b.line('M44 21H76M42 37H78M41 53H79M39 69H81M37 85H83', WOOD[2], 4);
      b.line('M44 8L35 104M76 8L85 104', WOOD[1], 8);
      b.line('M43 8L34 104M75 8L84 104', WOOD[0], 5.6);
    });
  },

  wheel: (b) => {
    b.ground(36);
    b.fill(O(60, 58, 47), INK);
    b.fill(O(59, 57, 43), IRON[0]);
    b.fill(O(60, 58, 32), INK);
    b.form(O(60, 58, 30), STEEL, 46, 42, 0.94);
    let gaps = '';
    for (let i = 0; i < 6; i++) gaps += oval(60 + Math.cos(i * 1.047) * 18.5, 58 + Math.sin(i * 1.047) * 18.5, 6.6, 5, i * 60);
    b.fill(gaps, IRON[1]);
    b.fill(O(60, 58, 7), STEEL[1]);
    b.fill(O(60, 58, 4), IRON[1]);
    b.dash(O(59, 57, 45), IRON[2], 2.4, 3, 6);
  },

  thread: (b) => {
    b.ground(34);
    b.fill(E(60, 97, 34, 8), WOOD[1]);
    b.fill(E(60, 93, 34, 8), WOOD[0]);
    b.form('M32 28H88V88C80 94 40 94 32 88Z', BLUE, 36, 30, 0.96);
    b.line('M33 40C48 46 72 46 87 40M33 50C48 56 72 56 87 50M33 60C48 66 72 66 87 60M33 70C48 76 72 76 87 70M33 80C48 86 72 86 87 80', BLUE[1], 2.4);
    b.line('M34 45C48 51 64 51 78 48M34 65C48 71 64 71 78 68', BLUE[2], 2);
    b.fill(E(60, 28, 34, 8.6), WOOD[1]);
    b.fill(E(60, 24.6, 34, 8.6), WOOD[2]);
    b.fill(E(60, 24.6, 8, 2.6), WOOD[1]);
    b.line('M87 74C100 76 104 88 96 96C92 100 100 106 110 102', BLUE[0], 2.4);
  },

  chess: (b) => {
    const t: Tone = ['#f1e2c2', '#cdb283', '#fdf6e4'];
    b.ground(44);
    b.form(box(24, 92, 68, 13, 5), t, 26, 93, 0.94);
    b.fill(box(31, 82, 54, 12, 5), t[1]);
    b.form('M36 84C36 72 44 66 46 54C38 58 32 60 26 56C22 52 24 46 30 42C38 36 40 24 50 18L52 10L60 18C78 22 84 42 80 60C78 70 76 76 76 84Z', t, 46, 24, 0.94);
    b.fill(O(46, 34, 2.8), INK);
    b.line('M62 22C74 30 76 46 70 62', t[1], 3.4);
    b.line('M28 52L34 50', t[1], 2.4);
  },

  dice: (b) => {
    b.ground(48);
    b.group('rotate(-10 40 74)', () => {
      b.form(box(14, 48, 50, 50, 10), WHITE, 18, 50, 0.93);
      b.fill(pips(38, 72, [[-1.4, -1.4], [1.4, 1.4], [0, 0], [1.4, -1.4], [-1.4, 1.4]], 4), VALLEY.red);
    });
    b.group('rotate(14 86 52)', () => {
      b.form(box(64, 28, 46, 46, 9), WINE, 68, 30, 0.93);
      b.fill(pips(86, 50, [[-1.2, -1.2], [1.2, 1.2], [0, 0]], 3.8), CREAM);
    });
  },

  kite: (b) => {
    b.line('M50 74C40 88 60 90 48 102C44 108 52 114 58 112', INK, 1.8);
    b.fill(poly(47, 82, 38, 78, 39, 87) + poly(47, 82, 56, 78, 56, 87) + poly(52, 96, 43, 91, 43, 100) + poly(52, 96, 61, 93, 60, 102), GOLD[0]);
    b.fill(poly(74, 6, 100, 42, 50, 76, 40, 26), WINE[0]);
    b.fill(poly(74, 6, 100, 42, 65, 38), GOLD[0]);
    b.fill(poly(65, 38, 100, 42, 50, 76), BLUE[0]);
    b.fill(poly(40, 26, 65, 38, 50, 76), CREAM);
    b.line('M74 6L50 76M40 26L100 42', INK, 1.8);
  },

  swing: (b) => {
    b.ground(48);
    b.line('M20 14L8 104M20 14L32 104M100 14L88 104M100 14L112 104', WOOD[1], 6);
    b.line('M12 14H108', WOOD[0], 8);
    b.line('M42 18L46 74M78 18L74 74', STRAW[1], 3);
    b.form(box(36, 72, 48, 10, 4), WINE, 38, 73, 0.93);
    b.fill(O(42, 14, 3.4) + O(78, 14, 3.4), WOOD[1]);
  },

  guitar: (b) => {
    b.ground(40);
    b.group('matrix(0.75 0.4 -0.4 0.75 40 5)', () => {
      b.fill(box(55, -4, 10, 62, 2), '#5d3820');
      b.form('M51 -14H69L66 2H54Z', WOOD, 54, -12, 0.9);
      b.line('M49 -10H52M49 -4H53M68 -10H71M67 -4H71', STEEL[1], 3);
      b.form('M60 44C70 44 80 46 80 56C80 64 76 66 78 72C82 78 88 82 88 92C88 106 76 114 60 114C44 114 32 106 32 92C32 82 38 78 42 72C44 66 40 64 40 56C40 46 50 44 60 44Z', VARNISH, 42, 50, 0.94);
      b.fill(O(60, 72, 10), VARNISH[2]);
      b.fill(O(60, 72, 8), '#4a2612');
      b.fill(box(48, 95, 24, 5, 2), '#5d3820');
      b.line('M57 0V96M60 0V96M63 0V96', CREAM, 0.9);
    });
  },

  tembur: (b) => {
    b.ground(34);
    b.group('matrix(0.7 0.44 -0.44 0.7 46 5)', () => {
      b.fill(box(56, -14, 8, 86, 3), '#6b3d1f');
      b.line('M56 6H64M56 16H64M56 26H64M56 35H64M56 43H64M56 50H64M56 57H64', CREAM, 1.4);
      b.line('M50 -10H56M64 -6H70', WOOD[2], 3.4);
      b.form('M60 58C66 62 82 78 82 94C82 108 72 116 60 116C48 116 38 108 38 94C38 78 54 62 60 58Z', WOOD, 50, 74, 0.93);
      b.fill(diamond(60, 90, 5, 7), VARNISH[1]);
      b.fill(diamond(60, 90, 2.4, 3.6), GOLD[0]);
      b.fill(box(50, 104, 20, 3.4, 1.4), '#4a2612');
      b.line('M58.4 -10V104M61.6 -10V104', '#fff6dc', 0.9);
    });
  },

  backgammon: (b) => {
    b.ground(52);
    b.form(box(6, 26, 108, 74, 5), VARNISH, 10, 28, 0.97);
    b.fill(box(12, 32, 45, 62, 2) + box(63, 32, 45, 62, 2), CREAM);
    const at = [0, 1, 2, 3, 4, 5].flatMap((i) => [14 + i * 7.1, 65 + i * 7.1]);
    b.fill(at.filter((_, i) => i % 4 < 2).map((x) => poly(x, 33, x + 6.4, 33, x + 3.2, 58) + poly(x, 93, x + 3.2, 68, x + 6.4, 93)).join(''), WINE[0]);
    b.fill(at.filter((_, i) => i % 4 > 1).map((x) => poly(x, 33, x + 6.4, 33, x + 3.2, 58) + poly(x, 93, x + 3.2, 68, x + 6.4, 93)).join(''), VALLEY.indigo);
    b.fill(O(24, 40, 4.6) + O(24, 49, 4.6) + O(46, 87, 4.6) + O(83, 40, 4.6), '#ffffff');
    b.fill(O(76, 87, 4.6) + O(76, 78, 4.6) + O(97, 87, 4.6) + O(46, 40, 4.6), INK);
    b.fill(box(78, 58, 10, 10, 2.4), '#ffffff');
    b.fill(O(81, 61, 1.2) + O(85, 65, 1.2) + O(83, 63, 1.2), INK);
  },

  violin: (b) => {
    b.ground(40);
    b.line('M100 12L64 108', WOOD[1], 3);
    b.line('M104 14L68 109', CREAM, 1.6);
    b.group('matrix(0.83 -0.24 0.24 0.83 -8 23)', () => {
      b.fill(box(46.5, 8, 7, 58, 2), INK);
      b.form('M46 -2C46 -8 54 -8 54 -2V12H46Z', VARNISH, 47, -4, 0.9);
      b.line('M42 1H46M54 5H58', INK, 3);
      b.form('M50 40C64 40 70 46 70 54C70 62 63 62 63 70C63 78 76 80 76 92C76 104 64 110 50 110C36 110 24 104 24 92C24 80 37 78 37 70C37 62 30 62 30 54C30 46 36 40 50 40Z', VARNISH, 34, 46, 0.94);
      b.fill(poly(47, 82, 53, 82, 56, 106, 44, 106), INK);
      b.line('M39 72C43 74 36 82 40 86M61 72C57 74 64 82 60 86', '#4a2612', 2.2);
      b.fill(box(42, 76, 16, 3.4, 1), CREAM);
      b.line('M48.4 6V84M51.6 6V84', '#fff6dc', 0.8);
    });
  },
} as const satisfies Readonly<Record<string, Draw>>;
