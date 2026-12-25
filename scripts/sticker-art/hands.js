// Three pairs of hands that say it without a voice: you, the heart, me. Cut out of painted paper, with the words on the jumper.
import { Picture, hex, mask } from './kit.js';
import { dots, filled, piece, placed } from './creatures.js';
import { cutOut } from './flora.js';
import { fit, ink, write } from './letters.js';

const [SKIN, LIT, DIM, NAIL] = ['#d69c76', '#e0aa85', '#a8694a', '#f0c9ae'];
const [WOOL, SLEEVE, RIB] = ['#2c5a4a', '#336654', '#21463a'];
const CREAM = hex('#f8efdb');

/** A finger: a round-ended strip along its middle line. */
const finger = (pic, line, wide, at, colour, seed, shade = 0.44) =>
  piece(pic, (g) => {
    at(g);
    g.lineWidth = wide;
    g.stroke(new Path2D(line));
  }, colour, { seed, shade });

/** A fist with its first finger held out to the reader. */
function you(pic, at, seed) {
  const cut = (d, colour, k, shade = 0.34) => piece(pic, filled(d, at), colour, { seed: seed + k, shade });
  cut('M-19 11.5 C-22.4 13 -21 17.4 -18 19.6 C-14 27 -8 31 -1 31 C8 30 17 25.4 19.5 20 C21 15 18 11 14 12 L-10 9 Z', SKIN, 1);
  cut('M-18 2 C-21 5 -19.6 11 -14 15.5 C-9 20 -3 21.8 2 21.5 C9 20.4 15 17 20.4 11.6 C22.4 7 20 2 16 3 L-8 0 Z', SKIN, 2);
  cut('M-19 -7.5 C-23 -4.6 -22 1 -18 4 C-12 8 -6 9.3 0 9 C8 8.4 15 5.6 21 1.6 C23 -4 20 -9 14 -9 Z', SKIN, 3);
  cut('M-17 -25 C-14 -31.5 -10 -32 -6 -31 C0 -29 6 -28 12 -26 C18.6 -22 22 -14 22.6 -5 C22 1 20 4.4 16 4.4 L4 -5 C-3 -5.4 -9 -6.4 -14 -10 C-18 -14 -19.6 -20 -17 -25 Z', SKIN, 4);
  // The hollow between thumb and finger.
  cut('M-15 -12.6 C-9 -7.6 -4 -6.4 2.6 -6.6 L3.4 -12.4 C-3 -13.6 -8 -15.6 -12 -18 Z', DIM, 5, 0);
  cut('M5 -20.6 C10.4 -22 15.4 -18 15 -10.4 C14.6 -2.6 11 5 5.6 6.8 C0.6 8 -1.8 3.4 -0.4 -3 C0.9 -9 0.6 -18 5 -20.6 Z', LIT, 6, 0.5);
  cut('M-20.6 -26 C-17.4 -31.4 -11 -32 -8 -27 C-5.4 -21.6 -11 -15 -15 -11 C-19 -7.8 -23 -5 -26.8 -5.6 C-30 -7.4 -28.4 -11.4 -26 -14.4 C-25 -19 -23.4 -22.6 -20.6 -26 Z', LIT, 7, 0.38);
}

/** One half of a heart made of two hands. */
function half(pic, at, seed) {
  finger(pic, 'M-19 -11 C-16 -15.6 -12 -17.6 -8 -18 C-6 -18.2 -4.6 -18 -3.6 -17.4', 4.2, at, SKIN, seed + 1);
  finger(pic, 'M-19 -8.4 C-15 -13 -10.6 -15 -6 -14.8 C-4.4 -14.6 -3 -14 -2.3 -13', 4.4, at, SKIN, seed + 2);
  finger(pic, 'M-18.4 -5 C-14.6 -9.6 -10.4 -11.6 -6 -11.4 C-4.2 -11.2 -3 -10.2 -2.4 -8.8', 4.5, at, SKIN, seed + 3);
  finger(pic, 'M-17.6 -1.4 C-14.4 -6.2 -10.6 -8.2 -6.8 -7.8 C-4 -7.4 -2.6 -5 -2.4 -1.6', 4.5, at, SKIN, seed + 4);
  piece(pic, filled('M-52 8 C-42 4.6 -34 1 -28.6 -2.6 C-24.6 -7 -22.6 -11.6 -20 -13.6 C-16.6 -13 -14.6 -8 -15 -3.6 C-15.4 0.6 -14.6 4 -12.6 7 L-13.4 14 C-18 15 -22 15 -27 15.6 C-36 17 -44 19.4 -52 21.4 Z', at), SKIN, { seed: seed + 5, shade: 0.3 });
  piece(pic, filled('M-21 3.4 C-17 3 -13.6 5.4 -11 7.4 C-7.6 8.4 -4 8.6 -0.1 11 L-0.1 16.6 C-3 16.8 -6 15.4 -9 14.8 C-13 14.4 -16 15.4 -20 15 C-24 13 -24.4 5.4 -21 3.4 Z', at), LIT, { seed: seed + 6, shade: 0.34 });
}

/** A hand whose first finger points back at its own chest. */
function me(pic, at, seed) {
  // The fingers go under the back of the hand, which ends in their knuckles.
  finger(pic, 'M4 25 C11 25 16.6 22.6 20 18.6', 7, at, SKIN, seed + 1);
  finger(pic, 'M4 17 C11 16 17 12.4 20.8 7.4', 7.4, at, SKIN, seed + 2);
  finger(pic, 'M2 8 C9 5.4 15 1 19 -4.4', 7.4, at, SKIN, seed + 3);
  finger(pic, 'M-4 3 C6 -5 16 -14.6 25.4 -23.4', 7.6, at, SKIN, seed + 4);
  dots(pic, [[26, -24, 2.5, 1.9, -0.75]], NAIL, at);
  finger(pic, 'M-16 -1 C-11 -8 -4 -12.4 4 -14', 7.4, at, LIT, seed + 5);
  piece(pic, filled('M-13 -8.4 C-20 -3 -25 4 -29 12 C-31 19 -30 25 -27 31 L6 31 C11 29.6 13 25 11 21 C13.6 18 13.6 14 10.6 11.6 C12.6 8 11.6 4 7.6 2.4 C9 -2.6 6.4 -6.6 2 -7.4 C-3 -8 -8 -9.6 -13 -8.4 Z', at), SKIN, { seed: seed + 6, shade: 0.24 });
}

/** You are my heart. */
export function wordHands() {
  const pic = new Picture();
  const both = (draw, x, y, s, seed) => {
    draw(pic, placed(50 - x, y, 0, s, draw === you ? -1 : 1), seed);
    draw(pic, placed(50 + x, y, 0, s, draw === you ? 1 : -1), seed + 20);
  };
  /** A sleeve and its ribbed end, on both sides. */
  const sleeve = (d, rib, seed) => {
    for (const flip of [1, -1]) {
      const at = placed(50, 0, 0, 1, flip);
      piece(pic, filled(d, at), SLEEVE, { seed: seed + flip, shade: 0.36, grain: 0.7 });
      if (rib) piece(pic, filled(rib, at), RIB, { seed: seed + flip + 40, shade: 0.24, grain: 0.7 });
    }
  };
  const body = (d, seed) => piece(pic, filled(d), WOOL, { seed, shade: 0.42, grain: 0.7 });
  const words = (text, y, h, face, seed) => {
    const line = (g) => {
      g.wordSpacing = '-2.4px';
      write(text, { font: 'Lora', weight: 600 })(g);
    };
    ink(pic, fit(line, { x: 28, y, w: 44, h }), CREAM, seed, { face });
  };

  const low = body('M28 67 L72 67 C80 71 89.4 80 92.6 90 L94 98 L6 98 L7.4 90 C10.6 80 20 71 28 67 Z', 501);
  const middle = body('M28.6 34 L71.4 34 L71.4 69 L28.6 69 Z', 502);
  both(half, 0, 47, 0.55, 560);
  sleeve('M-20 34 C-29 36 -40 44 -46.4 53 C-48.4 57.4 -46.4 61.4 -42 61.8 C-36 62 -30 60.4 -24.6 58.6 L-26.6 48.8 C-24 47.6 -21.4 46.6 -20 45.6 Z', 'M-26.8 48.2 L-23.6 47.4 L-21.4 57.8 L-24.6 59.2 Z', 505);
  const top = body('M28.6 2 L71.4 2 L71.4 34.8 L28.6 34.8 Z', 503);
  sleeve('M-21.8 2 L-34.4 2 C-37.4 8 -36.4 14.6 -30 20.6 L-18 20 C-20.4 14 -21.8 9 -21.8 2 Z', null, 508);
  both(you, 22.4, 20.4, 0.335, 520);
  both(me, 27.6, 85.6, 0.36, 600);
  sleeve('M-44 98 L-42.6 90 L-39.6 87.2 L-25.4 98 Z', 'M-41.4 88.6 L-39 85.8 L-22.4 98 L-28.2 98 Z', 511);
  words('tu', 14, 15, top, 514);
  words('dilê', 57.4, 9.8, middle, 515);
  words('min î', 81, 12, low, 516);
  return cutOut(pic, 1.6);
}
