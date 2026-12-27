// The covers of the Hevalo book. The front: the village of its story under the mountains, an apple tree, and Hevalo
// looking in from the corner. The back: the same tree when he has been there. The
// name in the sky is a picture of its own, so that a book opened from the right can have its scene turned round.
import { CAP, NAME } from './book-name.js';
import { paintValley } from './letter-view.js';
import { soft } from './painter.js';
import { CARD, land } from './postcard-kit.js';
import { paintTree } from './trees.js';

/** A cover in drawing units, and how many pixels a unit becomes. */
export const COVER = { w: 120, h: 163, scale: 5.5 };
const { w: W, h: H } = COVER;
/** Paper white, and the blue it is printed on. */
const PAPER = '#fff6e2';
const DEEP = '#154a7c';

/** The valley let down by `down` with `x` of it at the left edge, or turned round there, under a sky deep enough down to `to` for words to stand on. */
function valley(g, { x, down, wide = 1, turned = false, to }) {
  g.fillStyle = '#3f92c9';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(turned ? x : -x, down);
  g.scale(turned ? -wide : wide, 1);
  paintValley(g);
  g.restore();
  const deep = g.createLinearGradient(0, 0, 0, to + 14);
  deep.addColorStop(0, 'rgba(21,74,124,1)');
  deep.addColorStop(0.55, 'rgba(21,74,124,0.86)');
  deep.addColorStop(to / (to + 14), 'rgba(21,74,124,0.5)');
  deep.addColorStop(1, 'rgba(21,74,124,0)');
  g.fillStyle = deep;
  g.fillRect(0, 0, W, to + 14);
}

function tree(g, x, y, k, stage) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  paintTree(g, 'apple', stage);
  g.restore();
}

/** An apple eaten down to its core, lying in the grass. */
function core(g, x, y, s, turn) {
  soft(g, x + 0.3 * s, y + 1.5 * s, 2.6 * s, 0.6 * s, '#2f5a2c', 0.45, 0.4);
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(s, s);
  const flesh = new Path2D('M-1.5 -2.1C-0.7 -1.3 -0.5 -0.7 -0.55 0C-0.5 0.7 -0.7 1.3 -1.4 2.1L1.4 2.1C0.7 1.3 0.5 0.7 0.55 0C0.5 -0.7 0.7 -1.3 1.5 -2.1Z');
  g.fillStyle = '#f7ecc6';
  g.fill(flesh);
  g.fillStyle = '#c8362a';
  g.fill(new Path2D('M-1.9 -2C-1.7 -3 -0.7 -3 0 -2.6C0.7 -3 1.7 -3 1.9 -2C1.3 -1.7 0.7 -1.55 0 -1.6C-0.7 -1.55 -1.3 -1.7 -1.9 -2Z'));
  g.fill(new Path2D('M-1.75 2C-1.6 2.85 -0.7 2.95 0 2.7C0.7 2.95 1.6 2.85 1.75 2C1.1 1.65 0.5 1.6 0 1.65C-0.5 1.6 -1.1 1.65 -1.75 2Z'));
  g.strokeStyle = '#5b4030';
  g.lineWidth = 0.34;
  g.lineCap = 'round';
  g.stroke(new Path2D('M0 -2.5C0.05 -3.2 0.3 -3.6 0.7 -3.9'));
  g.fillStyle = '#4a2f22';
  for (const [dx, dy] of [[-0.12, -0.35], [0.16, 0.35]]) {
    g.beginPath();
    g.ellipse(dx, dy, 0.16, 0.34, 0, 0, 7);
    g.fill();
  }
  g.restore();
}

/** The front; `deer` is Hevalo of the app's opening, whose neck runs out of his square's corner. */
export function paintFront(g, deer) {
  valley(g, { x: 170, down: 17, turned: true, to: 66 });
  tree(g, 18, 154, 0.72, 5);
  const side = 79;
  g.drawImage(deer, W - side, H - side, side, side);
}

/** The back: nothing on the tree, and the cores under it. */
export function paintBack(g) {
  valley(g, { x: 0, down: 36, wide: 1.04, to: 84 });
  // a slope of its own before the river: the tree stands on it, and the maker's mark
  g.save();
  g.translate(0, H - CARD.h + 1);
  land(g, 517, [99, 96, 93, 91, 90, 89, 88], { base: '#44762f', light: '#6d9d45', shade: '#2c5c2c', strokes: 1500 });
  g.restore();
  tree(g, 84, 141.4, 0.98, 4);
  for (const [x, y, s, turn] of [[59, 143.6, 1.25, -1.2], [94, 148.6, 1.3, 1.35], [104, 143.4, 1.2, 0.2]]) core(g, x, y, s, turn);
}

/** The name, its letters set by hand a little out of line, over a printed shade. */
export function paintName(g, w) {
  const LIFT = [0, 26, 6, 30, -4, 18];
  const TURN = [-0.05, 0.035, -0.03, 0.045, 0.03, -0.045];
  const k = w / 3200;
  g.scale(k, k);
  for (const [dx, dy, colour] of [[14, 22, DEEP], [0, 0, PAPER]]) {
    let x = 40;
    NAME.forEach(([wide, path], i) => {
      g.save();
      g.translate(x + wide / 2 + dx, CAP + 90 - LIFT[i] + dy);
      g.rotate(TURN[i]);
      g.translate(-wide / 2, 0);
      g.fillStyle = colour;
      g.fill(new Path2D(path));
      g.restore();
      x += wide - 8;
    });
  }
}
