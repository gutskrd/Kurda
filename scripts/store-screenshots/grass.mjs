/**
 * The painted grass of the store pictures and the logo's meadow, stroke by stroke on canvases in a page: the functions
 * here run in the browser, each written to stand on its own so a page can be handed its source.
 */

/**
 * Paints the field onto two canvases the size of the strip: `ground` under the ribbon and `over` above it. It runs in
 * the page, so it is written to stand on its own. First a map of the light at a quarter size: open grass in the sun, one
 * strong fall of light down each picture from the upper left and broad patches beside it, then the soft lobed shade of
 * an unseen canopy (always over the headlines, so white words read), with flecks of sun in it shaped like the leaves'
 * gaps. The grass is painted from that map: a dark underpainting, then blade after tapered blade from the far grass at
 * the top to the near grass at the foot, longer and fewer as they come nearer, all bent the same way by the wind with
 * gusts running through, warm yellow-green in the sun and cool blue-green in the shade, the lit ones caught along their
 * edge. White flowers sit among the blades. Over the ribbon: the same light and shade laid on it as a glaze, the blades
 * that lean over its edges, and a few petals blowing past. `spec.flowers` and `spec.petals` set how many flower clusters
 * and blown petals each picture gets, 12 and 8 unless asked; `spec.lift` keeps the light between two levels, `spec.dim`
 * is the share of blades that stand in their own shade and `spec.patches` the sunny patches beside each fall.
 */
export function paintField(ground, over, spec) {
  const { width: W, height: H, u, panel, heads, holes, ribbon } = spec;
  const { Path2D } = ground.ownerDocument.defaultView;
  let state = 1779033703;
  for (const ch of spec.seed) state = Math.imul(state ^ ch.charCodeAt(0), 3432918353) ^ (state >>> 13);
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const TAU = Math.PI * 2;
  const SUN = (56 * Math.PI) / 180;
  const canvas = (w, h) => Object.assign(ground.ownerDocument.createElement('canvas'), { width: w, height: h });
  const panels = Math.max(1, Math.round(W / panel));
  const inHead = (x, y, pad) => heads.some((b) => x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad);
  const inHole = (x, y) =>
    holes.some((q) => {
      let sign = 0;
      for (let i = 0; i < q.length; i++) {
        const [ax, ay] = q[i];
        const [bx, by] = q[(i + 1) % q.length];
        const side = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
        if (side !== 0 && sign !== 0 && side !== sign) return false;
        if (side !== 0) sign = side;
      }
      return true;
    });
  // A soft, wandering oval.
  const wobbly = (ctx, cx, cy, rx, ry, rot, wob) => {
    const ph = [rand() * TAU, rand() * TAU, rand() * TAU];
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * TAU;
      const k = 1 + wob * (0.5 * Math.sin(2 * t + ph[0]) + 0.3 * Math.sin(3 * t + ph[1]) + 0.2 * Math.sin(5 * t + ph[2]));
      const [x, y] = [Math.cos(t) * rx * k, Math.sin(t) * ry * k];
      ctx.lineTo(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot));
    }
    ctx.closePath();
  };

  // The light, from 0 in the deepest shade to 1 in the brightest sun.
  const K = 4;
  const [lw, lh] = [Math.ceil(W / K), Math.ceil(H / K)];
  const light = canvas(lw, lh);
  const lc = light.getContext('2d');
  lc.setTransform(1 / K, 0, 0, 1 / K, 0, 0);
  const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
  const blur = (px) => `blur(${(px / K).toFixed(1)}px)`;
  lc.fillStyle = grey(128);
  lc.fillRect(0, 0, W, H);
  // Each kind of light is painted on its own sheet and laid on the map once, softened as much as it needs.
  const soft = (px, draw) => {
    const sheet = canvas(lw, lh);
    const sc = sheet.getContext('2d');
    sc.setTransform(1 / K, 0, 0, 1 / K, 0, 0);
    draw(sc);
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.filter = blur(px);
    lc.drawImage(sheet, 0, 0);
    lc.filter = 'none';
    lc.setTransform(1 / K, 0, 0, 1 / K, 0, 0);
  };
  const falls = [];
  soft(56 * u, (c) => {
    for (let p = 0; p < panels; p++) {
      const [fx, fy] = [rand(), rand()];
      const fall = spec.fallAt ? { x: spec.fallAt[p][0], y: spec.fallAt[p][1] } : { x: p * panel + panel * (0.32 + fx * 0.22), y: H * (0.5 + fy * 0.08) };
      falls.push(fall);
      c.fillStyle = grey(244);
      wobbly(c, fall.x, fall.y, H * 0.8, (210 + rand() * 70) * u, SUN, 0.05);
      c.fill();
    }
  });
  soft(46 * u, (c) => {
    for (let p = 0; p < panels; p++) {
      for (let k = 0; k < (spec.patches ?? 3); k++) {
        c.fillStyle = grey(190 + rand() * 40);
        wobbly(c, p * panel + rand() * panel, H * (0.3 + rand() * 0.7), (200 + rand() * 260) * u, (70 + rand() * 70) * u, SUN + (rand() - 0.5) * 0.2, 0.15);
        c.fill();
      }
    }
  });
  // The canopy's shade as lobes, each a little stretched along the light, kept for placing the flecks of sun in it.
  const lobes = [];
  const lobe = (x, y, r) => lobes.push({ x, y, rx: r * (1.05 + rand() * 0.35), ry: r * (0.7 + rand() * 0.25), rot: SUN + (rand() - 0.5) * 0.9 });
  for (const b of heads) {
    for (let x = b.x - 60 * u; x < b.x + b.w + 100 * u; x += (120 + rand() * 60) * u) {
      lobe(x + (rand() - 0.5) * 140 * u, b.y + (rand() - 0.6) * 200 * u, (170 + rand() * 100) * u);
      lobe(x + (rand() - 0.2) * 140 * u, b.y + b.h * (0.4 + rand() * 0.7), (150 + rand() * 100) * u);
    }
  }
  const offFall = (x, y) => falls.every((f) => Math.abs((x - f.x) * Math.sin(SUN) - (y - f.y) * Math.cos(SUN)) > 360 * u);
  for (let p = 0; p < panels; p++) {
    for (let m = 0, tries = 0; m < spec.masses && tries < 60; tries++) {
      const [cx, cy] = [p * panel + rand() * panel, H * (0.3 + rand() * 0.72)];
      if (!offFall(cx, cy)) continue;
      m++;
      for (let k = 0; k < 9; k++) {
        const [a, d] = [rand() * TAU, Math.sqrt(rand()) * 260 * u];
        lobe(cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d * 0.8, (110 + rand() * 120) * u);
      }
    }
  }
  soft(24 * u, (c) => {
    c.fillStyle = grey(22);
    for (const o of lobes) {
      wobbly(c, o.x, o.y, o.rx, o.ry, o.rot, 0.14);
      c.fill();
    }
  });
  // Sun through the leaves: flecks in the shade, most of them small, stretched along the light like the gaps' images,
  // some round and some pointed like the leaves round them.
  const flecks = [];
  for (let i = 0; i < lobes.length * 3; i++) {
    const o = lobes[(rand() * lobes.length) | 0];
    const [a, d] = [rand() * TAU, Math.sqrt(rand()) * 0.85];
    const x = o.x + Math.cos(a) * d * o.rx;
    const y = o.y + Math.sin(a) * d * o.ry;
    if (inHead(x, y, 50 * u)) continue;
    const len = (16 + 56 * rand() ** 1.8) * u;
    flecks.push({ x, y, len, wide: 0.4 + rand() * 0.3, rot: SUN + (rand() - 0.5) * 0.8, leaf: rand() < 0.45, sun: 0.7 + rand() * 0.3 });
  }
  const fleck = (ctx, f) => {
    ctx.beginPath();
    if (!f.leaf) ctx.ellipse(f.x, f.y, f.len, f.len * f.wide, f.rot, 0, TAU);
    else {
      const [cx, sx] = [Math.cos(f.rot) * f.len, Math.sin(f.rot) * f.len];
      const [nx, ny] = [-Math.sin(f.rot) * f.len * 0.55, Math.cos(f.rot) * f.len * 0.55];
      ctx.moveTo(f.x - cx, f.y - sx);
      ctx.quadraticCurveTo(f.x + nx, f.y + ny, f.x + cx, f.y + sx);
      ctx.quadraticCurveTo(f.x - nx, f.y - ny, f.x - cx, f.y - sx);
    }
    ctx.fill();
  };
  soft(3 * u, (c) => {
    for (const f of flecks) {
      c.fillStyle = grey(110 + 90 * f.sun);
      fleck(c, f);
    }
  });
  lc.filter = 'none';
  const lit = lc.getImageData(0, 0, lw, lh).data;
  // A calmer meadow keeps its light within `lift`, so no part of it falls into deep shade.
  if (spec.lift) for (let i = 0; i < lit.length; i += 4) lit[i] = spec.lift[0] * 255 + (spec.lift[1] - spec.lift[0]) * lit[i];
  const L = (x, y) => {
    const fx = Math.min(lw - 1.001, Math.max(0, x / K - 0.5));
    const fy = Math.min(lh - 1.001, Math.max(0, y / K - 0.5));
    const [i, j] = [fx | 0, fy | 0];
    const [tx, ty] = [fx - i, fy - j];
    const at = (a, b) => lit[(b * lw + a) * 4] / 255;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty;
  };

  // The grass's colours from deep shade to full sun, and a warmer and a cooler run of them for variety.
  const STOPS = [
    [0, 21, 50, 50], [0.12, 29, 66, 62], [0.25, 40, 84, 72], [0.4, 56, 104, 70], [0.55, 88, 132, 64],
    [0.68, 124, 160, 66], [0.8, 163, 188, 80], [0.9, 196, 207, 102], [1, 228, 223, 150],
  ];
  const ramp = (v, shift) => {
    const t = Math.min(1, Math.max(0, v));
    let i = 0;
    while (i < STOPS.length - 2 && STOPS[i + 1][0] < t) i++;
    const [a, b] = [STOPS[i], STOPS[i + 1]];
    const k = (t - a[0]) / (b[0] - a[0]);
    const c = [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * k);
    return [c[0] + shift[0], c[1] + shift[1], c[2] + shift[2]];
  };
  const LUTS = [[0, 0, 0], [14, 6, -10], [-10, -2, 12]].map((shift) =>
    Array.from({ length: 256 }, (_, i) => {
      const [r, g, b] = ramp(i / 255, shift);
      return `rgb(${r | 0},${g | 0},${b | 0})`;
    }),
  );
  const colour = (v, lut = 0) => LUTS[lut][Math.min(255, Math.max(0, Math.round(v * 255)))];

  // The underpainting, darker than the blades so the gaps between them read as depth, mottled a little.
  const under = canvas(lw, lh);
  const uc = under.getContext('2d');
  const img = uc.createImageData(lw, lh);
  const mottle = Array.from({ length: 4 }, () => [rand() * TAU, rand() * TAU, 0.01 + rand() * 0.02]);
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) {
      const m = mottle.reduce((s, [a, b, f]) => s + Math.sin(x * f + a) * Math.sin(y * f * 1.3 + b), 0) * 0.03;
      const [r, g, b] = ramp(lit[(y * lw + x) * 4] / 255 - 0.12 + m, [0, 0, 0]);
      const o = (y * lw + x) * 4;
      [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]] = [r, g, b, 255];
    }
  }
  uc.putImageData(img, 0, 0);
  const gc = ground.getContext('2d');
  gc.imageSmoothingQuality = 'high';
  gc.drawImage(under, 0, 0, W, H);

  // Where the ribbon lies: grass under it is pressed flat; grass beside it leans over its edge.
  let pressed = null;
  if (ribbon) {
    const mask = canvas(lw, lh);
    const mc = mask.getContext('2d');
    mc.setTransform(1 / K, 0, 0, 1 / K, 0, 0);
    mc.fill(new Path2D(ribbon));
    const data = mc.getImageData(0, 0, lw, lh).data;
    pressed = (x, y) => x >= 0 && y >= 0 && x < W && y < H && data[(((y / K) | 0) * lw + ((x / K) | 0)) * 4 + 3] > 128;
  }

  const gust = [rand() * TAU, rand() * TAU];
  const D = Math.PI / 180;
  const front = [];
  // One blade: from its root (x, y), `len` long, leaning with the wind and bending further toward its tip.
  const blade = (ctx, b) => {
    const { x, y, len, lean, bend, w, tone, lut } = b;
    const [p1x, p1y] = [x + Math.sin(lean) * len * 0.5, y - Math.cos(lean) * len * 0.5];
    const [p2x, p2y] = [p1x + Math.sin(lean + bend) * len * 0.55, p1y - Math.cos(lean + bend) * len * 0.55];
    const at = (t) => {
      const s = 1 - t;
      const px = s * s * x + 2 * s * t * p1x + t * t * p2x;
      const py = s * s * y + 2 * s * t * p1y + t * t * p2y;
      const dx = 2 * s * (p1x - x) + 2 * t * (p2x - p1x);
      const dy = 2 * s * (p1y - y) + 2 * t * (p2y - p1y);
      const l = Math.hypot(dx, dy) || 1;
      return [px, py, -dy / l, dx / l];
    };
    const edge = (t0, width, offset) => {
      const left = [];
      const right = [];
      for (let i = 0; i <= 6; i++) {
        const t = t0 + ((1 - t0) * i) / 6;
        const [px, py, nx, ny] = at(t);
        const half = (width / 2) * (1 - t) ** 0.85;
        left.push([px + nx * (half + offset), py + ny * (half + offset)]);
        right.push([px - nx * (half - offset), py - ny * (half - offset)]);
      }
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (const [px, py] of left.slice(1)) ctx.lineTo(px, py);
      for (const [px, py] of right.reverse()) ctx.lineTo(px, py);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = colour(tone, lut);
    edge(0, w, 0);
    // A lit blade catches the sun along the edge that faces it.
    if (tone > 0.6) {
      ctx.fillStyle = colour(tone + 0.13, lut);
      edge(0.3, w * 0.45, -w * 0.18);
    }
  };
  // Flowers in loose clusters, more of them in the sun.
  const flowers = [];
  for (let p = 0; p < panels; p++) {
    for (let c = 0; c < (spec.flowers ?? 12); c++) {
      const [cx, cy] = [p * panel + rand() * panel, H * (0.15 + rand() * 0.85)];
      const count = 2 + ((rand() * 7) | 0);
      for (let k = 0; k < count; k++) {
        const [x, y] = [cx + (rand() - 0.5) * 260 * u, cy + (rand() - 0.5) * 160 * u];
        if (inHead(x, y, 40 * u) || inHole(x, y) || pressed?.(x, y) || L(x, y) < 0.3 * rand()) continue;
        flowers.push({ x, y, size: (6 + rand() * 6) * u * (0.6 + 0.8 * (y / H)), turn: rand() * TAU });
      }
    }
  }
  flowers.sort((a, b) => a.y - b.y);
  const flower = (ctx, f) => {
    const l = L(f.x, f.y);
    const k = Math.min(1, Math.max(0, (l - 0.15) / 0.55));
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(1, 0.8);
    ctx.fillStyle = 'rgba(10, 34, 30, 0.28)';
    ctx.beginPath();
    ctx.ellipse(f.size * 0.35, f.size * 0.5, f.size * 1.05, f.size * 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(f.turn);
    ctx.fillStyle = `rgb(${(178 + 77 * k) | 0},${(198 + 54 * k) | 0},${(202 + 38 * k) | 0})`;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * f.size * 0.5, Math.sin(a) * f.size * 0.5, f.size * 0.46, f.size * 0.3, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = k > 0.4 ? '#E6B437' : '#A9913E';
    ctx.beginPath();
    ctx.ellipse(0, 0, f.size * 0.25, f.size * 0.25, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  // The blades, row by row from the far grass to the near, so nearer ones fall over farther ones.
  const row = 6 * u;
  let next = 0;
  for (let y0 = -40 * u; y0 < H + 30 * u; y0 += row) {
    const near = Math.min(1, Math.max(0, y0 / H));
    const reach = (30 + 165 * near ** 1.35) * u;
    const count = (W * row * (1.3 + 0.5 * near)) / (0.034 * reach * reach);
    let k = Math.floor(count) + (rand() < count % 1 ? 1 : 0);
    while (k-- > 0) {
      const [x, y] = [rand() * W, y0 + rand() * row];
      if (inHole(x, y) || pressed?.(x, y)) continue;
      const len = reach * (0.55 + rand() * 0.9);
      const g = Math.sin(x / (700 * u) + y / (1600 * u) + gust[0]) * 0.6 + Math.sin(x / (240 * u) - y / (900 * u) + gust[1]) * 0.4;
      const lean = (22 + g * 10 + (rand() - 0.5) * 16) * D;
      const bend = (12 + rand() * 24 + g * 8) * D * Math.min(1.4, len / (130 * u) + 0.4);
      const w = Math.max(1.4 * u, len * (0.045 + rand() * 0.035));
      const tx = x + Math.sin(lean) * len * 0.75;
      const ty = y - Math.cos(lean) * len * 0.75;
      let tone = L((x + tx) / 2, (y + ty) / 2) + (rand() - 0.5) * 0.12 + g * 0.035;
      if (rand() < (spec.dim ?? 0.16)) tone -= 0.2;
      const pick = rand();
      const b = { x, y, len, lean, bend, w, tone, lut: pick < 0.7 ? 0 : pick < 0.88 ? 1 : 2 };
      if (pressed && pressed(tx, ty)) front.push(b);
      else blade(gc, b);
    }
    while (next < flowers.length && flowers[next].y < y0 + row) flower(gc, flowers[next++]);
  }

  // The flecks again, crisp, laid over the blades as light so the grass shows through them.
  const glow = canvas(W, H);
  const wc = glow.getContext('2d');
  for (const f of flecks) {
    wc.fillStyle = `rgba(70, 64, 24, ${(0.2 + 0.45 * f.sun).toFixed(2)})`;
    fleck(wc, f);
  }
  gc.globalCompositeOperation = 'lighter';
  gc.filter = `blur(${(2 * u).toFixed(1)}px)`;
  gc.drawImage(glow, 0, 0);
  gc.filter = 'none';
  gc.globalCompositeOperation = 'source-over';

  const oc = over.getContext('2d');
  if (ribbon) {
    // The light and shade laid over the ribbon as a glaze: cool where the canopy shades it, warm where the sun falls.
    const glaze = canvas(lw, lh);
    const gz = glaze.getContext('2d');
    const tint = gz.createImageData(lw, lh);
    for (let i = 0; i < lw * lh; i++) {
      const l = lit[i * 4] / 255;
      const o = i * 4;
      if (l < 0.5) [tint.data[o], tint.data[o + 1], tint.data[o + 2], tint.data[o + 3]] = [14, 40, 52, ((0.5 - l) / 0.5) * 0.62 * 255];
      else [tint.data[o], tint.data[o + 1], tint.data[o + 2], tint.data[o + 3]] = [255, 238, 178, Math.max(0, (l - 0.58) / 0.42) * 0.32 * 255];
    }
    gz.putImageData(tint, 0, 0);
    oc.save();
    oc.clip(new Path2D(ribbon));
    oc.imageSmoothingQuality = 'high';
    oc.drawImage(glaze, 0, 0, W, H);
    oc.restore();
    for (const b of front) blade(oc, b);
  }
  // Petals blowing past on the wind, each with its shadow on the grass below it.
  for (let p = 0; p < panels; p++) {
    for (let k = 0; k < (spec.petals ?? 8); k++) {
      const [x, y] = [p * panel + rand() * panel, H * (0.2 + rand() * 0.78)];
      if (inHead(x, y, 60 * u)) continue;
      const [s, turn] = [(7 + rand() * 5) * u, rand() * TAU];
      const w = s * (0.45 + rand() * 0.2);
      // A blossom's petal: round at one end, narrowing to where it grew, its lower half in its own shade.
      const half = (side) => {
        oc.beginPath();
        oc.moveTo(s, 0);
        oc.bezierCurveTo(s * 0.2, side * w * 1.4, -s, side * w, -s, 0);
        if (side < 0) oc.bezierCurveTo(-s, w, s * 0.2, w * 1.4, s, 0);
        oc.fill();
      };
      oc.save();
      oc.translate(x, y);
      oc.rotate(turn);
      oc.shadowColor = 'rgba(8, 30, 28, 0.32)';
      [oc.shadowOffsetX, oc.shadowOffsetY, oc.shadowBlur] = [30 * u, 46 * u, 3 * u];
      oc.fillStyle = '#FDF6F2';
      half(-1);
      oc.shadowColor = 'transparent';
      oc.fillStyle = '#E8D9D4';
      half(1);
      oc.restore();
    }
  }
}


/**
 * White flowers laid over finished grass in loose clusters, `list` as { x, y, n, spread, size }: five tapered petals lit
 * from the heart out with a crease down each, a dotted golden heart, and here and there a closed bud. Each is lit by the
 * grass under it, read from the canvases in `under` (the topmost painted one wins), so a flower in shade turns cool and
 * one in the sun stays warm white, and each casts a soft shadow so it sits in the grass rather than on it.
 */
export function paintFlowers(canvas, under, list, seed) {
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  let st = 0;
  for (const ch of seed) st = Math.imul(st ^ ch.charCodeAt(0), 2654435761) + 12345;
  const rand = () => {
    st = (st + 0x6d2b79f5) | 0;
    let t = Math.imul(st ^ (st >>> 15), 1 | st);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const px = under.map((c) => c.getContext('2d'));
  const light = (x, y) => {
    let sum = 0;
    for (const c of px) {
      const d = c.getImageData(Math.round(x), Math.round(y), 1, 1).data;
      if (d[3] > 0) sum = (0.3 * d[0] + 0.59 * d[1] + 0.11 * d[2]) / 255;
    }
    return Math.min(1, Math.max(0, (sum - 0.18) / 0.45));
  };
  const items = [];
  for (const c of list) {
    for (let k = 0; k < c.n; k++) {
      const [a, d] = [rand() * TAU, Math.sqrt(rand()) * c.spread];
      items.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.65, r: c.size * (0.55 + rand() * 0.55), tilt: 0.62 + rand() * 0.3, turn: rand() * TAU, bud: rand() < 0.2 });
    }
  }
  // Far ones first, so a nearer flower overlaps the one behind it.
  items.sort((p, q) => p.y - q.y);
  const rgb = (r, g, b) => 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  for (const f of items) {
    const k = light(f.x, f.y);
    const cool = 1 - k;
    const r = f.bud ? f.r * 0.34 : f.r;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.filter = 'blur(' + (r * 0.16).toFixed(1) + 'px)';
    ctx.fillStyle = 'rgba(6, 28, 24, 0.42)';
    ctx.beginPath();
    ctx.ellipse(r * 0.24, r * 0.34, r * 1.02, r * 0.78 * f.tilt, 0, 0, TAU);
    ctx.fill();
    ctx.filter = 'none';
    // Seen from above at a slant, so each flower is a little foreshortened.
    ctx.scale(1, f.tilt);
    if (f.bud) {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(1, rgb(214 - cool * 30, 226 - cool * 16, 206));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.86, -0.4, 0, TAU);
      ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.rotate(f.turn);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * TAU + (rand() - 0.5) * 0.16);
      const pr = r * (0.92 + rand() * 0.14);
      const g = ctx.createLinearGradient(0, 0, pr, 0);
      g.addColorStop(0, rgb(214 - cool * 44, 222 - cool * 26, 190 + cool * 10));
      g.addColorStop(0.5, rgb(249 - cool * 44, 251 - cool * 28, 242 - cool * 8));
      g.addColorStop(1, rgb(255 - cool * 38, 255 - cool * 24, 251 - cool * 6));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(pr * 0.28, -pr * 0.52, pr * 1.02, -pr * 0.5, pr, 0);
      ctx.bezierCurveTo(pr * 1.02, pr * 0.5, pr * 0.28, pr * 0.52, 0, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 150, 125, 0.3)';
      ctx.lineWidth = Math.max(0.8, pr * 0.045);
      ctx.beginPath();
      ctx.moveTo(pr * 0.32, 0);
      ctx.lineTo(pr * 0.76, 0);
      ctx.stroke();
      ctx.restore();
    }
    const heart = ctx.createRadialGradient(-r * 0.07, -r * 0.07, 0, 0, 0, r * 0.28);
    heart.addColorStop(0, k > 0.35 ? '#FCE37C' : '#E2C866');
    heart.addColorStop(0.7, k > 0.35 ? '#EBB238' : '#C9A040');
    heart.addColorStop(1, '#B9821F');
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.27, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(140, 88, 18, 0.55)';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16, r * 0.032, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
