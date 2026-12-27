// The animals that joined the garden's first eight, painted by the same hand (visitors.js) and facing left like them: each
// true to the animal a Kurdish village knows, on the thing it is found on where its feet need one.
import { rng } from './painter.js';
import { blush, cut, eye, form, fringe, hair, line, outline, taper } from './visitors.js';

const P = (d) => new Path2D(d);

/** Canvas pixels per drawing unit, so a blur keeps its size however far the picture is scaled. */
const px = (g) => Math.hypot(g.getTransform().a, g.getTransform().b);

/** A bird's leg and spread toes, the far one darker. */
function leg(g, x, top, c, w = 0.2, reach = 1) {
  line(g, [[x + 0.12, top], [x - 0.02, top / 2], [x - 0.1, 0]], w, c);
  for (const [dx, dy] of [[-0.72, 0.05], [-0.5, 0.2], [0.36, 0.04]]) line(g, [[x - 0.1, 0], [x - 0.1 + dx * reach, dy]], w * 0.62, c);
}

/** One feather from its root, along its own axis: `w` its width, round at its end. */
function feather(g, x, y, a, len, w, o) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const f = P(`M 0 ${-w * 0.25} C ${len * 0.35} ${-w * 0.62} ${len * 0.85} ${-w * 0.6} ${len} 0 C ${len * 0.85} ${w * 0.6} ${len * 0.35} ${w * 0.62} 0 ${w * 0.25} Z`);
  form(g, f, [0, -w * 0.6, len, w * 0.6], o);
  line(g, [[len * 0.12, 0], [len * 0.82, 0]], 0.04, o.vein ?? '#ffffff', 0.25);
  g.restore();
}

/** A few blades of grass at a foot. */
function tuft(g, x, y, n, r, spread = 1) {
  for (let i = 0; i < n; i++) hair(g, x + (r() - 0.5) * spread, y, -Math.PI / 2 + (r() - 0.5) * 0.9, 0.5 + r() * 0.5, 0.15, r() < 0.5 ? '#6f9a40' : '#8ab650');
}

/** A chick: a ball of yellow down with a short bill, looking at its mother. */
export function chick(g, x, y, k, flip, r) {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -k : k, k);
  for (const dx of [-0.25, 0.3]) {
    line(g, [[dx, -0.55], [dx, 0]], 0.11, '#d98a3a');
    for (const t of [-0.3, 0.14]) line(g, [[dx, 0], [dx + t, 0.06]], 0.08, '#d98a3a');
  }
  const body = outline([[-1.0, -2.75], [-0.35, -3.0], [0.15, -2.6], [0.35, -2.05], [0.95, -1.9], [1.35, -1.55], [1.1, -0.85], [0.4, -0.45], [-0.45, -0.5], [-1.05, -1.05], [-1.1, -1.7], [-1.3, -2.25]]);
  form(g, body.path, [-1.3, -3.0, 1.35, -0.45], { base: '#f3d27a', light: '#fff3c0', lightAt: [0.3, 0.2], shade: '#cf9a44', shadeFrom: [0.35, 0.3], shadeTo: [0.8, 1.1] });
  fringe(g, body, 0, 120, { len: 0.22, width: 0.16, colour: 'under', fallback: '#f3d27a', soft: 0.02, fall: 0.3, jitter: 0.6 }, r);
  taper(g, [[0.0, -1.65], [0.5, -1.75], [0.9, -1.5], [1.0, -1.2]], [0.05, 0.3, 0.04], '#e3b45a', 0.8);
  form(g, P('M -1.15 -2.5 L -1.68 -2.28 L -1.18 -2.1 Z'), [-1.68, -2.5, -1.15, -2.1], { base: '#e0913f', light: '#ffc47a', shade: '#b56a26' });
  eye(g, -0.72, -2.42, 0.15);
  g.restore();
}

/** A village rooster crowing: green tail feathers arched over his back, a golden neck, his bill open. */
export function rooster(whole, part) {
  const r = rng(77);
  const to = cut(whole, part);
  let g = to('legs');
  leg(g, 1.15, -2.7, '#b87f2c', 0.3, 1.2);
  g = to('body');
  // the tail, long feathers that rise and bow over, each with a sheen along its back
  const tail = [
    [[2.2, -5.6], [4.4, -6.6], [6.0, -5.6], [6.4, -3.0]], [[2.2, -5.9], [4.6, -7.9], [7.0, -7.2], [7.6, -4.2]], [[2.1, -6.2], [4.4, -9.4], [7.4, -9.2], [8.4, -5.8]],
    [[2.0, -6.4], [3.8, -10.8], [6.8, -11.6], [8.3, -8.2]], [[1.8, -6.6], [2.9, -11.4], [5.2, -13.0], [6.9, -10.6]],
  ];
  tail.forEach((c, i) => {
    taper(g, c, [0.7, 1.55, 0.16], ['#1c2f2b', '#214038', '#1b3a34', '#24483d', '#1f3d35'][i]);
    taper(g, c.map(([x, y]) => [x + 0.1, y - 0.3]), [0.1, 0.34, 0.05], '#5f9a7c', 0.75);
  });
  const bird = outline([[-2.75, -11.2], [-2.0, -11.35], [-1.4, -10.7], [-1.1, -9.4], [-0.6, -8.0], [0.5, -6.9], [1.9, -6.6], [3.0, -6.2], [3.2, -4.9], [2.5, -3.3], [1.0, -2.3], [-0.9, -2.3], [-2.4, -3.2], [-3.25, -4.8], [-3.3, -6.5], [-2.95, -8.1], [-2.95, -9.6], [-3.1, -10.6]]);
  form(g, bird.path, [-3.4, -11.4, 3.3, -2.2], { base: '#8d3f26', light: '#c8683c', lightAt: [0.2, 0.35], lightSize: 0.5, shade: '#451c16', shadeFrom: [0.35, 0.35], shadeTo: [0.75, 1.1] });
  const strands = (count, spread, y0, y1, lean, long) => {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = spread[0] + r() * (spread[1] - spread[0]) + t * spread[2];
      const y = y0 + t * (y1 - y0);
      const a = Math.PI / 2 + lean(x) + (r() - 0.5) * 0.18;
      const len = long * (0.8 + r() * 0.4);
      const at = (k) => [x + Math.cos(a) * len * k, y + Math.sin(a) * len * k];
      taper(g, [at(0), at(0.33), at(0.7), at(1)], [0.12, 0.3, 0.03], ['#f2c160', '#e09a3c', '#f7d98a', '#c97a2e'][Math.floor(r() * 4)], 0.9);
    }
  };
  g.save();
  g.clip(bird.path);
  blush(g, -1.6, -3.4, 2.2, 1.3, '#2c1a1c', 0.7, 0.4);
  // the saddle over his rump, then the cape of the neck from the head down to the shoulders
  strands(34, [0.7, 2.6, 0.2], -6.6, -5.8, () => -0.5, 1.7);
  strands(110, [-3.0, -1.3, 0.5], -10.6, -6.6, (x) => (x + 2.0) * -0.3, 1.5);
  g.restore();
  g = to('legs');
  leg(g, -0.45, -2.5, '#dfa23e', 0.34, 1.25);
  g = to('body');
  const wing = P('M -1.2 -5.6 C 0.2 -6.2 2.0 -5.9 2.9 -5.0 C 3.3 -4.6 3.1 -3.9 2.6 -3.7 C 1.5 -3.2 0.2 -3.3 -0.7 -3.9 C -1.4 -4.35 -1.7 -5.2 -1.2 -5.6 Z');
  form(g, wing, [-1.6, -6.2, 3.3, -3.2], { base: '#a34e2a', light: '#dd8a4c', lightAt: [0.25, 0.2], shade: '#55231a', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#4a2017', edgeWidth: 0.08 });
  g.save();
  g.clip(wing);
  taper(g, [[-0.9, -4.2], [0.3, -4.75], [1.8, -4.7], [3.1, -4.2]], [0.5, 0.85, 0.5], '#21443a');
  taper(g, [[-0.7, -4.45], [0.4, -4.95], [1.8, -4.95], [3.0, -4.5]], [0.06, 0.16, 0.06], '#6aa886', 0.8);
  g.restore();
  // the open bill, the comb and the wattles, then the eye in its red skin
  form(g, P('M -2.95 -10.95 C -3.5 -11.35 -4.15 -11.45 -4.7 -11.25 C -4.25 -10.95 -3.7 -10.65 -3.05 -10.5 Z'), [-4.7, -11.5, -2.95, -10.5], { base: '#e3a748', light: '#ffd98e', lightAt: [0.4, 0.2], shade: '#a8691f' });
  form(g, P('M -3.0 -10.35 C -3.55 -10.3 -4.0 -10.1 -4.3 -9.75 C -3.8 -9.75 -3.3 -9.8 -2.9 -9.95 Z'), [-4.3, -10.4, -2.9, -9.7], { base: '#cf8f38', light: '#f3c273', shade: '#94591a' });
  const comb = outline([[-3.15, -11.15], [-3.55, -11.9], [-3.35, -12.5], [-2.95, -12.0], [-2.85, -12.95], [-2.35, -12.25], [-2.0, -13.05], [-1.65, -12.15], [-1.15, -12.6], [-1.05, -11.7], [-0.75, -11.7], [-1.15, -10.85], [-2.2, -11.1]]);
  form(g, comb.path, [-3.5, -13, -0.8, -10.9], { base: '#d03a2d', light: '#f47f66', lightAt: [0.35, 0.25], shade: '#8f1f1b', shadeFrom: [0.5, 0.2], shadeTo: [0.6, 1.1] });
  for (const [x, k] of [[-2.55, 0.85], [-2.95, 1]]) {
    g.save();
    g.translate(x, -9.95);
    g.scale(k, k);
    form(g, P('M -0.2 0 C -0.65 0.5 -0.7 1.6 -0.2 1.85 C 0.35 1.85 0.45 0.8 0.3 0 Z'), [-0.7, 0, 0.45, 1.85], { base: '#c9372b', light: '#f07a63', lightAt: [0.35, 0.3], shade: '#8a1f1b' });
    g.restore();
  }
  blush(g, -2.3, -10.45, 0.6, 0.5, '#d24a3a', 0.85, 0.1);
  eye(g, -2.35, -10.55, 0.24, { iris: '#c9782a' });
}

/** A village hen with two chicks: russet and speckled, her red comb up, yellow feet. */
export function hen(whole, part) {
  const r = rng(121);
  const to = cut(whole, part);
  const YELLOW = '#dfa23e';
  let g = to('legs');
  leg(g, 1.25, -2.4, '#b87f2c', 0.26, 1.15);
  g = to('body');
  // the tail, a fan of dark feathers behind her
  for (const [a, len, c] of [[-1.42, 3.0, '#3f2c26'], [-1.14, 3.35, '#4a3229'], [-0.86, 3.3, '#54382b'], [-0.58, 2.9, '#5f3f2e'], [-0.3, 2.4, '#6b4630']]) {
    feather(g, 2.3, -5.0, a, len, 1.15, { base: c, light: '#9a6a48', lightAt: [0.5, 0.2], lightAlpha: 0.7, shade: '#241713', shadeFrom: [0.4, 0.3], shadeTo: [0.9, 1.1], vein: '#c49a72' });
  }
  const bird = outline([[-3.2, -8.25], [-2.45, -8.85], [-1.6, -8.5], [-1.2, -7.6], [-0.85, -6.6], [0.2, -5.95], [1.6, -5.95], [2.9, -6.0], [3.6, -5.0], [3.45, -3.5], [2.5, -2.2], [0.9, -1.55], [-0.9, -1.6], [-2.6, -2.5], [-3.5, -4.0], [-3.55, -5.6], [-3.2, -6.7], [-3.3, -7.5]]);
  form(g, bird.path, [-3.6, -8.9, 3.7, -1.5], { base: '#b0693a', light: '#e2a468', lightAt: [0.22, 0.3], lightSize: 0.5, shade: '#6d3a22', shadeFrom: [0.35, 0.3], shadeTo: [0.75, 1.1] });
  g.save();
  g.clip(bird.path);
  // the long feathers of the neck, golden, falling over the breast and the back
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    const x = -3.3 + r() * 2.7;
    const y = -7.7 + t * 2.7;
    const a = Math.PI / 2 + (x + 1.8) * -0.28 + (r() - 0.5) * 0.2;
    const len = 1.0 + r() * 0.4;
    const c = r() < 0.5 ? '#eab270' : '#c67c42';
    taper(g, [[x, y], [x + Math.cos(a) * len * 0.3, y + Math.sin(a) * len * 0.3], [x + Math.cos(a) * len * 0.7, y + Math.sin(a) * len * 0.7], [x + Math.cos(a) * len, y + Math.sin(a) * len]], [0.01, 0.2, 0.01], c, 0.55);
  }
  // the speckles of the breast and flank, small half moons one row under another
  for (let row = 0; row < 7; row++) {
    for (let k = 0; k < 9; k++) {
      const [x, y] = [-3.4 + k * 0.62 + (row % 2) * 0.31 + (r() - 0.5) * 0.14, -4.9 + row * 0.52 + (r() - 0.5) * 0.1];
      if (x > 0.6 + row * 0.35 && y < -3.4) continue;
      line(g, [[x - 0.13, y - 0.05], [x, y + 0.08], [x + 0.13, y - 0.05]], 0.1, '#f7e2c2', 0.62);
    }
  }
  blush(g, 0.4, -1.6, 2.4, 0.5, '#e8c49a', 0.55, 0.35);
  g.restore();
  g = to('legs');
  leg(g, -0.35, -2.1, YELLOW, 0.28, 1.2);
  g = to('body');
  // the folded wing with two rows of pale tips
  const wing = P('M -1.35 -5.15 C 0.1 -5.7 2.2 -5.45 3.35 -4.6 C 3.75 -4.25 3.55 -3.6 3.0 -3.4 C 1.8 -2.85 0.2 -2.95 -0.75 -3.5 C -1.5 -3.95 -1.8 -4.8 -1.35 -5.15 Z');
  form(g, wing, [-1.7, -5.7, 3.75, -2.9], { base: '#9a5630', light: '#cf8a54', lightAt: [0.25, 0.2], shade: '#58301e', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#5a3220', edgeWidth: 0.22 });
  g.save();
  g.clip(wing);
  for (const [y, x0, x1] of [[-4.75, -0.9, 2.6], [-4.15, -0.6, 3.1], [-3.55, 0.0, 2.9]]) {
    for (let x = x0; x < x1; x += 0.56) line(g, [[x - 0.26, y - 0.05], [x, y + 0.16], [x + 0.28, y - 0.03]], 0.09, '#f2d3a6', 0.6);
  }
  g.restore();
  // the comb, the wattle and the short bill, then the eye in its red skin
  const comb = outline([[-3.05, -8.45], [-3.2, -9.0], [-2.95, -9.45], [-2.7, -9.05], [-2.5, -9.75], [-2.15, -9.15], [-1.85, -9.6], [-1.65, -9.0], [-1.35, -9.15], [-1.4, -8.45], [-2.2, -8.55]]);
  form(g, comb.path, [-3.2, -9.8, -1.3, -8.4], { base: '#c83a2e', light: '#ef7a62', lightAt: [0.35, 0.25], shade: '#8a201c', shadeFrom: [0.5, 0.2], shadeTo: [0.6, 1.1] });
  form(g, P('M -3.2 -7.35 C -3.55 -6.95 -3.55 -6.2 -3.15 -6.1 C -2.75 -6.05 -2.7 -6.75 -2.85 -7.3 Z'), [-3.55, -7.4, -2.7, -6.05], { base: '#c83a2e', light: '#ee7862', lightAt: [0.35, 0.3], shade: '#8a201c' });
  form(g, P('M -3.2 -8.0 C -3.65 -8.0 -4.0 -7.75 -4.2 -7.35 C -3.85 -7.4 -3.5 -7.35 -3.2 -7.3 Z'), [-4.2, -8.0, -3.2, -7.3], { base: '#e0a146', light: '#ffd48a', lightAt: [0.4, 0.2], shade: '#a86c24' });
  blush(g, -2.55, -7.75, 0.5, 0.42, '#cf4a3a', 0.75, 0.1);
  eye(g, -2.6, -7.82, 0.21, { iris: '#7a4a1e' });
  g = to('chicks');
  chick(g, -5.2, 0.05, 0.92, true, r);
  chick(g, 4.6, 0.1, 0.84, false, r);
}

/** A marsh frog sitting on a flat stone: half turned to us: a wide flat head with a large dark eye at each side of it, fresh green with darker spots, cream from its mouth to its belly. */
export function frog(whole, part) {
  const r = rng(132);
  const to = cut(whole, part);
  let g = to('stone');
  const stone = outline([[-5.6, -0.75], [-4.5, -1.35], [-1.8, -1.55], [1.6, -1.5], [4.2, -1.2], [4.9, -0.55], [4.1, 0.05], [1.2, 0.3], [-2.4, 0.3], [-5.0, 0.0]]);
  form(g, stone.path, [-5.6, -1.55, 4.9, 0.3], { base: '#a9aca4', light: '#dcded4', lightAt: [0.3, 0.1], shade: '#6b716c', shadeFrom: [0.45, 0.3], shadeTo: [0.55, 1.1], edge: '#5f6660', edgeWidth: 0.2 });
  g.save();
  g.clip(stone.path);
  for (let i = 0; i < 26; i++) blush(g, -5.2 + r() * 9.8, -1.4 + r() * 1.6, 0.14 + r() * 0.2, 0.07 + r() * 0.08, r() < 0.5 ? '#7c827a' : '#e6e8dc', 0.4, 0.05);
  blush(g, 0.4, -1.2, 3.0, 0.3, '#5c655c', 0.5, 0.2);
  g.restore();
  tuft(g, -5.1, 0.2, 5, r, 0.9);
  tuft(g, 4.4, 0.15, 6, r, 1.0);
  const skin = (path, box, dark) =>
    form(g, path, box, { base: dark ? '#5a8a3a' : '#76ab45', light: '#c0de7c', lightAt: [0.3, 0.2], lightAlpha: dark ? 0.3 : 0.9, shade: '#3c6530', shadeFrom: [0.35, 0.3], shadeTo: [0.8, 1.1], edge: '#3f6a30', edgeWidth: 0.2 });
  // four long toes spread flat on the stone, round at their tips
  const toes = (x, y, k, dark) => {
    for (const [dx, dy] of [[-0.92, -0.02], [-0.72, 0.27], [-0.2, 0.42], [0.3, 0.26]]) {
      const tip = [x + dx * k, y + dy * k];
      line(g, [[x, y - 0.06], [x + dx * k * 0.5, y + dy * k * 0.3], tip], 0.2 * k, dark ? '#4c7a34' : '#69a03f');
      blush(g, tip[0], tip[1], 0.15 * k, 0.12 * k, dark ? '#5a8a3a' : '#86b954', 1, 0.01);
    }
  };
  // an eye stands up from the side of the head on a round lid, which melts into the head at its foot
  const lid = (x, y, rx, ry, dark) => {
    const spare = document.createElement('canvas');
    spare.width = g.canvas.width;
    spare.height = g.canvas.height;
    const s = spare.getContext('2d');
    s.setTransform(g.getTransform());
    const path = new Path2D();
    path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    form(s, path, [x - rx, y - ry, x + rx, y + ry], { base: dark ? '#6a9d40' : '#86b951', light: '#c8e486', lightAt: [0.4, 0.12], lightAlpha: dark ? 0.5 : 0.9 });
    const foot = s.createLinearGradient(0, y - ry * 0.1, 0, y + ry * 0.75);
    foot.addColorStop(0, 'rgba(0, 0, 0, 0)');
    foot.addColorStop(1, 'rgba(0, 0, 0, 1)');
    s.globalCompositeOperation = 'destination-out';
    s.fillStyle = foot;
    s.fillRect(x - rx - 1, y - ry * 0.1, rx * 2 + 2, ry * 1.4);
    g.save();
    g.resetTransform();
    g.drawImage(spare, 0, 0);
    g.restore();
  };
  g = to('body');
  lid(-4.12, -5.6, 0.66, 0.84, true);
  // the far front leg, set outside the chest
  skin(outline([[-3.55, -3.6], [-3.0, -3.1], [-3.35, -2.3], [-3.6, -1.6], [-3.65, -1.15], [-4.3, -1.15], [-4.3, -1.75], [-4.2, -2.5], [-4.05, -3.2]]).path, [-4.35, -3.7, -2.9, -1.1], true);
  toes(-4.0, -1.14, 0.82, true);
  // the wide head, the back falling away behind it to the haunch, and the round belly between the front legs
  const body = outline([[-4.62, -4.7], [-4.3, -5.35], [-3.4, -5.72], [-2.2, -5.78], [-0.9, -5.5], [0.5, -4.85], [2.0, -3.9], [3.2, -2.75], [3.6, -1.7], [2.2, -1.2], [0.0, -1.15], [-2.0, -1.12], [-3.3, -1.3], [-3.8, -2.2], [-3.75, -3.2], [-4.35, -4.0]]);
  skin(body.path, [-4.7, -5.8, 3.6, -1.1]);
  g.save();
  g.clip(body.path);
  // cream from under the mouth down the belly, flat as a cut piece
  const cream = P('M -4.6 -4.36 C -3.9 -4.62 -2.4 -4.66 -1.15 -4.12 C -0.75 -3.9 -0.62 -3.4 -0.72 -2.8 C -0.8 -2.1 -0.85 -1.5 -0.6 -1.0 L -4.2 -1.0 L -4.9 -3.6 Z');
  form(g, cream, [-4.6, -4.6, -0.6, -1.0], { base: '#eceec8', light: '#fbfbe6', lightAt: [0.45, 0.35], shade: '#a9bf78', shadeFrom: [0.5, 0.55], shadeTo: [0.75, 1.15] });
  taper(g, [[-0.2, -5.12], [0.9, -4.55], [2.0, -3.65], [2.85, -2.75]], [0.04, 0.2, 0.04], '#d9ec9c', 0.6);
  for (const [x, y, rx, ry, a] of [[-2.75, -5.35, 0.62, 0.2, 0.02], [0.0, -4.3, 0.4, 0.27, 0.5], [0.85, -3.72, 0.4, 0.26, 0.6], [-0.1, -3.45, 0.26, 0.2, 0.4], [2.35, -3.15, 0.26, 0.18, 0.8]]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    blush(g, 0, 0, rx, ry, '#3f6b2c', 0.7, 0.06);
    g.restore();
  }
  g.restore();
  lid(-1.32, -5.52, 0.98, 0.94);
  // the folded hind leg over the flank and its long foot on the stone
  const thigh = outline([[0.2, -1.6], [0.15, -2.6], [0.9, -3.35], [2.0, -3.3], [3.1, -2.6], [3.75, -1.7], [3.6, -1.15], [2.4, -1.0], [1.0, -1.05]]);
  skin(thigh.path, [0.1, -3.4, 3.8, -1.0]);
  g.save();
  g.clip(thigh.path);
  for (const [x, y] of [[1.1, -2.55], [2.0, -2.35], [2.75, -1.95]]) blush(g, x, y, 0.42, 0.18, '#3f6b2c', 0.75, 0.07);
  g.restore();
  skin(P('M 3.3 -1.35 C 2.4 -1.45 1.2 -1.4 0.3 -1.25 C -0.05 -1.15 -0.05 -0.95 0.3 -0.92 L 2.9 -0.88 C 3.5 -0.9 3.8 -1.25 3.3 -1.35 Z'), [-0.1, -1.45, 3.7, -0.88]);
  toes(0.4, -1.06, 1);
  // the near front leg, from its round shoulder down to the stone
  const arm = outline([[-0.95, -3.7], [-0.3, -3.45], [-0.1, -2.75], [-0.6, -2.05], [-0.95, -1.5], [-1.1, -1.0], [-1.85, -1.0], [-1.75, -1.65], [-1.5, -2.4], [-1.4, -3.15]]);
  skin(arm.path, [-1.9, -3.75, 0, -0.95]);
  g.save();
  g.clip(arm.path);
  for (const [x, y, k] of [[-0.75, -3.0, 1], [-1.05, -2.25, 0.7]]) blush(g, x, y, 0.24 * k, 0.17 * k, '#3f6b2c', 0.65, 0.06);
  g.restore();
  toes(-1.5, -1.04, 0.95);
  // the long calm mouth to under the near eye, and two nostrils
  line(g, [[-4.58, -4.42], [-4.1, -4.6], [-3.3, -4.68], [-2.4, -4.6], [-1.6, -4.34], [-1.1, -4.1]], 0.09, '#2f5224', 0.9);
  blush(g, -1.06, -4.08, 0.1, 0.08, '#2f5224', 0.9, 0.01);
  for (const x of [-3.72, -3.2]) blush(g, x, -5.0, 0.075, 0.06, '#2c4a22', 0.9, 0.01);
  // each eye one dark bead, brown at its foot, with the sky in it
  const bead = (x, y, rx, ry) => {
    const path = new Path2D();
    path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#17120f';
    g.fill(path);
    g.save();
    g.clip(path);
    blush(g, x, y + ry * 0.72, rx * 0.72, ry * 0.42, '#6d5440', 0.75, 0.05);
    g.restore();
    blush(g, x - rx * 0.22, y - ry * 0.4, rx * 0.42, ry * 0.3, '#ffffff', 0.97, 0.01);
  };
  g = to('farEye');
  bead(-4.36, -5.55, 0.34, 0.54);
  g = to('eye');
  bead(-1.42, -5.5, 0.64, 0.68);
}

/** A drake standing: green head over a white ring, chestnut breast, grey flanks, the blue mark in his wing, orange feet. */
export function duck(whole, part) {
  const r = rng(143);
  const to = cut(whole, part);
  let g = to('farFoot');
  const ORANGE = '#e08434';
  const foot = (x, c) => {
    line(g, [[x + 0.2, -1.9], [x, 0]], 0.26, c);
    form(g, P(`M ${x + 0.12} -0.22 C ${x - 0.3} -0.25 ${x - 0.85} -0.1 ${x - 1.05} 0.1 L ${x - 0.55} 0.14 L ${x - 0.35} 0.24 L ${x - 0.05} 0.14 L ${x + 0.25} 0.16 Z`), [x - 1.05, -0.25, x + 0.25, 0.24], { base: c, light: '#ffbf78', lightAt: [0.3, 0.2], lightAlpha: 0.7, shade: '#a85818' });
  };
  foot(1.55, '#c06a26');
  g = to('body');
  // the tail: white feathers, and the black curl over them
  form(g, P('M 3.7 -4.2 C 4.7 -4.55 5.6 -4.75 6.3 -4.7 C 6.1 -4.1 5.2 -3.3 3.9 -2.8 Z'), [3.7, -4.75, 6.3, -2.8], { base: '#ece8df', light: '#ffffff', shade: '#a7a69f', shadeFrom: [0.4, 0.2], shadeTo: [0.7, 1.1] });
  for (const y of [-4.25, -3.8]) line(g, [[4.2, y + 0.15], [5.0, y], [5.7, y - 0.28]], 0.05, '#a7a69f', 0.7);
  const body = outline([[-3.1, -4.9], [-2.2, -5.35], [-0.6, -5.3], [1.6, -5.15], [3.5, -4.75], [4.6, -4.0], [4.3, -2.9], [3.0, -1.9], [1.0, -1.4], [-1.2, -1.5], [-2.8, -2.3], [-3.6, -3.6]]);
  form(g, body.path, [-3.6, -5.4, 4.6, -1.4], { base: '#c9c5bb', light: '#f2efe6', lightAt: [0.35, 0.3], shade: '#87867f', shadeFrom: [0.35, 0.3], shadeTo: [0.65, 1.1] });
  g.save();
  g.clip(body.path);
  blush(g, -2.6, -3.7, 1.5, 1.8, '#74402a', 0.95, 0.4);
  blush(g, -3.2, -4.2, 0.6, 0.9, '#a5623e', 0.6, 0.3);
  // the fine grey lines of the flank
  for (let i = 0; i < 22; i++) {
    const x = -0.9 + i * 0.22;
    line(g, [[x, -2.9 + r() * 0.1], [x + 0.12, -2.4], [x + 0.02, -1.75]], 0.04, '#7f7e78', 0.35);
  }
  blush(g, 4.0, -3.4, 0.8, 1.0, '#26231f', 0.95, 0.12);
  g.restore();
  taper(g, [[3.9, -4.5], [4.6, -5.2], [5.35, -5.6], [5.0, -4.85]], [0.42, 0.3, 0.1], '#26231f');
  g = to('foot');
  foot(0.0, ORANGE);
  g = to('body');
  // the wing, brown-grey over the back, with its blue mark between two white lines
  const wing = P('M -1.3 -4.95 C 0.4 -5.6 2.9 -5.3 4.5 -4.35 C 4.85 -4.05 4.7 -3.75 4.2 -3.65 C 2.7 -3.1 0.5 -2.95 -0.6 -3.4 C -1.5 -3.8 -1.8 -4.6 -1.3 -4.95 Z');
  form(g, wing, [-1.7, -5.6, 4.8, -3.0], { base: '#9d9184', light: '#d2c8b8', lightAt: [0.25, 0.15], shade: '#5e564c', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#5c554c', edgeWidth: 0.2 });
  g.save();
  g.clip(wing);
  for (const [y, x0, x1] of [[-4.75, -0.8, 2.6], [-4.25, -0.7, 1.5]]) for (let x = x0; x < x1; x += 0.62) line(g, [[x - 0.28, y - 0.04], [x, y + 0.16], [x + 0.3, y - 0.02]], 0.06, '#e6ddcf', 0.6);
  g.restore();
  const mark = P('M 1.35 -3.95 C 2.1 -4.0 2.9 -4.0 3.5 -4.0 L 3.05 -3.35 C 2.4 -3.25 1.7 -3.2 1.1 -3.22 Z');
  form(g, mark, [1.1, -4.0, 3.5, -3.2], { base: '#2f6ab0', light: '#7fb6ea', lightAt: [0.4, 0.2], shade: '#1c4478' });
  line(g, [[1.42, -4.03], [2.4, -4.08], [3.42, -4.05]], 0.12, '#f7f4ec');
  line(g, [[1.12, -3.16], [2.1, -3.17], [2.98, -3.3]], 0.12, '#f7f4ec');
  g = to('head');
  // the neck and the green head as one, the white ring under them, and the broad flat bill
  const head = outline([[-3.95, -7.85], [-3.4, -8.55], [-2.55, -8.7], [-1.8, -8.25], [-1.55, -7.4], [-1.6, -6.4], [-1.4, -5.55], [-2.2, -5.1], [-3.2, -5.15], [-3.3, -6.0], [-3.35, -6.75], [-3.85, -7.2]]);
  form(g, head.path, [-3.95, -8.7, -1.4, -5.1], { base: '#1f6d48', light: '#5fbb82', lightAt: [0.35, 0.22], lightSize: 0.5, shade: '#103a2a', shadeFrom: [0.35, 0.3], shadeTo: [0.95, 1.05] });
  g.save();
  g.clip(head.path);
  taper(g, [[-3.6, -5.62], [-2.9, -5.3], [-2.0, -5.3], [-1.1, -5.68]], [0.3, 0.34, 0.3], '#f7f4ec');
  g.restore();
  form(g, P('M -3.72 -7.85 C -4.3 -7.75 -4.9 -7.4 -5.5 -7.3 C -5.85 -7.22 -5.85 -6.95 -5.5 -6.9 C -4.9 -6.85 -4.2 -6.9 -3.68 -7.0 Z'), [-5.8, -7.85, -3.65, -6.85], { base: '#e3b23c', light: '#ffe08a', lightAt: [0.45, 0.15], shade: '#a8781e', shadeFrom: [0.5, 0.2], shadeTo: [0.5, 1.1] });
  line(g, [[-5.55, -7.06], [-4.7, -7.12], [-3.95, -7.2]], 0.05, '#8a621a', 0.8);
  blush(g, -4.35, -7.55, 0.09, 0.05, '#7a5616', 0.8, 0.01);
  eye(g, -2.95, -7.75, 0.2, { iris: '#4a3018' });
}

/** A ladybird on a broad leaf: a round red back with seven black spots, white cheeks on a black head. */
export function ladybird(whole, part) {
  const r = rng(154);
  const to = cut(whole, part);
  let g = to('leaf');
  // the leaf arching from its stalk, its veins paler than itself
  line(g, [[4.9, 0.05], [5.1, -1.6], [4.0, -2.5]], 0.24, '#5d8a3c');
  tuft(g, 4.9, 0.1, 7, r, 1.2);
  const leaf = outline([[4.6, -2.55], [3.2, -3.4], [0.8, -3.55], [-1.8, -3.1], [-4.0, -2.2], [-5.9, -0.95], [-4.2, -0.85], [-2.0, -0.7], [0.6, -0.75], [3.0, -1.3], [4.3, -1.95]]);
  form(g, leaf.path, [-5.9, -3.6, 4.6, -0.7], { base: '#6da345', light: '#b4d878', lightAt: [0.35, 0.15], shade: '#3e6d31', shadeFrom: [0.45, 0.3], shadeTo: [0.55, 1.1], edge: '#3f6b30', edgeWidth: 0.22 });
  g.save();
  g.clip(leaf.path);
  line(g, [[4.5, -2.5], [0.4, -2.35], [-5.7, -1.0]], 0.13, '#c6e294', 0.9);
  for (const [x, y, dx, dy] of [[3.0, -2.45, -1.3, -0.95], [1.1, -2.3, -1.5, -1.0], [-0.9, -2.0, -1.5, -0.9], [2.4, -2.4, -1.4, 0.95], [0.4, -2.2, -1.5, 1.1], [-1.7, -1.85, -1.4, 0.8]]) line(g, [[x, y], [x + dx * 0.6, y + dy * 0.45], [x + dx, y + dy]], 0.07, '#b2d582', 0.75);
  blush(g, -0.4, -2.35, 3.0, 0.5, '#2f5627', 0.5, 0.25);
  g.restore();
  // six short legs on the leaf
  g = to('legs');
  for (const [x, dx] of [[-2.15, -0.75], [-0.5, -0.45], [1.3, 0.6]]) line(g, [[x, -3.1], [x + dx * 0.7, -2.85], [x + dx, -2.35]], 0.2, '#1d1714');
  g = to('body');
  const head = outline([[-2.2, -5.1], [-3.0, -5.0], [-3.7, -4.4], [-3.85, -3.6], [-3.4, -2.95], [-2.4, -2.75], [-1.7, -3.4], [-1.7, -4.5]]);
  form(g, head.path, [-3.85, -5.1, -1.7, -2.75], { base: '#241d1a', light: '#6a5d56', lightAt: [0.35, 0.2], lightSize: 0.45, shade: '#0e0b0a' });
  for (const [a, b] of [[[-3.05, -4.95], [-3.55, -6.0]], [[-2.55, -5.05], [-2.7, -6.2]]]) {
    line(g, [a, [(a[0] + b[0]) / 2 + 0.12, (a[1] + b[1]) / 2], b], 0.12, '#241d1a');
    blush(g, b[0], b[1], 0.16, 0.14, '#241d1a', 1, 0.01);
  }
  form(g, P('M -2.55 -4.7 C -2.2 -4.75 -1.9 -4.5 -1.95 -4.1 C -2.1 -3.8 -2.6 -3.95 -2.75 -4.25 C -2.8 -4.5 -2.7 -4.65 -2.55 -4.7 Z'), [-2.8, -4.75, -1.9, -3.8], { base: '#f5efe2', light: '#ffffff', shade: '#c9bda6' });
  // the red back, split down its middle, the spots following its round
  const shell = P('M -2.25 -3.0 C -2.55 -4.9 -1.2 -6.75 0.9 -6.85 C 3.0 -6.9 4.35 -5.2 4.2 -3.35 C 4.15 -2.75 3.7 -2.5 3.0 -2.5 L -1.6 -2.55 C -2.0 -2.55 -2.2 -2.7 -2.25 -3.0 Z');
  form(g, shell, [-2.55, -6.9, 4.35, -2.5], { base: '#cf3a2a', light: '#f58a68', lightAt: [0.32, 0.2], lightSize: 0.5, shade: '#861d1a', shadeFrom: [0.4, 0.3], shadeTo: [0.8, 1.1], edge: '#741a18', edgeWidth: 0.26 });
  g.save();
  g.clip(shell);
  taper(g, [[-1.85, -4.9], [-0.2, -5.75], [2.2, -5.7], [4.25, -3.9]], [0.1, 0.14, 0.08], '#5e1613', 0.9);
  for (const [x, y, rx, ry, a] of [[-1.55, -5.0, 0.42, 0.34, 0.5], [0.35, -4.45, 0.62, 0.6, 0], [2.35, -4.3, 0.55, 0.58, 0.3], [-0.95, -3.45, 0.5, 0.42, 0], [1.35, -3.15, 0.56, 0.42, 0], [0.55, -6.45, 0.6, 0.26, 0.05], [2.75, -5.85, 0.48, 0.26, 0.55]]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    blush(g, 0, 0, rx, ry, '#1f1714', 0.96, 0.035);
    g.restore();
  }
  blush(g, 0.0, -6.0, 0.9, 0.22, '#ffd9c4', 0.55, 0.16);
  g.restore();
  eye(g, -3.05, -3.95, 0.3, { ring: '#f5efe2', ringSize: 1.45 });
  line(g, [[-3.6, -3.35], [-3.3, -3.12], [-2.95, -3.15]], 0.06, '#c9bda6', 0.8);
}

/** A woodpecker standing on a young almond's branch: black and white, a red nape, red under the tail. */
export function woodpecker(whole, part) {
  const r = rng(165);
  whole.save();
  whole.translate(-1.1, 0);
  const to = cut(whole, part);
  let g = to('branch');
  const BARK = '#7d6350';
  const leaf = (x, y, a, s) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(s, s);
    form(g, P('M 0 0 C 0.45 -0.36 1.35 -0.4 2.1 0 C 1.35 0.36 0.45 0.34 0 0 Z'), [0, -0.38, 2.1, 0.36], { base: '#6f9f47', light: '#b9d884', lightAt: [0.4, 0.15], shade: '#40692f', shadeFrom: [0.5, 0.1], shadeTo: [0.5, 1.1] });
    line(g, [[0.1, 0], [1.85, 0]], 0.05, '#c8e09c', 0.7);
    g.restore();
  };
  const twig = (points, widths) => {
    taper(g, points, widths, BARK);
    taper(g, points.map(([x, y]) => [x - 0.03, y - widths[0] * 0.22]), widths.map((w) => w * 0.34), '#b79c80', 0.8);
  };
  // the young almond: it comes up from the grass, leans over and holds one branch out to the left
  tuft(g, 3.5, 0.15, 11, r, 1.5);
  leaf(3.84, -6.2, -0.45, 0.95);
  leaf(3.5, -4.55, -3.0, 0.8);
  twig([[3.45, 0.2], [3.1, -2.2], [3.3, -5.0], [4.4, -8.0]], [0.62, 0.46, 0.2]);
  leaf(4.38, -7.95, -1.15, 1.05);
  leaf(4.12, -7.15, -2.4, 0.95);
  leaf(4.1, -7.1, -0.2, 0.9);
  leaf(3.5, -4.5, -0.35, 1.0);
  leaf(3.3, -2.1, 0.2, 0.95);
  tuft(g, 3.45, 0.3, 8, r, 1.1);
  // the tail hangs down behind the branch
  g = to('tail');
  form(g, P('M 0.35 -4.9 C 1.0 -3.9 1.55 -2.7 1.95 -1.55 C 1.85 -1.3 1.55 -1.25 1.3 -1.4 C 0.7 -2.4 0.1 -3.4 -0.35 -4.3 Z'), [-0.35, -4.9, 1.95, -1.25], { base: '#24201e', light: '#5e5852', lightAt: [0.4, 0.3], shade: '#0f0d0c' });
  line(g, [[1.55, -1.75], [1.15, -2.65], [0.7, -3.5]], 0.1, '#efe9de', 0.8);
  g = to('branch');
  leaf(-1.55, -3.62, 2.2, 0.8);
  twig([[3.3, -2.25], [1.4, -3.5], [-1.2, -3.2], [-4.0, -4.4]], [0.54, 0.44, 0.2]);
  leaf(-3.95, -4.38, -2.75, 1.05);
  leaf(-3.2, -4.05, -1.9, 0.85);
  // two green almonds under the branch
  for (const [x, y, a, k] of [[-2.35, -3.8, 0.1, 1], [-3.15, -4.05, 0.42, 0.86]]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    line(g, [[0, -0.1], [0, 0.35]], 0.09, '#6d7a40');
    form(g, P('M 0 0.25 C 0.5 0.35 0.62 0.95 0.4 1.4 C 0.28 1.65 0.08 1.78 -0.04 1.8 C -0.36 1.6 -0.58 1.1 -0.5 0.7 C -0.42 0.4 -0.22 0.26 0 0.25 Z'), [-0.58, 0.25, 0.62, 1.8], { base: '#a9bd6a', light: '#dbe6a8', lightAt: [0.3, 0.25], shade: '#6f8540' });
    g.restore();
  }
  // the body, upright
  g = to('body');
  const body = outline([[-0.75, -9.4], [0.1, -9.6], [0.95, -9.0], [1.6, -7.7], [1.85, -6.1], [1.6, -4.7], [0.8, -3.8], [-0.1, -3.9], [-0.95, -4.9], [-1.35, -6.4], [-1.3, -7.9]]);
  form(g, body.path, [-1.35, -9.6, 1.85, -3.8], { base: '#efe6d6', light: '#fffaf0', lightAt: [0.2, 0.3], shade: '#b3a48e', shadeFrom: [0.3, 0.3], shadeTo: [0.9, 1.1] });
  g.save();
  g.clip(body.path);
  blush(g, 0.0, -4.15, 1.0, 0.85, '#cf3a30', 0.95, 0.2);
  g.restore();
  // the feet round the branch
  for (const [x, y] of [[-0.5, -3.45], [0.4, -3.28]]) {
    line(g, [[x + 0.1, -4.1], [x, y - 0.12]], 0.24, '#5f5956');
    for (const dx of [-0.4, -0.1, 0.2]) line(g, [[x, y - 0.14], [x + dx, y - 0.16], [x + dx, y + 0.24]], 0.15, '#4a4542');
  }
  // the black back and wing, a white shoulder and white bars across the flight feathers
  const wing = P('M 0.35 -9.35 C 1.4 -8.9 2.2 -7.6 2.35 -6.0 C 2.4 -4.7 1.95 -3.6 1.25 -2.95 C 0.95 -2.85 0.8 -3.1 0.8 -3.5 C 0.75 -4.8 0.5 -6.0 0.35 -7.0 C 0.2 -7.9 0.15 -8.7 0.35 -9.35 Z');
  form(g, wing, [0.15, -9.35, 2.4, -2.9], { base: '#262220', light: '#655e58', lightAt: [0.35, 0.2], shade: '#0e0c0b', edge: '#0e0c0b', edgeWidth: 0.2 });
  g.save();
  g.clip(wing);
  form(g, P('M 0.3 -8.3 C 0.75 -8.35 1.05 -7.7 1.1 -6.9 C 1.1 -6.35 0.8 -6.1 0.5 -6.35 C 0.3 -7.0 0.2 -7.7 0.3 -8.3 Z'), [0.2, -8.35, 1.1, -6.1], { base: '#f4eee2', light: '#ffffff', shade: '#c0b6a4' });
  for (let k = 0; k < 4; k++) line(g, [[0.8, -5.55 + k * 0.62], [1.5, -5.7 + k * 0.62], [2.4, -5.5 + k * 0.58]], 0.14, '#f2ecdf', 0.92);
  g.restore();
  g = to('head');
  // the head: a black cap, a white cheek, the black line from the bill, the red nape
  const head = outline([[-1.55, -10.3], [-1.35, -11.0], [-0.6, -11.4], [0.2, -11.2], [0.7, -10.5], [0.7, -9.6], [0.2, -9.0], [-0.6, -8.95], [-1.2, -9.4]]);
  form(g, head.path, [-1.55, -11.4, 0.7, -8.95], { base: '#f3ece0', light: '#ffffff', lightAt: [0.3, 0.4], shade: '#bdb19e', shadeFrom: [0.4, 0.4], shadeTo: [0.9, 1.1] });
  g.save();
  g.clip(head.path);
  blush(g, -0.5, -11.35, 1.35, 0.52, '#23201e', 1, 0.07);
  blush(g, 0.62, -10.55, 0.42, 0.62, '#d23c30', 1, 0.08);
  taper(g, [[-1.5, -9.95], [-0.9, -9.5], [-0.2, -9.45], [0.6, -8.9]], [0.12, 0.3, 0.4], '#23201e');
  g.restore();
  form(g, P('M -1.42 -10.6 C -2.0 -10.45 -2.55 -10.28 -3.1 -10.05 C -2.5 -10.0 -1.9 -9.98 -1.38 -10.0 Z'), [-3.1, -10.6, -1.38, -9.98], { base: '#4a4744', light: '#8f8a84', lightAt: [0.6, 0.15], shade: '#1f1d1b' });
  eye(g, -0.72, -10.45, 0.2, { iris: '#5a2a1a' });
  whole.restore();
}

/** A brown hare sitting up: long black-tipped ears, a deep haunch, a pale chest, speckled fur. */
export function hare(whole, part) {
  const r = rng(176);
  const to = cut(whole, part);
  let g = to('body');
  const FUR = { base: '#b08d63', light: '#e4caa0', lightAt: [0.28, 0.2], shade: '#6f5236', shadeFrom: [0.35, 0.3], shadeTo: [0.85, 1.1] };
  const tufts = { len: 0.32, width: 0.22, colour: 'under', fallback: FUR.base, soft: 0.02, fall: 0.8, jitter: 0.45 };
  // the short tail, black over white, then the far foreleg
  const tail = outline([[3.5, -1.9], [4.4, -2.5], [4.9, -1.9], [4.6, -1.05], [3.7, -0.9]]);
  form(g, tail.path, [3.5, -2.5, 4.9, -0.9], { base: '#f3ece0', light: '#ffffff', shade: '#bfb29c' });
  taper(g, [[3.6, -2.0], [4.1, -2.65], [4.75, -2.45], [4.9, -1.75]], [0.3, 0.42, 0.12], '#3a2b22', 0.95);
  fringe(g, tail, 5, 40, { ...tufts, len: 0.26 }, r);
  const fore = (dx, dark) => {
    const f = outline([[-2.1 + dx, -3.4], [-1.15 + dx, -3.4], [-1.2 + dx, -2.2], [-1.25 + dx, -0.6], [-1.3 + dx, 0.0], [-2.3 + dx, 0.05], [-2.55 + dx, -0.25], [-2.1 + dx, -0.6], [-2.05 + dx, -2.2]]);
    form(g, f.path, [-2.55 + dx, -3.4, -1.1 + dx, 0.05], { ...FUR, ...(dark ? { base: '#8f6f4c', lightAlpha: 0.35 } : {}), lightAt: [0.25, 0.4] });
    for (const k of [0.12, 0.3]) line(g, [[-2.45 + dx + k, 0.02], [-2.4 + dx + k, -0.18]], 0.04, '#5e4630', 0.7);
  };
  fore(0.95, true);
  // chest and back as one rising line
  const body = outline([[-2.6, -5.8], [-1.6, -6.7], [-0.2, -6.5], [1.2, -5.6], [2.7, -4.6], [3.8, -3.2], [4.1, -1.7], [3.6, -0.4], [2.0, -0.05], [0.2, -0.3], [-1.4, -1.6], [-2.4, -3.2], [-2.85, -4.6]]);
  form(g, body.path, [-2.9, -6.7, 4.1, 0], FUR);
  g.save();
  g.clip(body.path);
  blush(g, -1.9, -3.4, 0.95, 1.9, '#f0dfc2', 0.85, 0.35);
  g.restore();
  // the speckle of the back: dark and pale hairs lying along it
  g.save();
  g.clip(body.path);
  const speckle = (n, x0, y0, w, h, a) => {
    g.filter = `blur(${0.02 * px(g)}px)`;
    for (let i = 0; i < n; i++) {
      const [x, y, turn, len] = [x0 + r() * w, y0 + r() * h, a + (r() - 0.5) * 0.5, 0.26 + r() * 0.2];
      const end = [x + Math.cos(turn) * len, y + Math.sin(turn) * len];
      taper(g, [[x, y], [x, y], end, end], [0.01, 0.09, 0.01], r() < 0.5 ? '#6b4f38' : '#f3dfba', 0.32);
    }
    g.filter = 'none';
  };
  speckle(320, -1.4, -6.4, 5.4, 6, 0.75);
  g.restore();
  fringe(g, body, 5, 60, { ...tufts, len: 0.2, width: 0.2, jitter: 0.25 }, r);
  // the haunch and its long foot
  const haunch = outline([[0.35, -0.35], [0.15, -1.7], [0.75, -3.1], [1.9, -3.75], [3.15, -3.2], [3.9, -1.9], [3.75, -0.6], [2.6, -0.1]]);
  form(g, haunch.path, [0.15, -3.75, 3.9, -0.1], { ...FUR, edge: '#6f5236', edgeWidth: 0.3, edgeSoft: 0.24 });
  g.save();
  g.clip(haunch.path);
  speckle(130, 0.3, -3.7, 3.4, 3.4, 1.0);
  g.restore();
  const long = outline([[3.4, -0.75], [1.6, -0.85], [0.0, -0.75], [-0.9, -0.5], [-1.05, -0.1], [-0.4, 0.12], [1.6, 0.15], [3.3, 0.1], [3.8, -0.3]]);
  form(g, long.path, [-1.05, -0.85, 3.8, 0.15], { ...FUR, lightAt: [0.25, 0.2], shadeFrom: [0.5, 0.2], shadeTo: [0.6, 1.2] });
  for (const x of [-0.8, -0.55]) line(g, [[x, 0.05], [x + 0.05, -0.2]], 0.04, '#5e4630', 0.7);
  fore(0, false);
  // the pale ruff of the chest falls over the top of it
  const ruff = outline([[-2.5, -5.4], [-2.85, -4.5], [-2.65, -3.5], [-2.15, -2.75], [-1.5, -2.6], [-0.95, -3.2], [-0.8, -4.2], [-1.2, -5.2], [-1.9, -5.7]]);
  form(g, ruff.path, [-2.85, -5.7, -0.8, -2.6], { base: '#ecd9b8', light: '#fbf1dc', lightAt: [0.35, 0.3], shade: '#c4a47a', shadeFrom: [0.4, 0.3], shadeTo: [1, 0.9], shadeAlpha: 0.8 });
  fringe(g, ruff, 8, 74, { ...tufts, len: 0.36, width: 0.26, fall: 1.1, soft: 0.03 }, r);
  // the long ears, laid a little back, black at the tips and pale within
  const ear = (x, y, a, k, dark) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    const e = P('M -0.5 0.1 C -0.85 -1.4 -0.8 -3.3 -0.1 -4.6 C 0.65 -3.5 0.85 -1.5 0.5 0.1 Z');
    form(g, e, [-0.85, -4.6, 0.85, 0.1], { ...FUR, ...(dark ? { base: '#8f6f4c', lightAlpha: 0.4 } : {}) });
    g.save();
    g.clip(e);
    if (!dark) form(g, P('M -0.42 -0.1 C -0.62 -1.4 -0.55 -2.7 -0.12 -3.7 C 0.28 -2.7 0.32 -1.4 0.12 -0.1 Z'), [-0.6, -3.7, 0.3, -0.1], { base: '#e3b59c', light: '#f7dcc6', lightAt: [0.4, 0.4], shade: '#a87660', shadeFrom: [0.5, 0.4], shadeTo: [0.6, 1.1] });
    blush(g, -0.05, -4.45, 0.62, 0.72, '#2c211b', 0.95, 0.16);
    g.restore();
    g.restore();
  };
  g = to('farEar');
  ear(-1.55, -8.4, 0.62, 0.95, true);
  g = to('ear');
  ear(-2.2, -8.55, 0.26, 1.02);
  g = to('head');
  // the head: long in the muzzle, a pale cheek and chin, a large amber eye
  const head = outline([[-4.75, -6.7], [-4.35, -7.6], [-3.5, -8.5], [-2.4, -8.95], [-1.35, -8.5], [-0.95, -7.5], [-1.2, -6.4], [-2.1, -5.7], [-3.3, -5.6], [-4.4, -5.9]]);
  form(g, head.path, [-4.75, -8.95, -0.95, -5.6], { ...FUR, lightAt: [0.4, 0.2] });
  g.save();
  g.clip(head.path);
  blush(g, -4.0, -5.95, 1.0, 0.42, '#f6ead4', 0.95, 0.18);
  blush(g, -2.0, -6.4, 0.75, 0.5, '#e8cda2', 0.7, 0.22);
  blush(g, -2.95, -7.45, 0.72, 0.6, '#f0dcb8', 0.75, 0.12);
  speckle(90, -3.8, -8.7, 2.8, 1.9, 0.55);
  g.restore();
  fringe(g, head, 60, 92, { ...tufts, len: 0.28, fall: 1.0 }, r);
  g = to('eyes');
  eye(g, -2.95, -7.45, 0.36, { iris: '#8a5a24' });
  g = to('head');
  form(g, P('M -4.85 -6.95 C -4.7 -7.12 -4.4 -7.08 -4.28 -6.9 C -4.38 -6.65 -4.6 -6.55 -4.72 -6.6 C -4.85 -6.7 -4.9 -6.85 -4.85 -6.95 Z'), [-4.9, -7.1, -4.28, -6.55], { base: '#6b4438', light: '#a57a68', lightAt: [0.35, 0.2], shade: '#3c241d' });
  line(g, [[-4.65, -6.58], [-4.45, -6.25], [-4.0, -6.2]], 0.06, '#5c4030', 0.85);
  for (const k of [0, 1, 2]) line(g, [[-4.1, -6.5 + k * 0.12], [-4.9, -6.35 + k * 0.28], [-5.7, -6.3 + k * 0.42]], 0.03, '#fbf3e4', 0.8);
}

export const DRAWN = { hen, frog, duck, ladybird, woodpecker, hare };
/** How large each stands in the garden, the small ones larger than life, and in the album's close-up (as items.js does for the first eight). */
const SCALE = { hen: 1.9, frog: 2.1, duck: 1.9, ladybird: 1.8, woodpecker: 1.9, hare: 1.9 };
const ALBUM_SCALE = { hen: 7.2, frog: 8.6, duck: 7.0, ladybird: 7.6, woodpecker: 7.0, hare: 6.6 };

const scaled = (draw, k) => (g) => {
  g.save();
  g.scale(k, k);
  draw(g);
  g.restore();
};

/** Each animal as it stands in the garden, and its portrait, which stands on no ground and casts no shadow. */
export const ANIMAL_PICTURES = Object.fromEntries([
  ...Object.entries(DRAWN).map(([kind, draw]) => [`visitor-${kind}`, scaled(draw, SCALE[kind])]),
  ...Object.entries(DRAWN).map(([kind, draw]) => [`album-${kind}`, Object.assign(scaled(draw, ALBUM_SCALE[kind]), { flat: true })]),
]);
