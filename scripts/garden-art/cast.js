// Everything standing on the hill casts its shadow up and to the right across the ground, away from the sun low in the front
// left. A shadow is the thing's own silhouette laid flat: each point's height above the ground becomes distance along it.
export const BOX = { x: -56, y: -116, w: 112, h: 136 };

/** Paints a thing about its foot into a canvas of its own, so it can be placed and its shadow cast from one drawing. */
export function sprite(draw, scale) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(BOX.w * scale);
  c.height = Math.ceil(BOX.h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  g.translate(-BOX.x, -BOX.y);
  draw(g);
  return c;
}

export function place(g, c) {
  g.drawImage(c, BOX.x, BOX.y, BOX.w, BOX.h);
}

/** Lays a sprite's silhouette flat on the ground: a point h above the foot lands 0.45h to the right and 0.27h further back. */
export function lay(g, c) {
  g.save();
  g.transform(1, 0, -0.45, 0.27, 0, 0);
  place(g, c);
  g.restore();
}

/** Turns everything laid on a layer into one flat shadow colour, keeping its edges' softness. */
export function flatten(c, colour) {
  const g = c.getContext('2d');
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
}

export const SHADOW = { colour: '#1a4430', alpha: 0.26, blur: 0.55 };
