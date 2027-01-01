/**
 * node stands.mjs <film.mp4>: how many seconds after Hevalo's window came the first page stood as it stays, in a film that
 * begins on the phone's own start page and ends some seconds after Hevalo opened. What the start page does before that is
 * left out: an emulated phone takes up to two seconds longer over it from one time to the next. Says "never" when nothing
 * opened or nothing came to rest.
 */
import { spawnSync } from 'node:child_process';

const WIDE = 54;
const HIGH = 120;
// How far two pictures may lie apart, in steps of grey from 0 to 255, and still be the same one.
const SAME = 3;
// And how far when Hevalo's window lies over the start page, whose own pictures only sway a little.
const OVER = 25;

const film = process.argv[2];
const read = spawnSync('ffmpeg', ['-i', film, '-vf', `scale=${WIDE}:${HIGH},format=gray,showinfo`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], {
  maxBuffer: 1 << 28,
});
const at = [...String(read.stderr).matchAll(/pts_time:([\d.]+)/g)].map((found) => Number(found[1]));
const picture = (n) => read.stdout.subarray(n * WIDE * HIGH, (n + 1) * WIDE * HIGH);

/** Between two rows of the page, without the column of buttons at its side, whose numbers come later. */
function apart(one, other, top = 0, foot = HIGH, right = WIDE) {
  let sum = 0;
  for (let y = top; y < foot; y++) for (let x = 0; x < right; x++) sum += Math.abs(one[y * WIDE + x] - other[y * WIDE + x]);
  return sum / ((foot - top) * right);
}

const count = Math.min(at.length, Math.floor(read.stdout.length / (WIDE * HIGH)));
const last = count > 0 ? picture(count - 1) : undefined;
let came = 0;
while (came < count && apart(picture(came), picture(0)) <= OVER) came++;
// Backwards from the end, to the first picture from which on the page no longer changed.
let stood = count - 1;
while (stood > came && apart(picture(stood - 1), last, 12, 102, 44) <= SAME) stood--;
console.log(came < count - 1 ? (at[stood] - at[came]).toFixed(2) : 'never');
