// Paints everything the garden shows into images for the apps: the hill at each level of open land, the sea of cloud in
// front of it, the grounds things stand on, and every picture with the shadow it casts. Each image is cropped to what is painted on it and
// comes with the point it stands on, so the apps can set it on its square.
import { env, grain } from './painter.js';
import { W, H, S, HW, HH, grid, paintGround, paintClouds, paintBed, paintPaving, paintPlinth, paintMeadow, useTheme } from './ground.js';
import { THEME_NAMES } from './themes.js';
import { PICTURES, loadArt, kilimWhole, paintRug } from './items.js';
import { paintBedAt, paintRingAt, paintMeadowAt, paintPavingAt } from './edging.js';
import { TILE_PAINTERS } from './tiles.js';
import { BOX, sprite, lay, flatten, SHADOW } from './cast.js';
import { LANDMARKS, loadCast } from './landmarks.js';
import { FESTIVAL_PICTURES, FESTIVAL_FIRES } from './festival.js';
import { CRITTER_PICTURES } from './critters.js';
import { WORK_PICTURES, loadWorks } from './works.js';
import { WAY_PICTURES } from './ways.js';
import { BUILD_PICTURES } from './builds.js';
import { GIVE_PICTURES } from './gives.js';
import { ANIMAL_PICTURES } from './animals.js';
import { MAIL_PICTURES } from './mail.js';
import { CART_CARDS, CART_PICTURES } from './cart.js';
import { VILLAGE_PICTURES } from './village.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d')];
}

/** Crops a canvas to its painted pixels and keeps where a point of it lands in the crop. */
function cropped(c, fx, fy) {
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let x0 = c.width;
  let y0 = c.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] < 3) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error('nothing painted');
  const [out, g] = canvas(x1 - x0 + 1, y1 - y0 + 1);
  g.drawImage(c, -x0, -y0);
  return { url: out.toDataURL('image/png'), w: out.width, h: out.height, x: Math.round(fx - x0), y: Math.round(fy - y0) };
}

/** A picture's shadow: its silhouette laid flat on the ground, in one colour, its edge softened. Drawn at the shadow alpha by the apps. */
function shadowOf(body) {
  const box = { x: BOX.x - 4, y: BOX.y * 0.27 - 4, w: BOX.w + -BOX.y * 0.45 + 8, h: BOX.h * 0.27 + 8 };
  const [flat, f] = canvas(box.w * S, box.h * S);
  f.scale(S, S);
  f.translate(-box.x, -box.y);
  lay(f, body);
  flatten(flat, SHADOW.colour);
  const [c, g] = canvas(box.w * S, box.h * S);
  g.filter = `blur(${SHADOW.blur * S}px)`;
  g.drawImage(flat, 0, 0);
  return cropped(c, -box.x * S, -box.y * S);
}

/** Paints every picture, or only those whose name matches `only`. Each keeps its own grain either way: a picture left out still takes its turn. */
export default async function run(only) {
  const wanted = (name) => !only || new RegExp(only).test(name);
  env.scale = S;
  await loadArt('.');
  const images = {};
  const meta = {};
  const keep = (name, shot) => {
    images[name] = shot.url;
    meta[name] = { w: shot.w, h: shot.h, x: shot.x, y: shot.y };
  };
  // the hill and its clouds in every look: the default under the plain names, each other look under its own
  for (const theme of THEME_NAMES) {
    useTheme(theme);
    const named = (base) => (theme === 'default' ? base : `${base}-${theme}`);
    for (const level of [1, 2, 3]) {
      if (!wanted(theme === 'default' ? `hill-${level}` : `hill-${theme}-${level}`)) continue;
      const [c, g] = canvas(W * S, H * S);
      g.scale(S, S);
      paintGround(g, level);
      g.setTransform(1, 0, 0, 1, 0, 0);
      grain(g, W * S, H * S, 3, 12, 6);
      keep(theme === 'default' ? `hill-${level}` : `hill-${theme}-${level}`, { url: c.toDataURL('image/png'), w: c.width, h: c.height, x: 0, y: 0 });
    }
    if (!wanted(named('clouds'))) continue;
    const [c, g] = canvas(W * S, H * S);
    g.scale(S, S);
    paintClouds(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    grain(g, W * S, H * S, 4, 12, 6);
    // the clouds' point is the scene's corner, so the apps lay them where they were painted
    keep(named('clouds'), cropped(c, 0, 0));
  }
  useTheme('default');
  // The grounds a thing stands on, each over one square and standing on its middle: soil, paving, a plinth, the kilim,
  // meadow, the finer beds, rings, long grass and paving of things raised to a new look, and the floor's tiles.
  const GROUNDS = { bed: paintBed, paving: paintPaving, plinth: paintPlinth, rug: paintRug, meadow: paintMeadow };
  for (let look = 2; look <= 5; look++) {
    Object.assign(GROUNDS, { [`bed-look${look}`]: paintBedAt(look), [`ring-look${look}`]: paintRingAt(look) });
    Object.assign(GROUNDS, { [`meadow-look${look}`]: paintMeadowAt(look), [`paving-look${look}`]: paintPavingAt(look) });
  }
  for (const [kind, paint] of Object.entries(TILE_PAINTERS)) GROUNDS[`tile-${kind}`] = paint;
  Object.entries(GROUNDS).forEach(([name, paint], i) => {
    if (!wanted(name)) return;
    const [cx, cy] = grid(3.5, 3.5);
    const box = { x: cx - HW - 6, y: cy - HH - 6, w: HW * 2 + 12, h: HH * 2 + 14 };
    const [c, g] = canvas(box.w * S, box.h * S);
    g.scale(S, S);
    g.translate(-box.x, -box.y);
    paint(g, 3, 3);
    g.setTransform(1, 0, 0, 1, 0, 0);
    grain(g, c.width, c.height, 5 + i, 12, 6);
    keep(name, cropped(c, (cx - box.x) * S, (cy - box.y) * S));
  });
  // The places on the meadow beside the garden come after every picture, and Newroz's pieces after them, so each
  // picture before them keeps its grain.
  await loadCast('.');
  let seed = 10;
  for (const [name, draw] of [...Object.entries(PICTURES), ...Object.entries(LANDMARKS), ...Object.entries(FESTIVAL_PICTURES), ...Object.entries(FESTIVAL_FIRES)]) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    if (!draw.flat) keep(`${name}.shadow`, shadowOf(body));
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // The bee and the sparrow come after the rest, so every picture before them keeps its grain.
  for (const [name, draw] of Object.entries(CRITTER_PICTURES)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // The kilim whole, for its card alone, so it is painted larger than the garden's own scale and stands on no square.
  const CARD = S * 2.5;
  const cardTurn = seed++;
  if (wanted('kilim-card')) {
    env.scale = CARD;
    const whole = sprite(kilimWhole, CARD);
    grain(whole.getContext('2d'), whole.width, whole.height, cardTurn, 12, 6);
    keep('kilim-card', cropped(whole, -BOX.x * CARD, -BOX.y * CARD));
    env.scale = S;
  }
  // What circles build comes after them, for the same reason.
  await loadWorks('.');
  for (const [name, draw] of Object.entries(WORK_PICTURES)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    keep(`${name}.shadow`, shadowOf(body));
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // The fold-out's own pictures stand on no square, so they cast no shadow.
  for (const [name, draw] of Object.entries(WAY_PICTURES)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // What the learner builds on the meadow, at every stone.
  for (const [name, draw] of Object.entries(BUILD_PICTURES)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    if (!draw.flat) keep(`${name}.shadow`, shadowOf(sprite(draw.casts, S)));
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // What Hevalo asks for out of a garden.
  for (const [name, draw] of Object.entries(GIVE_PICTURES)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // The animals that joined the first eight, then the pigeon with its postcard. Then the village’s cart
  // and what it brings. A new kind of picture goes in a list after these.
  for (const [name, draw] of [ANIMAL_PICTURES, MAIL_PICTURES, CART_PICTURES, VILLAGE_PICTURES].flatMap((list) => Object.entries(list))) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, S);
    if (!draw.flat) keep(`${name}.shadow`, shadowOf(body));
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * S, -BOX.y * S));
  }
  // The cart by itself for its own page, painted larger than the garden's scale, as the kilim is.
  const LARGE = S * 4;
  env.scale = LARGE;
  for (const [name, draw] of Object.entries(CART_CARDS)) {
    const turn = seed++;
    if (!wanted(name)) continue;
    const body = sprite(draw, LARGE);
    grain(body.getContext('2d'), body.width, body.height, turn, 12, 6);
    keep(name, cropped(body, -BOX.x * LARGE, -BOX.y * LARGE));
  }
  env.scale = S;
  return { images, meta };
}
