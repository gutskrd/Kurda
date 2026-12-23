// Tea on the kilim, the way it is set out at home: an engraved brass tray, the double teapot of hammered copper with a
// painted porcelain pot in its neck, tulip glasses on their saucers and a bowl of sugar. Every piece is inked round in
// the warm brown the garden's keepsakes are drawn with, so it reads as made by hand.
import { soft } from './painter.js';
import { iso } from './iso.js';

const INK = '#3a1d10';

/** Fills a shape and inks its edge. */
function inked(g, build, fill, width = 0.3) {
  g.beginPath();
  build(g);
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

/** A gradient across a shape from its lit left to its shaded right. */
function across(g, x0, x1, stops) {
  const grad = g.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((c, i) => grad.addColorStop(i / (stops.length - 1), c));
  return grad;
}

/** The round brass tray, engraved with a ring of petals, standing a finger's width off the rug on its rim. */
function tray(g, x, y, rx, ry) {
  soft(g, x + 1, y + 0.9, rx * 0.98, ry * 0.85, '#2a0c08', 0.3, 0.5);
  inked(g, (p) => p.ellipse(x, y + 0.75, rx, ry, 0, 0, Math.PI * 2), '#8a5a1c');
  const brass = g.createRadialGradient(x - rx * 0.4, y - ry * 0.5, 0.2, x, y, rx * 1.05);
  brass.addColorStop(0, '#fff1bf');
  brass.addColorStop(0.35, '#ecc566');
  brass.addColorStop(0.8, '#c9932f');
  brass.addColorStop(1, '#a8741f');
  inked(g, (p) => p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), brass);
  // the raised rim, then the flat of the tray inside it
  g.beginPath();
  g.ellipse(x, y + 0.12, rx * 0.86, ry * 0.84, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(122, 78, 20, 0.55)';
  g.lineWidth = 0.26;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.6);
  g.strokeStyle = 'rgba(255, 249, 220, 0.9)';
  g.lineWidth = 0.32;
  g.stroke();
  // a ring of engraved petals inside the rim
  g.strokeStyle = 'rgba(122, 78, 20, 0.5)';
  g.lineWidth = 0.16;
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2;
    const [px, py] = [x + Math.cos(a) * rx * 0.72, y + 0.1 + Math.sin(a) * ry * 0.7];
    g.beginPath();
    g.ellipse(px, py, 0.55, 0.3, a, 0, Math.PI * 2);
    g.stroke();
  }
}

/** A tulip glass of tea on its saucer: the saucer white with a red ring, the tea deep amber, the glass lit on its left. */
function glass(g, x, y) {
  inked(g, (p) => p.ellipse(x, y, 1.9, 0.72, 0, 0, Math.PI * 2), '#fbf7ee', 0.22);
  g.beginPath();
  g.ellipse(x, y, 1.45, 0.52, 0, 0, Math.PI * 2);
  g.strokeStyle = '#c4362c';
  g.lineWidth = 0.2;
  g.stroke();
  const h = 4.1;
  const shape = (p) => {
    p.moveTo(x - 0.95, y - 0.12);
    p.quadraticCurveTo(x - 0.98, y - h * 0.32, x - 0.66, y - h * 0.48);
    p.quadraticCurveTo(x - 0.46, y - h * 0.62, x - 1.22, y - h);
    p.lineTo(x + 1.22, y - h);
    p.quadraticCurveTo(x + 0.46, y - h * 0.62, x + 0.66, y - h * 0.48);
    p.quadraticCurveTo(x + 0.98, y - h * 0.32, x + 0.95, y - 0.12);
    p.quadraticCurveTo(x, y + 0.22, x - 0.95, y - 0.12);
    p.closePath();
  };
  g.save();
  g.beginPath();
  shape(g);
  g.clip();
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.fillRect(x - 2, y - h - 0.5, 4, h + 1);
  g.fillStyle = across(g, x - 1.2, x + 1.2, ['#e98a44', '#b6401b', '#6d1a0b']);
  g.fillRect(x - 2, y - h * 0.82, 4, h);
  g.restore();
  g.beginPath();
  g.ellipse(x, y - h * 0.82, 0.86, 0.24, 0, 0, Math.PI * 2);
  g.fillStyle = '#f3a65e';
  g.fill();
  g.beginPath();
  shape(g);
  g.strokeStyle = INK;
  g.lineWidth = 0.2;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y - h, 1.22, 0.34, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - 0.6, y - h * 0.26);
  g.quadraticCurveTo(x - 0.5, y - h * 0.5, x - 0.88, y - h * 0.9);
  g.strokeStyle = 'rgba(255, 252, 240, 0.95)';
  g.lineWidth = 0.24;
  g.stroke();
  // a little gold spoon resting on the saucer
  g.beginPath();
  g.moveTo(x + 0.9, y + 0.15);
  g.lineTo(x + 2.3, y - 0.25);
  g.strokeStyle = '#b07a22';
  g.lineWidth = 0.22;
  g.stroke();
}

/**
 * A round-bellied pot from its foot at (x, y): wide at the shoulder, drawn in to a neck. Used for the copper kettle
 * below and the porcelain pot that sits in its neck.
 */
function belly(p, x, y, w, h, neck) {
  p.moveTo(x - w * 0.36, y);
  p.bezierCurveTo(x - w * 0.62, y - h * 0.18, x - w * 0.56, y - h * 0.78, x - neck, y - h);
  p.lineTo(x + neck, y - h);
  p.bezierCurveTo(x + w * 0.56, y - h * 0.78, x + w * 0.62, y - h * 0.18, x + w * 0.36, y);
  p.quadraticCurveTo(x, y + h * 0.1, x - w * 0.36, y);
  p.closePath();
}

/** A tapering spout from its root out to its lip, bending up. */
function spout(g, [x0, y0], [x1, y1], w0, w1, fill) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const [nx, ny] = [-Math.sin(a), Math.cos(a)];
  const bend = [(x0 + x1) / 2 + 0.9, (y0 + y1) / 2 + 0.5];
  inked(g, (p) => {
    p.moveTo(x0 + nx * w0, y0 + ny * w0);
    p.quadraticCurveTo(bend[0] + nx * (w0 + w1) / 2, bend[1] + ny * (w0 + w1) / 2, x1 + nx * w1, y1 + ny * w1);
    p.lineTo(x1 - nx * w1, y1 - ny * w1);
    p.quadraticCurveTo(bend[0] - nx * (w0 + w1) / 2, bend[1] - ny * (w0 + w1) / 2, x0 - nx * w0, y0 - ny * w0);
    p.closePath();
  }, fill, 0.26);
}

/** A loop of a handle, inked thick with its own colour down the middle. */
function handle(g, pts, colour, width) {
  const trace = () => {
    g.beginPath();
    g.moveTo(...pts[0]);
    g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]);
  };
  trace();
  g.strokeStyle = INK;
  g.lineWidth = width + 0.5;
  g.lineCap = 'round';
  g.stroke();
  trace();
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.stroke();
}

/**
 * The double teapot: a hammered copper kettle of water below, and in its neck the porcelain pot of strong tea, white
 * with a painted red flower and a gold band.
 */
function teapot(g, x, y) {
  soft(g, x + 1.6, y - 0.2, 3.6, 1.1, '#5a3a10', 0.45, 0.5);
  // the kettle's handle behind, its spout, then its body
  handle(g, [[x - 2.3, y - 4.4], [x - 5.2, y - 4.6], [x - 5, y - 1.4], [x - 2.6, y - 1.4]], '#2d1a10', 0.55);
  spout(g, [x + 2.3, y - 1.6], [x + 5.1, y - 5], 0.8, 0.42, across(g, x + 2, x + 5.5, ['#e89a5a', '#a4501f']));
  const h = 5.2;
  inked(g, (p) => belly(p, x, y, 6.8, h, 1.7), across(g, x - 3.4, x + 3.4, ['#f3b47c', '#cf6f3a', '#93401c', '#58220e']));
  g.save();
  g.beginPath();
  belly(g, x, y, 6.8, h, 1.7);
  g.clip();
  g.beginPath();
  g.moveTo(x + 3.3, y - 0.6);
  g.quadraticCurveTo(x + 3.6, y - 2.6, x + 1.9, y - 4.6);
  g.strokeStyle = 'rgba(246, 168, 112, 0.75)';
  g.lineWidth = 0.4;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y - h * 0.78, 3, 0.7, 0, 0, Math.PI);
  g.strokeStyle = 'rgba(70, 26, 10, 0.75)';
  g.lineWidth = 0.28;
  g.stroke();
  g.restore();
  // hammer marks, catching the light
  for (const [dx, dy, r] of [[-2, -1.4, 0.42], [-1.2, -2.8, 0.36], [-2.3, -3.2, 0.3], [-0.6, -1.2, 0.3], [0.4, -3.4, 0.3], [-1.5, -0.6, 0.3]]) {
    soft(g, x + dx, y + dy, r, r * 0.7, '#ffe3bf', 0.7, 0.08);
  }
  g.beginPath();
  g.moveTo(x - 2.2, y - 0.9);
  g.quadraticCurveTo(x - 2.7, y - 2.7, x - 1.7, y - 4.2);
  g.strokeStyle = 'rgba(255, 246, 228, 0.95)';
  g.lineWidth = 0.5;
  g.stroke();
  inked(g, (p) => p.ellipse(x, y - h, 1.75, 0.5, 0, 0, Math.PI * 2), '#8c4119', 0.24);
  // the porcelain pot sitting in the kettle's neck
  const top = y - h + 0.15;
  const ph = 3.6;
  handle(g, [[x - 1.4, top - 3], [x - 3.4, top - 3.1], [x - 3.2, top - 0.9], [x - 1.6, top - 0.7]], '#f4efe6', 0.34);
  spout(g, [x + 1.4, top - 1], [x + 3.4, top - 3.2], 0.5, 0.28, '#efe9df');
  inked(g, (p) => belly(p, x, top, 4.4, ph, 1.05), across(g, x - 2.2, x + 2.2, ['#ffffff', '#f6f2ea', '#d9dee6', '#a9b5c4']));
  // the painted flower on its belly, and the gold band at its shoulder
  const [fx, fy] = [x - 0.2, top - 1.5];
  for (const [dx, dy, a] of [[-0.75, 0.25, -0.5], [0.75, 0.25, 0.5]]) {
    g.save();
    g.translate(fx + dx, fy + dy);
    g.rotate(a);
    g.beginPath();
    g.ellipse(0, 0, 0.55, 0.22, 0, 0, Math.PI * 2);
    g.fillStyle = '#3f7d3a';
    g.fill();
    g.restore();
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    g.beginPath();
    g.ellipse(fx + Math.cos(a) * 0.34, fy + Math.sin(a) * 0.3, 0.32, 0.26, a, 0, Math.PI * 2);
    g.fillStyle = '#c8322a';
    g.fill();
  }
  g.beginPath();
  g.ellipse(fx, fy, 0.16, 0.14, 0, 0, Math.PI * 2);
  g.fillStyle = '#f2c14e';
  g.fill();
  g.beginPath();
  g.ellipse(x, top - ph + 0.35, 1.25, 0.34, 0, 0, Math.PI);
  g.strokeStyle = '#d4a032';
  g.lineWidth = 0.26;
  g.stroke();
  g.beginPath();
  g.moveTo(x - 1.4, top - 0.6);
  g.quadraticCurveTo(x - 1.9, top - 1.8, x - 1.05, top - 2.9);
  g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  g.lineWidth = 0.26;
  g.stroke();
  // its lid, and the knob on top
  inked(g, (p) => {
    p.moveTo(x - 1.2, top - ph);
    p.quadraticCurveTo(x, top - ph - 1.3, x + 1.2, top - ph);
    p.quadraticCurveTo(x, top - ph + 0.35, x - 1.2, top - ph);
    p.closePath();
  }, across(g, x - 1.2, x + 1.2, ['#ffffff', '#c9d1dc']), 0.24);
  inked(g, (p) => p.ellipse(x, top - ph - 1.15, 0.38, 0.32, 0, 0, Math.PI * 2), '#e2ad3f', 0.2);
}

/** A little brass bowl of sugar cubes. */
function sugar(g, x, y) {
  soft(g, x + 0.6, y + 0.1, 1.6, 0.5, '#5a3a10', 0.4, 0.3);
  for (const [dx, dy] of [[-0.55, -0.95], [0.45, -1.05], [0, -1.45], [-0.1, -0.75]]) {
    inked(g, (p) => p.rect(x + dx - 0.4, y + dy - 0.4, 0.8, 0.7), '#fffdf6', 0.14);
  }
  inked(g, (p) => {
    p.moveTo(x - 1.5, y - 0.9);
    p.quadraticCurveTo(x - 1.4, y + 0.35, x, y + 0.35);
    p.quadraticCurveTo(x + 1.4, y + 0.35, x + 1.5, y - 0.9);
    p.quadraticCurveTo(x, y - 0.5, x - 1.5, y - 0.9);
    p.closePath();
  }, across(g, x - 1.5, x + 1.5, ['#f6d98a', '#c9932f', '#8a5a1c']), 0.22);
}

/** Where the tray stands and how large the set is: the middle of the kilim, small enough that its pattern shows all round. */
const TRAY = [0.03, 0.03];
const SET = 0.8;

/** Draws about the tray's middle at the set's size. */
function atTray(g, draw) {
  const [tx, ty] = iso(...TRAY);
  g.save();
  g.translate(tx, ty);
  g.scale(SET, SET);
  draw();
  g.restore();
}

/** The tea set on its kilim, painted about the square's foot; the rug itself is laid with the ground. */
export function teaSet(g) {
  atTray(g, () => {
    tray(g, 0, 0, 8.4, 4.4);
    sugar(g, 3.4, -1.7);
    teapot(g, -2.6, 0.2);
    glass(g, 3.3, 0.5);
    glass(g, 0.9, 2.1);
  });
}

/** A breath of steam over the porcelain pot's spout, laid on after the set is inked so it stays a wisp. */
export function steam(g) {
  atTray(g, () => {
    g.beginPath();
    g.moveTo(1, -9.2);
    g.bezierCurveTo(0.2, -10.4, 1.8, -11.2, 0.9, -12.6);
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 0.4;
    g.lineCap = 'round';
    g.stroke();
  });
}
