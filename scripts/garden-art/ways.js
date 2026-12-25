// The small pictures in the fold-out beside the garden's name, for ways that no single thing in the garden stands for: a
// piece of the hill in two seasons for its looks, and a paper plane for showing it to friends. Each is one cut-out about
// the origin, as large as the planter and the stones it stands beside.
import { curve, raisedBed, rng, stroke, wobblyEllipse } from './painter.js';
import { face } from './iso.js';
import { treeAt } from './scenery.js';
import { daisy } from './ground.js';

/** A round of turf with its earth below, an almond in blossom on one side and an autumn birch on the other. */
function seasons(ctx) {
  ctx.translate(0, -12);
  const top = wobblyEllipse(0, 0, 38, 17, 41, 0.03, 48);
  // one body of earth: the two faces share their paint and have no rim, so no seam shows where they meet
  const earth = { base: '#8a6039', light: '#8a6039', lightAlpha: 0, mottle: ['#a3754a', '#6e4a2e'], mottleSize: 6, seed: 5 };
  raisedBed(ctx, top, 9, {
    right: earth,
    left: earth,
    top: { base: '#6fb03f', light: '#a9d765', lightAt: [0.3, 0.25], lightSize: 0.7, shade: '#3f7a2c', shadeAlpha: 0.45, rim: '#4c8a30', rimWidth: 1.6, rimSoft: 0.8, rimAlpha: 0.7, mottle: ['#8cc653', '#5a9a37'], mottleSize: 7, seed: 9 },
  });
  stroke(ctx, top.filter(([, y]) => y > 0).map(([x, y]) => [x, y + 8.6]), '#4a2f1d', 1.1, 0.75);
  // blades along the edge, so the turf hangs a little over its earth
  const r = rng(23);
  for (const [x, y] of top) {
    if (y < 1) continue;
    for (let k = 0; k < 3; k++) stroke(ctx, curve(x + (r() - 0.5) * 3, y - 1.4, x, y + 1, x + (r() - 0.5) * 2, y + 1.6 + r() * 1.8, 4), r() < 0.5 ? '#5d9c39' : '#86c14f', 0.9);
  }
  treeAt(ctx, 'autumn', 16, -3, 0.82);
  treeAt(ctx, 'almond', -15, 4, 0.86);
  for (const [x, y] of [[4, 11], [15, 8.5], [24, 4.5]]) daisy(ctx, x, y, 0.95);
}

/** The app's own sign for sending, folded from paper: two wings lit from the upper left and the keel in shade between them. */
function plane(ctx) {
  const rim = { rim: '#6f8ba1', rimWidth: 1.2, rimSoft: 0.35, rimAlpha: 0.8 };
  const nose = [40, -62];
  face(ctx, [nose, [-17, -23], [-12, 4], [-1, -16]], { base: '#6c8ca4', light: '#8fadc2', lightAlpha: 0.6, ...rim });
  face(ctx, [nose, [-40, -36], [-17, -23]], { base: '#d5e3ec', light: '#ffffff', lightAt: [0.55, 0.2], lightSize: 0.8, ...rim });
  face(ctx, [nose, [-1, -16], [18, -4]], { base: '#b9cedb', light: '#eaf2f7', lightAt: [0.7, 0.2], lightSize: 0.9, ...rim });
}

export const WAY_PICTURES = { 'way-looks': seasons, 'way-share': plane };
