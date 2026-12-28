/**
 * One cover per game on the Games page, in the shared cut-out style (cutout.ts): a few familiar objects in flat colour,
 * lit from the upper left, with no outlines (a line is only ever a letter, a stalk or a leg). Each cover shows one idea
 * on a ground of the game's colour with a paler disc behind the subject. Any writing is beginner Kurdish, so a cover is
 * the same in every app language. A cover fills its square (the apps round the corners) and is drawn in parts, back to
 * front, each with its acting (game-acting.ts). Every part's keys start and end where it is drawn, so the still picture
 * is the rest pose.
 */
import { deerSilhouetteSvg } from '../games/who-am-i/silhouette.js';
import { GAME_NAMES } from '../games/names.js';
import { dab, dot, fill, form, line, ring, rr, tones, turned, type Tones } from './cutout.js';
import type { Cover, Key, Part } from './game-acting.js';
import type { CoverName } from './game-hues.js';
import { CARD_RIM, DEER_CARD, headOnCard, type CardFace } from './impostor.js';
import { PIGEON_KINDS, pigeon, type Plumage } from './pigeon.js';
import { songbird } from './songbird.js';
import { letter, letterWidth, oval } from './ink.js';
import { Drawing, n, tint } from './svg.js';

// ───────────────────────────────────────────────────────────── the colours

/** The deep tone for letters, eyes and legs, as in Impostor's pictures: a deep slate, never black. */
const INK = '#263540';
const WHITE = '#ffffff';
const RED = '#d8493b';
const GOLD = '#f2b632';
export const GREEN = '#3fa45b';
const STEEL = '#9aa5b4';
const NIGHT = '#2b4250';
const BROWN = '#a8683a';
/** Rhyme's two songbirds, sky blue and gold, distinct from the pen pal pigeons. */
export const RHYME_BIRDS = ['#6fa8e2', '#e5bf55'] as const;
const CREAM: Tones = { light: '#fffaf1', base: '#f6ead6', shade: '#cdb898' };
export const WOOD: Tones = { light: '#f3cf9c', base: '#dba869', shade: '#a2733c' };
/** A line of writing on cream paper. */
const WRITING = '#d9c8aa';


// ───────────────────────────────────────────────────────────── the pen

/** How far a cover's ground and its bough go on past the square, for a page that shows more of them than the card does. */
export const COVER_BLEED = 30;
/** The square with that much more on every side. */
const FIELD = `M${-COVER_BLEED} ${-COVER_BLEED}H${120 + COVER_BLEED}V${120 + COVER_BLEED}H${-COVER_BLEED}Z`;

/** Every cover's first part: the square in the game's colour, a paler disc behind the subject, and its soft shadow. */
function ground(dr: Drawing, hex: string, disc: readonly [number, number, number], floor?: readonly [number, number, number, number]): void {
  fill(dr, FIELD, hex);
  fill(dr, ring(...disc), tint(hex, 0.24));
  if (floor) dr.add(`<ellipse cx="${n(floor[0])}" cy="${n(floor[1])}" rx="${n(floor[2])}" ry="${n(floor[3])}" fill="${tint(hex, -0.14)}"/>`);
}
/** A letter, drawn with an even line. */
const write = (dr: Drawing, ch: string, x: number, y: number, height: number, hex: string, weight: number): void => dr.add(letter(ch, x, y, height, hex, weight));

/** Runs `draw` inside a group moved to (x, y), turned `angle` degrees and scaled (kx, ky) about its own origin. */
function placed(dr: Drawing, x: number, y: number, angle: number, kx: number, draw: () => void, ky = Math.abs(kx)): void {
  dr.add(`<g transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)}) scale(${String(kx)} ${String(ky)})">`);
  draw();
  dr.add('</g>');
}
/** Runs `draw` clipped to a shape. */
function inside(dr: Drawing, d: string, draw: () => void): void {
  dr.add(`<g clip-path="url(#${dr.clip(d)})">`);
  draw();
  dr.add('</g>');
}

/** Letters with a hat sit a little low on a tile and those with a tail a little high, so each looks centred. */
const HATTED = 'ÊÎÛ';
const TAILED = 'ÇŞ';
const nudge = (ch: string, height: number): number => (HATTED.includes(ch) ? height * 0.17 : TAILED.includes(ch) ? -height * 0.16 : 0);

/** A letter tile like the alphabet blocks: a rounded square on its edge with its letter centred; `ink` colours the letter. */
function tile(dr: Drawing, x: number, y: number, size: number, face: Tones, ch: string | null, ink: string, drop = size * 0.13): void {
  form(dr, rr(x, y, size, size, size * 0.24), face, drop, size * 0.06);
  if (ch === null) return;
  const h = size * 0.52;
  write(dr, ch, x + (size - letterWidth(h)) / 2, y + (size - h) / 2 + nudge(ch, h), h, ink, size * 0.115);
}

/** A part that leaves just after the loop starts and pops back in at `start`. */
const popsIn = (start: number, gone = 0.04): Key[] => [[0, {}], [gone, {}, 'hold'], [gone + 0.04, { s: 0.6, o: 0 }, 'in'], [start, {}, 'hold'], [start + 0.08, { s: 1, o: 1 }, 'back'], [1, {}, 'hold']];

// ───────────────────────────────────────────────────────────── Peyvok

const MEADOW = '#8fd6a6';
const MARK = { gray: STEEL, yellow: GOLD, green: GREEN } as const;
/** A game ending on `heval` (friend), scored by the real rules; the same guesses as the front page. */
const GUESSES: ReadonlyArray<readonly [string, ReadonlyArray<keyof typeof MARK>]> = [
  ['DAYIK', ['gray', 'yellow', 'gray', 'gray', 'gray']],
  ['SILAV', ['gray', 'gray', 'yellow', 'green', 'yellow']],
  ['HEVAL', ['green', 'green', 'green', 'green', 'green']],
];
/** A board square's size, and where each square sits on the card. */
const SQUARE = 16.4;
const squareAt = (c: number, r: number): readonly [number, number] => [15 + c * 18.6, 32 + r * 18.6];

/** One square of a guess: its mark's colour with the letter in white. */
function guessed(dr: Drawing, c: number, r: number): void {
  const [x, y] = squareAt(c, r);
  const [word, marks] = GUESSES[r]!;
  tile(dr, x, y, SQUARE, tones(MARK[marks[c]!]), word[c]!, WHITE, 2);
}

/** When each square of the last guess turns over. */
const turnsAt = (c: number): number => 0.2 + c * 0.075;

/**
 * Peyvok: the board on cream paper with three guesses, the first two scored grey, yellow and green; the third turns
 * over square by square, all green (heval, friend), then the row bows.
 */
const peyvok: Cover = {
  title: GAME_NAMES.peyvok,
  loopMs: 5600,
  parts: [
    {
      draw: (dr) => {
        ground(dr, MEADOW, [60, 60, 52], [60, 102, 46, 5]);
        form(dr, rr(8, 24, 104, 74, 13), CREAM, 4.4, 2.4);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) guessed(dr, c, r);
        // Where the last guess lies before it turns: the empty squares.
        for (let c = 0; c < 5; c++) fill(dr, rr(...squareAt(c, 2), SQUARE, SQUARE, SQUARE * 0.24), tint(CREAM.shade, 0.42));
      },
    },
    ...[0, 1, 2, 3, 4].map((c): Part => {
      const [x, y] = squareAt(c, 2);
      const bows = 0.7 + c * 0.035;
      return {
        draw: (dr) => guessed(dr, c, 2),
        pivot: [x + SQUARE / 2, y + SQUARE / 2],
        keys: [
          [0, {}],
          [0.06, {}, 'hold'],
          // The guess is taken back and made again.
          [0.1, { sy: 0.1, o: 0 }, 'in'],
          [turnsAt(c), {}, 'hold'],
          [turnsAt(c) + 0.05, { sy: 1.12, o: 1 }, 'out'],
          [turnsAt(c) + 0.1, { sy: 1 }, 'inOut'],
          [bows, {}, 'hold'],
          [bows + 0.045, { y: -3.4, sx: 0.96, sy: 1.06 }, 'out'],
          [bows + 0.095, { y: 0, sx: 1.06, sy: 0.94 }, 'in'],
          [bows + 0.135, { s: 1 }, 'out'],
          [1, {}, 'hold'],
        ],
      };
    }),
  ],
};

// ───────────────────────────────────────────────────────────── the rhyme

const ROSE = '#f6a6c1';
/** The colour of the shared ending. */
export const RHYME = '#c4417a';
/** The bough's height under each bird's feet. */
const PERCH = 90;

/** A bubble's outline: a rounded card with a short tail leaving its foot at `from` and pointing at (toX, toY). */
function bubble(x: number, y: number, w: number, h: number, from: number, toX: number, toY: number): string {
  const [r, b, k] = [x + w, y + h, 9];
  return (
    `M${n(x + k)} ${n(y)}H${n(r - k)}A${k} ${k} 0 0 1 ${n(r)} ${n(y + k)}V${n(b - k)}A${k} ${k} 0 0 1 ${n(r - k)} ${n(b)}` +
    `H${n(from + 4.4)}L${n(toX)} ${n(toY)}L${n(from - 4.4)} ${n(b)}H${n(x + k)}A${k} ${k} 0 0 1 ${n(x)} ${n(b - k)}V${n(y + k)}A${k} ${k} 0 0 1 ${n(x + k)} ${n(y)}Z`
  );
}

/** A bird's word on a paper card: its first letter, and the ending in the rhyme's colour. */
function sung(dr: Drawing, x: number, y: number, word: string, from: number, toX: number, toY: number): void {
  const [w, h] = [40, 23];
  form(dr, bubble(x, y, w, h, from, toX, toY), CREAM, 2.6, 1.8);
  const size = 11.6;
  const step = letterWidth(size) + 2.8;
  const left = x + (w - (step * word.length - 2.8)) / 2;
  [...word].forEach((ch, i) => write(dr, ch, left + i * step, y + (h - size) / 2, size, i === 0 ? INK : RHYME, 2.6));
}

/** A bird singing at `start`: it crouches, lifts as the note goes out, and settles. */
const sings = (start: number): Key[] => [[start, {}, 'hold'], [start + 0.03, { sy: 0.92, sx: 1.05 }, 'in'], [start + 0.08, { y: -3.6, sy: 1.05, sx: 0.97, r: -4 }, 'out'], [start + 0.16, { y: 0, s: 1, r: 0 }, 'in']];

/** Rhyme: two songbirds on a bough; one sings dar (tree), the other answers kar (work), the shared ending in one colour. */
const rhyme: Cover = {
  title: GAME_NAMES.rhyme,
  loopMs: 5600,
  parts: [
    {
      draw: (dr) => {
        ground(dr, ROSE, [60, 62, 50]);
        // The bough, edge to edge, and its leaves.
        form(dr, 'M-34 94C6 86 44 88 62 89.5C82 91 106 86 154 76V84C106 94 82 98.6 62 97.6C42 96.6 12 94 -34 103Z', WOOD, 2.6, 1.4);
        form(dr, 'M14 95C10 102 12 108 18 111C22 106 21 99 14 95Z', tones(GREEN), 1.6, 1.2);
        form(dr, 'M104 88C108 95 114 97 119 95C117 89 111 86 104 88Z', tones(GREEN), 1.6, 1.2);
        form(dr, 'M52 97C50 103 53 107 58 108C60 103 57 99 52 97Z', tones(tint(GREEN, 0.12)), 1.4, 1);
      },
    },
    { draw: (dr) => placed(dr, 30, PERCH, 0, 1.05, () => songbird(dr, RHYME_BIRDS[0], 1)), pivot: [30, PERCH], keys: [[0, {}], ...sings(0.1), [1, {}, 'hold']] },
    { draw: (dr) => placed(dr, 90, PERCH - 0.8, 0, -1.05, () => songbird(dr, RHYME_BIRDS[1], -1)), pivot: [90, PERCH], keys: [[0, {}], ...sings(0.42), [1, {}, 'hold']] },
    { draw: (dr) => sung(dr, 10, 20, 'DAR', 36, 42, 50), pivot: [38, 48], keys: popsIn(0.12) },
    { draw: (dr) => sung(dr, 70, 28, 'KAR', 86, 80, 58), pivot: [84, 56], keys: popsIn(0.44) },
  ],
};

// ───────────────────────────────────────────────────────────── the typing race

const APRICOT = '#f7a35c';
/** The stopwatch's centre and face size. */
const WATCH = [64, 62] as const;
const FACE = 26;

/** A keyboard key with its upper left at (x, y): a cap over a deep side, and its letter. */
function keycap(dr: Drawing, x: number, y: number, size: number, ch: string): void {
  form(dr, rr(x, y, size, size * 0.94, size * 0.22), CREAM, size * 0.2, size * 0.06);
  const h = size * 0.5;
  write(dr, ch, x + (size - letterWidth(h)) / 2, y + (size * 0.94 - h) / 2 + nudge(ch, h), h, INK, size * 0.105);
}

/** The stopwatch without its hand: crown, side button, case, face and the marks round it. */
function stopwatch(dr: Drawing): void {
  const [cx, cy] = WATCH;
  form(dr, rr(cx - 4, cy - FACE - 15, 8, 9, 2), tones(STEEL), 0, 1);
  form(dr, rr(cx - 8, cy - FACE - 19, 16, 7, 3.4), tones(RED), 1.6, 1.2);
  turned(dr, 45, cx, cy, () => form(dr, rr(cx - 3.4, cy - FACE - 12, 6.8, 8, 2.4), tones(STEEL), 1.2, 1));
  form(dr, ring(cx, cy, FACE + 6), tones(RED), 4, 2.2);
  fill(dr, ring(cx, cy, FACE), CREAM.light);
  // The face's shade along its upper left, since it sits a little below the case.
  inside(dr, ring(cx, cy, FACE), () => fill(dr, ring(cx + 2.6, cy + 2.6, FACE), CREAM.base));
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const [r0, r1] = k % 3 === 0 ? [FACE - 7, FACE - 2.6] : [FACE - 4.6, FACE - 2.6];
    line(dr, `M${n(cx + Math.sin(a) * r0)} ${n(cy - Math.cos(a) * r0)}L${n(cx + Math.sin(a) * r1)} ${n(cy - Math.cos(a) * r1)}`, k % 3 === 0 ? INK : CREAM.shade, k % 3 === 0 ? 2.2 : 1.6);
  }
}

/** The hand, pointing up, and its pin. */
function watchHand(dr: Drawing): void {
  const [cx, cy] = WATCH;
  line(dr, `M${n(cx)} ${n(cy + 4)}V${n(cy - FACE + 6)}`, RED, 2.6);
  dot(dr, cx, cy, 3.4, RED);
  dot(dr, cx, cy, 1.3, CREAM.light);
}

/** A key pressed `times` times in quick succession from `start`. */
const typed = (start: number, times: number, gap: number): Key[] =>
  Array.from({ length: times }, (_, k): Key[] => {
    const t = start + k * gap;
    return [[t, {}, 'hold'], [t + 0.025, { y: 2.6, sy: 0.9 }, 'in'], [t + 0.07, { y: 0, sy: 1 }, 'back']];
  }).flat();

/** The typing race: a stopwatch between two keys; the watch runs, the keys are hammered, and the hand flies back to the top. */
const race: Cover = {
  title: GAME_NAMES.race,
  loopMs: 5200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, APRICOT, [64, 60, 50], [62, 103, 44, 5]);
        stopwatch(dr);
      },
    },
    {
      draw: watchHand,
      pivot: WATCH,
      // The hand runs nearly once round, stops on the last key, and is reset.
      keys: [[0, {}], [0.06, {}, 'hold'], [0.74, { r: 300 }, 'linear'], [0.8, {}, 'hold'], [0.88, { r: 0 }, 'back'], [1, {}, 'hold']],
    },
    { draw: (dr) => keycap(dr, 6, 72, 28, 'Ê'), pivot: [20, 100], keys: [[0, {}], ...typed(0.1, 4, 0.16), [1, {}, 'hold']] },
    { draw: (dr) => keycap(dr, 88, 80, 25, 'R'), pivot: [100, 106], keys: [[0, {}], ...typed(0.18, 4, 0.16), [1, {}, 'hold']] },
  ],
};

// ───────────────────────────────────────────────────────────── the memory thief

const DARK = '#1d3a4a';
const MOON = '#efe8d6';
const SACK: Tones = { light: '#e8c896', base: '#c99a62', shade: '#8f6638' };

/** An open book on the ground, its pages lined with writing; one word on the right page is missing, leaving a gap. */
function openBook(dr: Drawing): void {
  form(dr, 'M38 103C28 98 14 97 2 99V66C14 64 28 65 38 70C48 65 62 64 74 66V99C62 97 48 98 38 103Z', tones(RED), 3, 0);
  form(dr, 'M38 98C29 93 16 92 5 93.6V63C16 61 29 62 38 67Z', CREAM, 0, 1.8);
  form(dr, 'M38 98C47 93 60 92 71 93.6V63C60 61 47 62 38 67Z', CREAM, 0, 1.8);
  fill(dr, 'M37.4 67V98H38.6V67Z', CREAM.shade);
  for (let k = 0; k < 4; k++) {
    const y = 71 + k * 6.4;
    line(dr, `M9 ${n(y - 1)}L${k === 3 ? 24 : 33} ${n(y + 1.2)}`, WRITING, 2.4);
    // The right page's second line has lost its middle word.
    if (k === 1) line(dr, `M43 ${n(y + 1.2)}L46 ${n(y + 0.6)}M60 ${n(y - 0.6)}L67 ${n(y - 1.4)}`, WRITING, 2.4);
    else line(dr, `M43 ${n(y + 1.2)}L${k === 3 ? 56 : 67} ${n(y - 1.4)}`, WRITING, 2.4);
  }
}

/** The thief's sack: a heavy bag tied at the neck, its cloth flaring above the cord, a stolen letter showing. */
function sack(dr: Drawing): void {
  dr.add(`<ellipse cx="92" cy="104" rx="22" ry="3.6" fill="${tint(DARK, -0.16)}"/>`);
  form(dr, 'M92 105C76 105 70 99 71 89C72 79 79 73 85.6 69.4H98.4C105 73 112 79 113 89C114 99 108 105 92 105Z', SACK, 0, 2.2);
  // The cloth above the cord: the dark mouth, the letter in it, and the near side of the cloth over its foot.
  form(dr, 'M86 70C82 66 78 60 79.6 55.6C84 57.4 88 56.8 92 55.4C96 56.8 100 57.4 104.4 55.6C106 60 102 66 98 70Z', SACK, 0, 1.6);
  fill(dr, oval(92, 56.4, 11.4, 2.6), tint(SACK.shade, -0.4));
  placed(dr, 91, 49, -12, 1, () => tile(dr, -7.5, -7.5, 15, CREAM, 'Û', INK, 1.8));
  fill(dr, 'M80.4 56.6C84.4 59.6 88.2 60.2 92 59C95.8 60.2 99.6 59.6 103.6 56.6C102 62 97 64 92 63C87 64 82 62 80.4 56.6Z', SACK.light);
  line(dr, 'M85.4 70.2C89 71.6 95 71.6 98.6 70.2', tint(SACK.shade, -0.2), 2.8);
}

/**
 * The memory thief: night, a crescent moon (with no stars, or it is a flag), and an open book on the grass with a word
 * missing. The word floats into the thief's sack, and the next one lifts off the page.
 */
const thief: Cover = {
  title: GAME_NAMES['memory-thief'],
  loopMs: 5800,
  parts: [
    {
      draw: (dr) => {
        ground(dr, DARK, [60, 64, 52]);
        form(dr, 'M30 12C20 14 14 23 16 33C18 42 27 48 37 46C33 51 26 53 19 51C10 48 4 39 6 29C8 19 18 11 30 12Z', tones(MOON), 0, 1.6);
        openBook(dr);
      },
    },
    { draw: sack, pivot: [92, 105], keys: [[0, {}], [0.46, {}, 'hold'], [0.5, { sy: 0.94, sx: 1.04 }, 'in'], [0.58, { s: 1 }, 'back'], [1, {}, 'hold']] },
    {
      draw: (dr) => placed(dr, 66, 38, 14, 1, () => tile(dr, -8.5, -8.5, 17, CREAM, 'J', INK, 2.2)),
      pivot: [66, 38],
      keys: [
        [0, {}],
        [0.12, {}, 'hold'],
        // Into the sack.
        [0.3, { x: 25, y: 14, r: 30, s: 0.55, o: 0 }, 'in'],
        // And the next word off the page, from the gap.
        [0.31, { x: -12, y: 32, r: -14, s: 0.6, o: 0 }, 'hold'],
        [0.58, { x: 0, y: 0, r: 0, s: 1, o: 1 }, 'out'],
        [0.66, { y: -2 }, 'inOut'],
        [0.74, { y: 0 }, 'inOut'],
        [1, {}, 'hold'],
      ],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the detective

const SKY = '#8fcdf0';
const LENS = [66, 60] as const;
const LENS_R = 19;

/** The evidence: a page of writing with a paw print across it. */
function evidence(dr: Drawing): void {
  turned(dr, -7, 50, 66, () => {
    form(dr, rr(16, 26, 66, 80, 7), CREAM, 3.6, 2);
    for (let k = 0; k < 3; k++) line(dr, `M24 ${n(36 + k * 7)}H${k === 2 ? 50 : 72}`, WRITING, 2.6);
    line(dr, 'M24 90H50M24 97H40', WRITING, 2.6);
    // The paw under the glass: four toes and the pad, as round dabs.
    const [px, py] = [66, 70];
    dab(dr, px, py, 8, 6.8, BROWN, 1.4);
    for (const [dx, dy, r] of [[-9.4, -7.8, 3.1], [-3.4, -12.4, 3.4], [3.4, -12.4, 3.4], [9.4, -7.8, 3.1]] as const) dab(dr, px + dx, py + dy, r, r * 1.2, BROWN, 1);
  });
}

/** The magnifying glass: a brass ring and glass with light along its edge, and a wooden handle running down to the right. */
function magnifier(dr: Drawing): void {
  const [cx, cy] = LENS;
  placed(dr, cx, cy, 45, 1, () => {
    form(dr, rr(LENS_R - 1, -5, 31, 10, 5), WOOD, 2.4, 1.4);
    form(dr, rr(LENS_R - 2, -6.2, 7, 12.4, 2), tones(STEEL), 1.2, 1);
  });
  // The glass shows the paper through it, a little paler.
  dr.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(LENS_R)}" fill="#ffffff" fill-opacity="0.32"/>`);
  line(dr, `M${n(cx - 11)} ${n(cy - 4)}A12 12 0 0 1 ${n(cx - 4)} ${n(cy - 11)}`, WHITE, 2.6);
  form(dr, `${ring(cx, cy, LENS_R + 4.6)}${ring(cx, cy, LENS_R)}`, tones(GOLD), 2.4, 1.6, true);
}

/** The detective: the glass passes along the writing, returns to the paw print, and swells a little to say found. */
const detective: Cover = {
  title: GAME_NAMES.detective,
  loopMs: 5600,
  parts: [
    {
      draw: (dr) => {
        ground(dr, SKY, [56, 60, 52], [52, 106, 40, 4.6]);
        evidence(dr);
      },
    },
    {
      draw: magnifier,
      pivot: LENS,
      keys: [[0, {}], [0.08, {}, 'hold'], [0.24, { x: -30, y: -10, r: -6 }, 'inOut'], [0.36, {}, 'hold'], [0.5, { x: 0, y: 0, r: 0 }, 'back'], [0.58, { s: 1.06 }, 'out'], [0.66, { s: 1 }, 'inOut'], [1, {}, 'hold']],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the last letter

/** Olive leaves, for the olive groves of Afrîn. */
const OLIVE = '#b3c48a';
const CHAIN_TILE = 20;
const CHAIN_STEP = 22.4;
/**
 * Şêr, roj, jin (lion, day, woman): across, down and across again, each word starting on the previous word's last
 * letter, written once where the two meet. `laid` is when a tile is put down; the first word is there from the start.
 */
const CHAIN: ReadonlyArray<{ ch: string; c: number; r: number; meets: boolean; laid?: number }> = [
  { ch: 'Ş', c: 0, r: 0, meets: false },
  { ch: 'Ê', c: 1, r: 0, meets: false },
  { ch: 'R', c: 2, r: 0, meets: true },
  { ch: 'O', c: 2, r: 1, meets: false, laid: 0.26 },
  { ch: 'J', c: 2, r: 2, meets: true, laid: 0.34 },
  { ch: 'I', c: 3, r: 2, meets: false, laid: 0.56 },
  { ch: 'N', c: 4, r: 2, meets: false, laid: 0.64 },
];
const chainAt = (c: number, r: number): readonly [number, number] => [5.2 + c * CHAIN_STEP, 27.6 + r * CHAIN_STEP];

/** A corner tile nodding at `t`, as the word starting on it is laid. */
const nods = (t: number): Key[] => [[t, {}, 'hold'], [t + 0.05, { s: 1.16, r: -6 }, 'out'], [t + 0.12, { s: 1, r: 0 }, 'back']];

/** The last letter: a chain of words laid tile by tile (şêr, then roj from its r, then jin from its j), each corner nodding in turn. */
const lastLetter: Cover = {
  title: GAME_NAMES['last-letter'],
  loopMs: 6000,
  parts: [
    { draw: (dr) => ground(dr, OLIVE, [60, 58, 50]) },
    ...CHAIN.map(({ ch, c, r, meets, laid }): Part => {
      const [x, y] = chainAt(c, r);
      const draw = (dr: Drawing): void => tile(dr, x, y, CHAIN_TILE, meets ? tones(GOLD) : CREAM, ch, INK);
      const pivot = [x + CHAIN_TILE / 2, y + CHAIN_TILE / 2] as const;
      if (laid === undefined) return meets ? { draw, pivot, keys: [[0, {}], ...nods(0.16), [1, {}, 'hold']] } : { draw };
      // A corner tile nods once the tile after it is down.
      const keys = popsIn(laid, 0.06);
      return { draw, pivot, keys: meets ? [...keys.slice(0, -1), ...nods(0.48), [1, {}, 'hold']] : keys };
    }),
  ],
};

// ───────────────────────────────────────────────────────────── the impostor

/** A walnut table the cards are played on. */
const WALNUT = '#c08a5c';
/** The foot of the fan the cards are held in. */
const FAN = [60, 118] as const;

/** Each card in the fan, upright, and its coloured face inside the rim. */
const CARD = [39, 26, 42, 62] as const;
const CARD_FACE: CardFace = { left: CARD[0] + CARD_RIM, top: CARD[1] + CARD_RIM, right: CARD[0] + CARD[2], bottom: CARD[1] + CARD[3] };

/** One card standing in the fan, turned `angle` about its foot. */
function card(dr: Drawing, angle: number, face: Tones, mark: () => void): void {
  turned(dr, angle, FAN[0], FAN[1], () => {
    form(dr, rr(...CARD, 8), face, 4.4, CARD_RIM);
    mark();
  });
}
/** A player's card: the deer on meadow green, as in the game. */
const deerCard = (dr: Drawing, angle: number): void => card(dr, angle, DEER_CARD, () => headOnCard(dr, 'deer', CARD_FACE, 0.46));

/** The impostor: a hand of three cards, two deer and the wolf in the middle; the wolf rises, looks round and slips back. */
const impostor: Cover = {
  title: GAME_NAMES.impostor,
  loopMs: 5400,
  parts: [
    { draw: (dr) => ground(dr, WALNUT, [60, 58, 50], [60, 104, 42, 5]) },
    { draw: (dr) => deerCard(dr, -24), pivot: FAN, keys: [[0, {}], [0.14, {}, 'hold'], [0.22, { r: -5 }, 'out'], [0.62, {}, 'hold'], [0.7, { r: 0 }, 'inOut'], [1, {}, 'hold']] },
    { draw: (dr) => deerCard(dr, 24), pivot: FAN, keys: [[0, {}], [0.14, {}, 'hold'], [0.22, { r: 5 }, 'out'], [0.62, {}, 'hold'], [0.7, { r: 0 }, 'inOut'], [1, {}, 'hold']] },
    {
      draw: (dr) =>
        card(dr, 0, tones(NIGHT), () => headOnCard(dr, 'wolf', CARD_FACE, 0.56)),
      pivot: [60, 88],
      keys: [[0, {}], [0.16, {}, 'hold'], [0.24, { y: -9 }, 'out'], [0.32, { r: -5 }, 'inOut'], [0.42, { r: 5 }, 'inOut'], [0.5, { r: 0 }, 'inOut'], [0.6, { y: 0 }, 'back'], [1, {}, 'hold']],
    },
  ],
};

// ───────────────────────────────────────────────────────────── who am I?

const MINT = '#bde6dc';
const HIDDEN = '#1d6a5f';
const NOTE = '#ffd84d';

/**
 * Hevalo's head and shoulders as the flat silhouette the game's stage uses (games/who-am-i/silhouette.ts), fitted to the
 * cover, so the card's picture is the one the player meets in the game.
 */
function hiddenDeer(dr: Drawing): void {
  const svg = deerSilhouetteSvg(HIDDEN, 120, '');
  const box = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 120 120').split(/\s+/).map(Number) as [number, number, number, number];
  const inner = svg
    .replace(/^<svg[^>]*>/, '')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/, '')
    .replace(/<\/svg>\s*$/, '');
  // The drawing continues below the shoulders, so clip it to where the cover ends.
  const frame = dr.clip(FIELD);
  dr.add(`<g clip-path="url(#${frame})"><g fill="${HIDDEN}" transform="scale(${n(120 / box[2])}) translate(${n(-box[0])} ${n(-box[1])})">${inner}</g></g>`);
}

/** The note on his forehead: a yellow square with a turned corner and the question on it. */
function stickyNote(dr: Drawing): void {
  placed(dr, 60, 51, -6, 1, () => {
    form(dr, 'M-17 -17H17V9L9 17H-17Z', tones(NOTE), 2.4, 1.6);
    fill(dr, 'M17 9L9 17V11C9 9.9 9.9 9 11 9Z', tint(NOTE, -0.22));
    write(dr, '?', -letterWidth(19) / 2, -8.4, 19, INK, 4.2);
  });
}

/** One of the table's answers on a card of its own colour: erê (yes) or na (no). Its tail points to the speaker below the picture. */
function answer(dr: Drawing, x: number, w: number, word: string, hex: string, from: number, toX: number): void {
  const [y, h] = [82, 20];
  form(dr, bubble(x, y, w, h, from, toX, y + h + 8), tones(hex), 2.6, 1.6);
  const size = 8.4;
  const step = letterWidth(size) + 2.2;
  const left = x + (w - (step * word.length - 2.2)) / 2;
  // The word sits a little low to leave ê its hat.
  [...word].forEach((ch, i) => write(dr, ch, left + i * step, y + (h - size) / 2 + 1.2, size, WHITE, 2));
}
/** An answer being given: its card swells and settles. */
const answers = (...starts: number[]): Key[] => [[0, {}], ...starts.flatMap((t): Key[] => [[t, {}, 'hold'], [t + 0.04, { s: 1.2 }, 'out'], [t + 0.11, { s: 1 }, 'inOut']]), [1, {}, 'hold']];

/** Who am I?: Hevalo as a silhouette with a note on his forehead; a draught lifts its corner, and the table answers yes and no. */
const whoAmI: Cover = {
  title: GAME_NAMES['who-am-i'],
  loopMs: 5200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, MINT, [60, 52, 46]);
        hiddenDeer(dr);
      },
    },
    {
      draw: stickyNote,
      // It is stuck along its top edge and turns about that.
      pivot: [60, 34],
      keys: [[0, {}], [0.08, {}, 'hold'], [0.14, { r: 6, sy: 0.96 }, 'out'], [0.22, { r: -3.5, sy: 1 }, 'inOut'], [0.28, { r: 2 }, 'inOut'], [0.34, { r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    { draw: (dr) => answer(dr, 3, 36, 'ERÊ', GREEN, 14, 8), pivot: [21, 92], keys: answers(0.44, 0.78) },
    { draw: (dr) => answer(dr, 87, 30, 'NA', RED, 107, 113), pivot: [102, 92], keys: answers(0.6) },
  ],
};

// ───────────────────────────────────────────────────────────── the quiz night

const CORAL = '#f3a593';
/** The four answers' tiles, two by two under the question, as each player's phone shows them; the second is right. */
const OPTION_TILES = [
  [12, 62],
  [62, 62],
  [12, 87],
  [62, 87],
] as const;
const OPTION = [46, 20] as const;
const RIGHT_OPTION = 1;

/** One answer's tile: a rounded card with a line of writing on it. */
function option(dr: Drawing, x: number, y: number, face: Tones, ink: string): void {
  form(dr, rr(x, y, OPTION[0], OPTION[1], 6), face, 2.4, 1.4);
  line(dr, `M${n(x + 11)} ${n(y + OPTION[1] / 2)}H${n(x + OPTION[0] - 11)}`, ink, 2.6);
}

/** The quiz night, drawn simply: a question card over four answers; the card nods, and the right answer lights up green. */
const quiz: Cover = {
  title: GAME_NAMES.quiz,
  loopMs: 5200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, CORAL, [60, 58, 50], [60, 112, 46, 4]);
        for (const [x, y] of OPTION_TILES) option(dr, x, y, CREAM, WRITING);
      },
    },
    {
      draw: (dr) => {
        form(dr, rr(32, 10, 56, 42, 10), CREAM, 3.4, 2);
        write(dr, '?', 60 - letterWidth(24) / 2, 19, 24, INK, 4.8);
      },
      pivot: [60, 52],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.16, { r: -4, s: 1.04 }, 'out'], [0.24, { r: 3 }, 'inOut'], [0.3, { r: 0, s: 1 }, 'inOut'], [1, {}, 'hold']],
    },
    {
      draw: (dr) => option(dr, ...OPTION_TILES[RIGHT_OPTION], tones(GREEN), tint(GREEN, 0.5)),
      pivot: [OPTION_TILES[RIGHT_OPTION][0] + OPTION[0] / 2, OPTION_TILES[RIGHT_OPTION][1] + OPTION[1] / 2],
      keys: popsIn(0.56),
    },
  ],
};

// ───────────────────────────────────────────────────────────── Kevok

const FLIGHT_SKY = '#5fa4e0';
/** A cloud the pigeon passes, pale with the sky behind it. */
const CLOUD: Tones = { light: '#ffffff', base: tint(FLIGHT_SKY, 0.78), shade: tint(FLIGHT_SKY, 0.42) };
/** The cloud with the right answer once the pigeon reaches it: warm cream in the sun, never yellow. */
const SUNLIT: Tones = { light: '#fffdf8', base: '#fff3e2', shade: '#e9bf96' };
/** The grey pen pal pigeon with slate darks and a teal and blue sheen, as the game's own bird is drawn. */
const SLATE_DARK = '#1e2328';
const FLIER: Plumage = { ...PIGEON_KINDS.grey, tips: SLATE_DARK, jaw: SLATE_DARK, stripes: [SLATE_DARK, 0.62], flecks: ['#70b8a0', '#4f9fc8', SLATE_DARK], band: SLATE_DARK };
/** Where the pigeon's feet are when it rests, and its size. */
const FLIER_AT = [42, 106] as const;
const FLIER_SCALE = 1.5;

/** A flat-bottomed cloud of three puffs, `w` wide with its base at (x, y). */
function cloud(x: number, y: number, w: number): string {
  const k = w / 48;
  const p = (dx: number, dy: number): string => `${n(x + dx * k)} ${n(y + dy * k)}`;
  return `M${p(6, 0)}C${p(-2, 0)} ${p(-2, -14)} ${p(8, -14)}C${p(8, -24)} ${p(20, -28)} ${p(26, -22)}C${p(30, -32)} ${p(46, -30)} ${p(46, -18)}C${p(54, -18)} ${p(56, 0)} ${p(46, 0)}Z`;
}

/** The cloud ahead, with the word the pigeon flies to: roj (sun, day). */
function wordCloud(dr: Drawing, face: Tones): void {
  form(dr, cloud(64, 50, 52), face, 2.8, 1.6);
  const h = 11;
  const gap = 2;
  const left = 92 - (3 * letterWidth(h) + 2 * gap) / 2;
  for (const [i, ch] of [...'ROJ'].entries()) write(dr, ch, left + i * (letterWidth(h) + gap), 31, h, INK, 2.3);
}

/**
 * Kevok: the grey pigeon in a blue sky. It dips, beats up to the cloud with the word on it, roj, and the cloud lights
 * warm in the sun as it arrives; then it glides back down to rest while a far cloud drifts by.
 */
const flight: Cover = {
  title: GAME_NAMES['cloud-flight'],
  loopMs: 5400,
  parts: [
    {
      draw: (dr) => {
        ground(dr, FLIGHT_SKY, [56, 62, 52]);
        form(dr, cloud(72, 114, 44), CLOUD, 2.2, 1.4);
      },
    },
    {
      draw: (dr) => form(dr, cloud(6, 32, 32), CLOUD, 2, 1.2),
      pivot: [22, 26],
      keys: [[0, {}], [0.12, {}, 'hold'], [0.5, { x: 6 }, 'inOut'], [0.88, { x: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    { draw: (dr) => wordCloud(dr, CLOUD) },
    {
      draw: (dr) => wordCloud(dr, SUNLIT),
      pivot: [92, 38],
      keys: popsIn(0.45),
    },
    {
      draw: (dr) => placed(dr, FLIER_AT[0], FLIER_AT[1], 0, FLIER_SCALE, () => pigeon(dr, FLIER, 'wings-up', false, false)),
      pivot: [FLIER_AT[0], FLIER_AT[1] - 24],
      keys: [
        [0, {}],
        [0.12, {}, 'hold'],
        [0.2, { y: 3, r: 4 }, 'out'],
        // two beats on the way up: the body gives a little with each
        [0.27, { x: 3, y: -2, r: -2, sy: 0.94 }, 'inOut'],
        [0.33, { x: 6, y: -6, r: -4, sy: 1 }, 'inOut'],
        [0.38, { x: 9, y: -10, r: -5, sy: 0.95 }, 'inOut'],
        [0.43, { x: 10, y: -12, r: -5, sy: 1 }, 'out'],
        [0.48, { s: 1.05 }, 'back'],
        [0.54, { s: 1 }, 'inOut'],
        [0.84, { x: 0, y: 0, r: 0 }, 'inOut'],
        [1, {}, 'hold'],
      ],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the practice's exercises

const LAGOON = '#74bdb4';
/** The words of "Ez li mal im" ("I am at home"), two on each shelf: where each tile stands, and how wide it is. */
const SENTENCE = [
  ['EZ', 17, 26, 38],
  ['LI', 61, 26, 38],
  ['MAL', 12, 70, 50],
  ['IM', 68, 70, 38],
] as const;
const PLANK = 28;
/** The last word is still in the hand: how far from its place, and how it is turned. */
const HELD = [7, -17, -11] as const;

function wordTile(dr: Drawing, word: string, x: number, y: number, w: number, face: Tones, ink: string): void {
  form(dr, rr(x, y, w, PLANK, 7), face, 3.4, 1.8);
  const h = 13;
  const wide = letterWidth(h);
  // An I is only its stroke, so it stands in less room than the others.
  const slim = (ch: string): number => (ch === 'I' ? wide * 0.36 : 0);
  const room = (ch: string): number => wide - 2 * slim(ch) + 3;
  let at = x + (w - [...word].reduce((sum, ch) => sum + room(ch), -3)) / 2;
  for (const ch of word) {
    write(dr, ch, at - slim(ch), y + (PLANK - h) / 2, h, ink, 2.7);
    at += room(ch);
  }
}

/** Building a sentence: its words stand in order on two shelves, and the last one is laid into the gap left for it. */
const buildSentence: Cover = {
  title: 'Hevokekê ava bike',
  loopMs: 5200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, LAGOON, [60, 58, 50]);
        for (const y of [57, 101]) form(dr, rr(6, y, 108, 5, 2.4), WOOD, 2.6, 1);
        const [, x, y, w] = SENTENCE[3];
        fill(dr, rr(x, y, w, PLANK + 3.4, 7), tint(LAGOON, -0.16));
        for (const [word, tx, ty, tw] of SENTENCE.slice(0, 3)) wordTile(dr, word, tx, ty, tw, CREAM, INK);
      },
    },
    {
      draw: (dr) => {
        const [word, x, y, w] = SENTENCE[3];
        placed(dr, x + w / 2 + HELD[0], y + PLANK / 2 + HELD[1], HELD[2], 1, () => wordTile(dr, word, -w / 2, -PLANK / 2, w, tones(GREEN), WHITE));
      },
      pivot: [SENTENCE[3][1] + SENTENCE[3][3] / 2 + HELD[0], SENTENCE[3][2] + PLANK / 2 + HELD[1]],
      keys: [[0, {}], [0.16, { y: -3 }, 'inOut'], [0.3, { x: -HELD[0], y: -HELD[1], r: -HELD[2] }, 'back'], [0.78, {}, 'hold'], [0.9, { x: 0, y: 0, r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
  ],
};

const MIST = '#97c1e2';
/** The heights of a voice as bars, and the room between them. */
const VOICE = [10, 22, 34, 18, 28, 12] as const;
const BAR_STEP = 7;

/** Hearing it and finding it: headphones round a card with a voice on it, whose bars move as somebody speaks. */
const hearIt: Cover = {
  title: 'Bibihîze, bibîne',
  loopMs: 4200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, MIST, [60, 58, 50], [60, 98.4, 45, 3.8]);
        line(dr, 'M22 66C22 -2 98 -2 98 66', INK, 7);
        line(dr, 'M24.5 56C27 12 70 5 88 34', tint(INK, 0.22), 2);
        form(dr, rr(33, 44, 54, 52, 11), CREAM, 3.6, 2);
      },
    },
    ...VOICE.map(
      (height, i): Part => ({
        draw: (dr) => line(dr, `M${n(60 + (i - 2.5) * BAR_STEP)} ${n(70 - height / 2)}v${height}`, GREEN, 4),
        pivot: [60 + (i - 2.5) * BAR_STEP, 70],
        keys: [
          [0, {}],
          ...[0.08, 0.3, 0.52].flatMap((t): Key[] => [[t + i * 0.02, {}, 'hold'], [t + 0.07 + i * 0.02, { sy: height > 20 ? 0.55 : 1.5 }, 'inOut'], [t + 0.15 + i * 0.02, { sy: 1 }, 'inOut']]),
          [1, {}, 'hold'],
        ],
      }),
    ),
    {
      draw: (dr) => {
        for (const [x, side] of [[14, 1], [90, -1]] as const) {
          form(dr, rr(x + (side > 0 ? 9 : -3), 53, 10, 36, 5), tones(NIGHT), 1.6, 1);
          form(dr, rr(x, 50, 16, 42, 7.5), tones(RED), 3, 2);
        }
      },
    },
  ],
};

const CLAY = '#e6bd98';
const SLATE_BLUE = '#5f859e';
/** The road's middle, from the foot of the picture to the ridge, as curves that go on from each other: start, then two handles and an end each. */
const ROAD: readonly (readonly [number, number])[] = [
  [40, 154],
  [32, 128], [84, 122], [74, 101],
  [68, 89], [45, 90], [53, 78],
  [59, 69], [86, 74], [82, 63],
  [79, 55], [65, 59], [68, 50],
  [70, 44], [82, 47], [89, 41],
];
/** How wide it is at its foot and far up, where it is only a thread. */
const NEAR = 11;
const FAR = 1.5;

/** The road as one shape, narrowing as it climbs: its middle walked in small steps, with its edge put down on both sides. */
function road(): string {
  const steps = 24;
  const curves = (ROAD.length - 1) / 3;
  const left: string[] = [];
  const right: string[] = [];
  for (let c = 0; c < curves; c++) {
    const [a, b, d, e] = ROAD.slice(c * 3, c * 3 + 4) as [(typeof ROAD)[number], (typeof ROAD)[number], (typeof ROAD)[number], (typeof ROAD)[number]];
    for (let k = c === 0 ? 0 : 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      const on = (i: 0 | 1): number => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * d[i] + t ** 3 * e[i];
      const along = (i: 0 | 1): number => u * u * (b[i] - a[i]) + 2 * u * t * (d[i] - b[i]) + t * t * (e[i] - d[i]);
      const far = (c + t) / curves;
      const half = (NEAR * (FAR / NEAR) ** far) / 2;
      const length = Math.hypot(along(0), along(1)) || 1;
      const [nx, ny] = [(-along(1) / length) * half, (along(0) / length) * half];
      left.push(`${n(on(0) + nx)} ${n(on(1) + ny)}`);
      right.unshift(`${n(on(0) - nx)} ${n(on(1) - ny)}`);
    }
  }
  return `M${[...left, ...right].join('L')}Z`;
}

/** The proverbs: "However high the mountain, a road will cross it", drawn as it says, with a pigeon going over. */
const proverbs: Cover = {
  title: 'Gotinên pêşiyan',
  loopMs: 6400,
  parts: [
    {
      draw: (dr) => {
        ground(dr, CLAY, [62, 56, 50]);
        form(dr, 'M-6 104L30 46C33 41 37 41 40 46L74 104Z', tones(tint(SLATE_BLUE, 0.32)), 0, 1.6);
        form(dr, 'M20 108L66 22C70 15 76 15 80 22L128 108Z', tones(SLATE_BLUE), 0, 2);
        fill(dr, 'M66 22C70 15 76 15 80 22L90.5 41C87 43 85 38 82 39C79 40 79 46 75.500 46C72 46 72 39 68.500 39C65 39 64 45 60 43C58 42 56.500 41 56 40.700Z', WHITE);
        form(dr, 'M-30 104C0 90 34 92 62 98C92 104 122 92 150 100V152H-30Z', tones(GREEN), 0, 2);
      },
    },
    {
      draw: (dr) => fill(dr, road(), CREAM.base),
    },
    {
      draw: (dr) => fill(dr, cloud(20, 30, 30), WHITE),
      pivot: [20, 30],
      keys: [[0, {}], [0.08, {}], [0.5, { x: 8 }, 'inOut'], [0.58, { x: 8 }], [1, { x: 0 }, 'inOut']],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the riddles

const SAGE = '#a5cbb0';
const SHELL: Tones = { light: '#dcae7a', base: '#bd8853', shade: '#85572f' };
const KERNEL: Tones = { light: '#f8e6c4', base: '#ecd0a0', shade: '#c39c66' };

/** A whole walnut, its seam down the middle, standing on its foot at the origin. */
function walnut(dr: Drawing): void {
  form(dr, 'M0 -62C5 -60 7 -57 10 -55C24 -50 30 -40 30 -28C30 -10 17 0 0 0C-17 0 -30 -10 -30 -28C-30 -40 -24 -50 -10 -55C-7 -57 -5 -60 0 -62Z', SHELL, 0, 2.2);
  line(dr, 'M0 -58C5 -42 5 -18 0 -3', SHELL.shade, 2.6);
  line(dr, 'M-13 -48C-19 -41 -21 -33 -20 -25', SHELL.shade, 2.2);
  line(dr, 'M-10 -30C-13 -23 -13 -17 -10 -11', SHELL.shade, 2.2);
  line(dr, 'M14 -46C19 -40 21 -34 20 -27', SHELL.shade, 2.2);
}
/** Half a walnut lying open: the kernel fills its shell, in two wrinkled halves with a thin wall between them. */
function openWalnut(dr: Drawing): void {
  form(dr, oval(0, 0, 27, 23), SHELL, 3.4, 2);
  fill(dr, oval(0, 0.6, 23, 19), SHELL.shade);
  form(
    dr,
    'M0 -12C-2 -17 -9 -18 -12.500 -14C-19 -14 -22 -7 -19 -1.500C-22 4 -19.500 12 -13 12.500C-10 17 -2.500 17 0 12C2.500 17 10 17 13 12.500C19.500 12 22 4 19 -1.500C22 -7 19 -14 12.500 -14C9 -18 2 -17 0 -12Z',
    KERNEL,
    0,
    1.6,
  );
  line(dr, 'M0 -11.500V11.500', SHELL.shade, 2.2);
  for (const side of [-1, 1]) {
    line(dr, `M${n(side * 4.6)} -9.500C${n(side * 9)} -12.500 ${n(side * 9)} -5.500 ${n(side * 14.500)} -8.500`, KERNEL.shade, 1.7);
    line(dr, `M${n(side * 4.6)} -1.500C${n(side * 8)} -4.500 ${n(side * 11)} 2.500 ${n(side * 15.500)} -1.500`, KERNEL.shade, 1.7);
    line(dr, `M${n(side * 4.6)} 7C${n(side * 8.500)} 3.500 ${n(side * 9.500)} 10.500 ${n(side * 13.500)} 6.500`, KERNEL.shade, 1.7);
  }
}

/** The riddles: what is inside a closed walnut, and the question over it. */
const riddles: Cover = {
  title: 'Metelok',
  loopMs: 5200,
  parts: [
    { draw: (dr) => ground(dr, SAGE, [60, 58, 49], [62, 105, 46, 4.6]) },
    {
      draw: (dr) => placed(dr, 42, 104, -4, 1, () => walnut(dr)),
      pivot: [42, 104],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.17, { r: -5 }, 'inOut'], [0.27, { r: 4 }, 'inOut'], [0.37, { r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    { draw: (dr) => placed(dr, 82, 85, 0, 1, () => openWalnut(dr)) },
    {
      draw: (dr) => {
        tile(dr, 72, 17, 34, CREAM, null, RED);
        line(dr, 'M83.500 29.500C83.500 25.600 86 23.600 89.200 23.600C92.600 23.600 95 25.800 95 28.900C95 33 89.300 33.400 89.300 38', RED, 4.2);
        fill(dr, ring(89.300, 44, 2.600), RED);
      },
      pivot: [89, 34],
      keys: [[0, {}], [0.4, {}, 'hold'], [0.46, { y: -4, r: -6, s: 1.06 }, 'out'], [0.54, { y: 0, r: 4, s: 1 }, 'inOut'], [0.61, { r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the colouring game

const SHALLOWS = '#8fd0cf';
/** An apple on the sheet, a dip at its top and foot. */
const PAINTED_APPLE = 'M48 62C52 55 61 54 66 59C71 65 71 77 65 85C60 91 53 92 48 89C43 92 36 91 31 85C25 77 25 65 30 59C35 54 44 55 48 62Z';

const EARTHEN: Tones = { light: '#e6b48a', base: '#c98b5c', shade: '#8f5c38' };
/** The earthen pot being emptied, its mouth to the lower left at the origin. */
function pouringPot(dr: Drawing): void {
  form(dr, 'M-3 -14C14 -20 34 -17 41 -8C46 -1 46 7 41 13C33 21 13 21 -3 14Z', EARTHEN, 2.6, 1.8);
  line(dr, 'M22 -14C26 -6 26 8 22 16', CREAM.base, 4.4);
  form(dr, 'M-3 -16C1 -16 4 -9 4 0C4 9 1 16 -3 16C-7 16 -10 9 -10 0C-10 -9 -7 -16 -3 -16Z', tones('#dda374'), 0, 1.4);
  fill(dr, 'M-3.500 -12C-0.500 -12 1.500 -7 1.500 0C1.500 7 -0.500 12 -3.500 12C-6.500 12 -8 7 -8 0C-8 -7 -6.500 -12 -3.500 -12Z', RED);
}

/** The colouring game: a pot is tipped over a sheet, and the apple on it fills up with red. */
const colouring: Cover = {
  title: GAME_NAMES.colouring,
  loopMs: 5600,
  parts: [
    {
      draw: (dr) => {
        ground(dr, SHALLOWS, [58, 62, 50], [52, 109, 40, 4.4]);
        turned(dr, -5, 48, 68, () => form(dr, rr(12, 28, 74, 76, 7), CREAM, 3.6, 2));
        fill(dr, PAINTED_APPLE, '#e4d5b9');
        line(dr, 'M48 61C48 56 49 52 52 49', BROWN, 3);
      },
    },
    {
      draw: (dr) => inside(dr, PAINTED_APPLE, () => fill(dr, 'M20 72C27 69 33 69 40 72S54 75 61 72S72 69 78 72V100H20Z', RED)),
      pivot: [48, 92],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.16, { sy: 0 }, 'in'], [0.34, { sy: 0 }, 'hold'], [0.68, { sy: 1 }, 'out'], [1, {}, 'hold']],
    },
    {
      draw: (dr) => placed(dr, 70, 33, -28, 1, () => pouringPot(dr)),
      pivot: [88, 26],
      keys: [[0, {}], [0.11, {}, 'hold'], [0.2, { r: 34, y: -3 }, 'inOut'], [0.24, { r: 34, y: -3 }, 'hold'], [0.33, { r: 0, y: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    {
      // In front of the pot, so that the paint is seen to come from inside it and run over its lip.
      draw: (dr) => {
        fill(dr, 'M66 37C65 39 64.200 40.800 63.200 43.500C61.400 49 60.800 56 60.800 66C60.800 70.200 67.200 70.200 67.200 66C67.200 58.500 68.400 53 71.400 49.200C72.600 47.600 72.300 45.500 71.300 43.500L69 39Z', RED);
        line(dr, 'M64 50.500C63.300 55 63 59 63 63.500', tint(RED, 0.28), 1.5);
      },
      pivot: [68, 39],
      keys: [[0, {}], [0.06, {}, 'hold'], [0.11, { sy: 0, o: 0 }, 'in'], [0.32, { sy: 0, o: 0 }, 'hold'], [0.33, { o: 1 }, 'hold'], [0.4, { sy: 1 }, 'in'], [1, {}, 'hold']],
    },
  ],
};

// ───────────────────────────────────────────────────────────── the kinds of practice

const BLUSH = '#f0aba0';
const POOL = '#93c6e6';
const LEAFY = '#9fd0a8';
const PEACH = '#f3b47c';
const JADE = '#86bdb9';

/** `word` in letters `height` tall from x on, their tops at y, and where each one starts. */
function spelled(dr: Drawing, word: string, x: number, y: number, height: number, hex: string, weight: number): void {
  [...word].forEach((ch, i) => write(dr, ch, x + i * (letterWidth(height) + height * 0.16), y, height, hex, weight));
}

/** A red pencil pointing down, its lead at the origin. */
function redPencil(dr: Drawing): void {
  const body = tones(RED);
  form(dr, rr(-7, -54, 14, 13, 4), tones('#f0a2ab'), 0, 1.6);
  fill(dr, 'M-7 -46H7V-40H-7Z', STEEL);
  form(dr, 'M-7 -41H7V-17H-7Z', body, 0, 2.4);
  fill(dr, 'M3 -41H7V-17H3Z', body.shade);
  form(dr, 'M-7 -17.400H7L0 0Z', WOOD, 0, 1.6);
  fill(dr, 'M-2.600 -6.500H2.600L0 0Z', RED);
}

/** Mistakes put right: a word written without its hat, and the red pencil that has just given it one. */
const practiceMistakes: Cover = {
  title: 'Şaşî',
  loopMs: 5200,
  parts: [
    {
      draw: (dr) => {
        ground(dr, BLUSH, [58, 62, 50]);
        placed(dr, 55, 68, -4, 1, () => {
          form(dr, rr(-41, -38, 82, 78, 8), CREAM, 3.4, 1.8);
          line(dr, 'M-29 -24H-4', WRITING, 4);
          line(dr, 'M-29 27H22', WRITING, 4);
          spelled(dr, 'SEV', -29, -8, 23, INK, 4.6);
        });
      },
    },
    {
      draw: (dr) => placed(dr, 55, 68, -4, 1, () => line(dr, 'M-7.500 -14.500L-0.800 -20L5.900 -14.500', RED, 4.4)),
      pivot: [54, 51],
      keys: popsIn(0.34),
    },
    {
      draw: (dr) => placed(dr, 65, 49, 41, 1, () => redPencil(dr)),
      pivot: [65, 49],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.18, { x: 3, y: -5 }, 'inOut'], [0.28, { x: -14, y: 1, r: -5 }, 'inOut'], [0.35, { x: -8, y: -4, r: 2 }, 'inOut'], [0.42, { x: -1, y: 1, r: -3 }, 'inOut'], [0.54, { x: 0, y: 0, r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
  ],
};

/** Words: a card with an apple on it, and the card that says what it is. */
const practiceWords: Cover = {
  title: 'Peyv',
  loopMs: 5200,
  parts: [
    { draw: (dr) => ground(dr, POOL, [60, 60, 50]) },
    {
      draw: (dr) =>
        placed(dr, 85, 64, 6, 1, () => {
          form(dr, rr(-26, -33, 52, 66, 8), CREAM, 3.4, 1.8);
          spelled(dr, 'SÊV', -17.500, -5, 13, INK, 3);
          line(dr, 'M-15 20H15', WRITING, 3.6);
        }),
      pivot: [85, 97],
      keys: [[0, {}], [0.34, {}, 'hold'], [0.42, { y: -5, r: 4 }, 'out'], [0.52, { y: 0, r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    {
      draw: (dr) =>
        placed(dr, 34, 58, -6, 1, () => {
          form(dr, rr(-26, -34, 52, 68, 8), CREAM, 3.4, 1.8);
          placed(dr, -36.500, -52, 0, 0.76, () => {
            form(dr, PAINTED_APPLE, tones(RED), 0, 2.4);
            line(dr, 'M48 61C48 56 50 52 53 49', BROWN, 3.6);
            fill(dr, 'M51 54C55 47 62 46 67 48C64 54 58 57 51 54Z', GREEN);
          });
        }),
      pivot: [34, 92],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.18, { y: -5, r: -4 }, 'out'], [0.28, { y: 0, r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
  ],
};

/** Listening: an old wooden radio, its cloth woven like a kilim, and the voice coming out of it. */
const practiceListen: Cover = {
  title: 'Guhdarî',
  loopMs: 4800,
  parts: [
    { draw: (dr) => ground(dr, LEAFY, [60, 60, 50], [56, 105, 44, 4.4]) },
    {
      draw: (dr) => {
        const wood = tones(BROWN);
        for (const x of [24, 76]) fill(dr, rr(x, 97, 12, 8, 3), wood.shade);
        form(dr, 'M12 62C12 45 21 38 34 38H78C91 38 100 45 100 62V94C100 97.500 97.500 100 94 100H18C14.500 100 12 97.500 12 94Z', wood, 0, 2.6);
        fill(dr, rr(20, 47, 72, 27, 8), wood.shade);
        fill(dr, rr(20, 49, 72, 25, 7), CREAM.base);
        // the weave over the loudspeaker
        for (const x of [32, 56, 80]) {
          fill(dr, `M${x} 52L${x + 9} 61.500L${x} 71L${x - 9} 61.500Z`, RED);
          fill(dr, `M${x} 57L${x + 4.4} 61.500L${x} 66L${x - 4.4} 61.500Z`, CREAM.base);
        }
        fill(dr, rr(38, 81, 36, 11, 4), CREAM.light);
        for (const x of [44, 50, 62, 68]) line(dr, `M${x} 84.500V88.500`, CREAM.shade, 1.8);
        line(dr, 'M56 83V90', RED, 2.4);
        for (const x of [27, 85]) form(dr, ring(x, 86.500, 6.500), CREAM, 1.8, 1.2);
      },
      pivot: [56, 100],
      keys: [[0, {}], [0.1, {}, 'hold'], [0.15, { sy: 0.97, sx: 1.015 }, 'in'], [0.21, { sy: 1.02, sx: 0.99 }, 'out'], [0.27, { sy: 0.98, sx: 1.01 }, 'inOut'], [0.33, { sy: 1.02, sx: 0.99 }, 'inOut'], [0.4, { sy: 1, sx: 1 }, 'inOut'], [1, {}, 'hold']],
    },
    ...[0, 1].map(
      (i): Part => ({
        draw: (dr) => line(dr, i === 0 ? 'M72 29A17 17 0 0 1 91 33.500' : 'M75 15.500A31 31 0 0 1 104 25', CREAM.light, 5.4),
        pivot: [70, 46],
        keys: [[0, {}], [0.1, {}, 'hold'], [0.13, { s: 0.8, o: 0 }, 'in'], [0.17 + i * 0.06, { s: 0.8, o: 0 }, 'hold'], [0.25 + i * 0.06, { s: 1, o: 1 }, 'out'], [1, {}, 'hold']],
      }),
    ),
  ],
};

/** A microphone standing on the end of its handle at the origin. */
function microphone(dr: Drawing): void {
  form(dr, 'M-9 -44H9L6 -3C5.700 1 -5.700 1 -6 -3Z', tones(NIGHT), 0, 2.4);
  form(dr, rr(-13, -52, 26, 10, 4), tones(RED), 2.4, 1.4);
  const mesh = tones('#c3ccd6');
  form(dr, 'M-18 -68C-18 -95 18 -95 18 -68C18 -60 15 -54 11 -52H-11C-15 -54 -18 -60 -18 -68Z', mesh, 0, 2.4);
  for (const y of [-79, -70, -61]) line(dr, `M-13.500 ${y}H13.500`, mesh.shade, 2);
  for (const x of [-6, 6]) line(dr, `M${x} -84V-56`, mesh.shade, 2);
}

/** Speaking: a microphone, and the voice going into it. */
const practiceSpeak: Cover = {
  title: 'Biaxive',
  loopMs: 4800,
  parts: [
    { draw: (dr) => ground(dr, PEACH, [60, 60, 50]) },
    {
      draw: (dr) => placed(dr, 95, 109, -36, 0.98, () => microphone(dr)),
      pivot: [95, 109],
      keys: [[0, {}], [0.12, {}, 'hold'], [0.19, { r: -4 }, 'out'], [0.27, { r: 2 }, 'inOut'], [0.35, { r: 0 }, 'inOut'], [1, {}, 'hold']],
    },
    ...[0, 1].map(
      (i): Part => ({
        draw: (dr) => line(dr, i === 0 ? 'M29 39A29 29 0 0 1 47 25.500' : 'M18.500 32A41 41 0 0 1 42.500 13.500', CREAM.light, 5.4),
        pivot: [56, 55],
        keys: [[0, {}], [0.1, {}, 'hold'], [0.13, { s: 0.8, o: 0 }, 'in'], [0.17 + i * 0.06, { s: 0.8, o: 0 }, 'hold'], [0.25 + i * 0.06, { s: 1, o: 1 }, 'out'], [1, {}, 'hold']],
      }),
    ),
  ],
};

/** A finished chapter gone over again: its book, and the seal that says it is done. */
const practiceChapter: Cover = {
  title: 'Beş',
  loopMs: 4800,
  parts: [
    {
      draw: (dr) => {
        const cover = tones(GREEN);
        ground(dr, JADE, [60, 58, 50], [58, 105, 40, 4.4]);
        fill(dr, rr(26, 20, 66, 84, 6), cover.shade);
        fill(dr, 'M36 23H88V100H36Z', CREAM.light);
        for (const y of [94, 97.500]) line(dr, `M38 ${y}H86`, CREAM.shade, 1.2);
        form(dr, rr(26, 16, 62, 76, 6), cover, 0, 2.2);
        fill(dr, 'M36 16H39.500V92H36Z', cover.shade);
        // a woven diamond, as on the doors of the road
        fill(dr, 'M63.500 27L82 49L63.500 71L45 49Z', CREAM.base);
        fill(dr, 'M63.500 36L74.500 49L63.500 62L52.500 49Z', RED);
        fill(dr, 'M63.500 43L68.500 49L63.500 55L58.500 49Z', CREAM.base);
      },
    },
    {
      draw: (dr) => {
        form(dr, ring(86, 84, 18), tones(GOLD), 3, 2);
        line(dr, 'M77.500 84.500L83.500 90.500L94.500 78.500', WHITE, 5);
      },
      pivot: [86, 84],
      keys: [[0, {}], [0.14, {}, 'hold'], [0.24, { s: 1.16, r: -10 }, 'inOut'], [0.32, { s: 0.94, r: 0 }, 'in'], [0.4, { s: 1 }, 'back'], [1, {}, 'hold']],
    },
  ],
};

/** The colour each cover's square is filled with: what a page goes on in round the picture. */
export const COVER_GROUNDS: Readonly<Record<CoverName, string>> = {
  peyvok: MEADOW,
  rhyme: ROSE,
  race: APRICOT,
  'memory-thief': DARK,
  detective: SKY,
  'last-letter': OLIVE,
  impostor: WALNUT,
  'who-am-i': MINT,
  quiz: CORAL,
  'cloud-flight': FLIGHT_SKY,
  'build-sentence': LAGOON,
  'hear-it': MIST,
  proverbs: CLAY,
  riddles: SAGE,
  'practice-mistakes': BLUSH,
  'practice-words': POOL,
  'practice-listen': LEAFY,
  'practice-speak': PEACH,
  'practice-chapter': JADE,
  colouring: SHALLOWS,
};

/** Every game's cover, by its Games page name. */
export const COVERS = {
  peyvok,
  rhyme,
  race,
  'memory-thief': thief,
  detective,
  'last-letter': lastLetter,
  impostor,
  'who-am-i': whoAmI,
  quiz,
  'cloud-flight': flight,
  'build-sentence': buildSentence,
  'hear-it': hearIt,
  proverbs,
  riddles,
  'practice-mistakes': practiceMistakes,
  'practice-words': practiceWords,
  'practice-listen': practiceListen,
  'practice-speak': practiceSpeak,
  'practice-chapter': practiceChapter,
  colouring,
} as const satisfies Record<string, Cover>;
