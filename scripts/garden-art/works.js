// What a circle builds together, standing in the garden: the shared drawings (shared/src/art/circle-works.ts) laid on one
// square at the garden's scale. They are drawn at the garden's own slant, so nothing is redrawn here but the thin dark edge
// everything in the garden has round it.
import { MIDDLE_BELOW_FOOT } from './iso.js';

const WORKS = ['kani', 'pir', 'colan', 'kepir', 'tevn', 'kevokxane', 'koz', 'kela'];
/** The drawings' window and the point in it that is the middle of the square, in their own units, as in circle-works.ts. */
const VIEW = { x: -8, y: -22, side: 136 };
const FOOT = [60, 84];
const SCALE = 2.2;

/** The edge's colour and width, in the garden's units. */
const EDGE = '#3b3a26';
const EDGE_WIDE = 0.34;

const art = {};
const edges = {};

/** A drawing's silhouette in the edge's colour. */
function silhouette(image, px = 1024) {
  const canvas = new OffscreenCanvas(px, px);
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0, px, px);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = EDGE;
  g.fillRect(0, 0, px, px);
  return canvas;
}

/** Loads the drawings, handed to the painter by the export. */
export async function loadWorks(base) {
  for (const kind of WORKS) {
    const image = new Image();
    image.src = `${base}/work-${kind}.svg`;
    await image.decode();
    art[kind] = image;
    edges[kind] = silhouette(image);
  }
}

const work = (kind) => (ctx) => {
  const side = VIEW.side / SCALE;
  const [x, y] = [(VIEW.x - FOOT[0]) / SCALE, (VIEW.y - FOOT[1]) / SCALE + MIDDLE_BELOW_FOOT];
  ctx.save();
  ctx.globalAlpha *= 0.8;
  for (let i = 0; i < 12; i++) ctx.drawImage(edges[kind], x + Math.cos((i * Math.PI) / 6) * EDGE_WIDE, y + Math.sin((i * Math.PI) / 6) * EDGE_WIDE, side, side);
  ctx.restore();
  ctx.drawImage(art[kind], x, y, side, side);
};

export const WORK_PICTURES = Object.fromEntries(WORKS.map((kind) => [kind, work(kind)]));
