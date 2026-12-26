/**
 * The dark of the room round the writing carriage's lamp (mobile/src/writing/RoomLight.tsx): one colour, see-through
 * where the lamp's fan of light falls. A picture because no gradient a phone draws has a soft edge along a curve.
 *
 *   node scripts/generate-room-light.mjs
 *
 * Everything is measured in reaches from the lamp, and traced from the reference.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'mobile', 'assets', 'writing', 'room.webp');
/** What the picture spans, as RoomLight.tsx lays it (`ROOM`): wide and tall, and how far down the lamp is in it. */
const [WIDE, TALL, LAMP] = [3.2, 1.35, 1.2];
/** Pixels to a reach. */
const DOTS = 300;
const COLOUR = [0x1d, 0x16, 0x18];
/** The room at its darkest, and in the fan by the distance from the lamp, as alphas up to 255. */
const DEEPEST = 219;
const DARK = [
  [0.05, 0],
  [0.1, 18],
  [0.15, 38],
  [0.2, 66],
  [0.25, 94],
  [0.3, 117],
  [0.35, 135],
  [0.4, 148],
  [0.5, 168],
  [0.6, 181],
  [0.85, 200],
  [LAMP, 207],
];

function inFan(far) {
  const next = DARK.findIndex(([at]) => at >= far);
  if (next === 0) return DARK[0][1];
  if (next < 0) return DARK[DARK.length - 1][1];
  const [[from, a], [to, b]] = [DARK[next - 1], DARK[next]];
  return a + ((b - a) * (far - from)) / (to - from);
}

/** The fan's edge at `across` from the lamp, up from its level: round under the lamp, then rising either way. */
const edge = (across) => Math.sqrt(0.06 ** 2 + (0.6 * across) ** 2) - 0.095;
/** Half the depth over which the edge goes from lit to dark, wider the further it is from the lamp. */
const soft = (across) => 0.014 + 0.13 * Math.abs(across);

const [width, height] = [Math.round(WIDE * DOTS), Math.round(TALL * DOTS)];
const pixels = Buffer.alloc(width * height * 4);
for (let row = 0; row < height; row++) {
  for (let col = 0; col < width; col++) {
    const across = (col + 0.5) / DOTS - WIDE / 2;
    const up = LAMP - (row + 0.5) / DOTS;
    const under = Math.min(1, Math.max(0, ((edge(across) - up) / soft(across) + 1) / 2));
    const lit = inFan(Math.hypot(across, up));
    pixels.set([...COLOUR, Math.round(lit + (DEEPEST - lit) * under * under * (3 - 2 * under))], (row * width + col) * 4);
  }
}
mkdirSync(dirname(OUT), { recursive: true });
const { size } = await sharp(pixels, { raw: { width, height, channels: 4 } }).webp({ lossless: true, effort: 6, exact: true }).toFile(OUT);
console.log(`${OUT} ${width}x${height} ${(size / 1024).toFixed(1)} KB`);
