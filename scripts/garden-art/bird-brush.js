// The brushwork on a letter pigeon: light, shade and feather strokes on a see-through ground, laid over the flat drawing
// of a pose. One picture serves every kind of pigeon, since it only lightens and darkens what lies under it.
import { rng } from './painter.js';
import { dab } from './postcard-kit.js';

/** The flat colours each part of the plain brown pigeon is drawn in; the eye, beak, feet and letter are left unpainted. */
const PARTS = [
  { colours: [[184, 152, 140]], grain: 0.9 },
  { colours: [[200, 180, 172]], grain: 0.8 },
  { colours: [[212, 196, 188], [164, 136, 128]], grain: 1.2 },
];
const LIGHT = '#fff6e2';
const SHADE = '#2c3357';

const canvas = (size) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
};

/** Paints the brushwork for one drawing of the brown pigeon, given as SVG, and answers with a square canvas. */
export async function birdBrush(svg, size, seed) {
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await picture.decode();
  const flat = canvas(size).getContext('2d', { willReadFrequently: true });
  flat.drawImage(picture, 0, 0, size, size);
  const { data } = flat.getImageData(0, 0, size, size);
  const out = canvas(size);
  const g = out.getContext('2d');
  const r = rng(seed);
  for (const part of PARTS) {
    const mask = canvas(size);
    const m = mask.getContext('2d', { willReadFrequently: true });
    const own = m.createImageData(size, size);
    let area = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      if (!part.colours.some((c) => Math.abs(c[0] - data[i]) + Math.abs(c[1] - data[i + 1]) + Math.abs(c[2] - data[i + 2]) < 18)) continue;
      own.data[i + 3] = 255;
      area += 1;
    }
    if (area < size) continue;
    m.putImageData(own, 0, 0);
    // rounded off, so that the thin legs fall away, the wing's stripes close over and the edge is soft
    m.filter = `blur(${size * 0.011}px)`;
    m.globalCompositeOperation = 'copy';
    m.drawImage(mask, 0, 0);
    const round = m.getImageData(0, 0, size, size);
    for (let i = 3; i < round.data.length; i += 4) round.data[i] = Math.max(0, Math.min(255, (round.data[i] - 112) * 6));
    m.putImageData(round, 0, 0);
    // How far a place lies from the part's edges, told by its blurred shape: rising away from a lit edge, falling toward a shaded one.
    const soft = canvas(size).getContext('2d', { willReadFrequently: true });
    const reach = Math.max(size * 0.02, Math.sqrt(area) * 0.17);
    soft.filter = `blur(${reach}px)`;
    soft.drawImage(mask, 0, 0);
    const blurred = soft.getImageData(0, 0, size, size).data;
    const height = (x, y) => blurred[(Math.max(0, Math.min(size - 1, y | 0)) * size + Math.max(0, Math.min(size - 1, x | 0))) * 4 + 3] / 255;
    const lit = (x, y) => (height(x + reach, y + reach * 1.25) - height(x - reach, y - reach * 1.25)) * 1.1;
    const layer = canvas(size);
    const l = layer.getContext('2d');
    const step = size * 0.017;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const [bx, by] = [x + (r() - 0.5) * step * 1.6, y + (r() - 0.5) * step * 1.6];
        const at = lit(bx, by) + (r() - 0.5) * 0.12;
        const strength = Math.min(0.12, Math.abs(at) * (at > 0 ? 0.12 : 0.105));
        if (strength > 0.006) dab(l, bx, by, step * 3.6, step * 1.4, 0.62 + (r() - 0.5) * 0.7, at > 0 ? LIGHT : SHADE, strength);
      }
    }
    // the barbs of the feathers, fine and few
    for (let i = 0; i < (area / (size * size)) * 1500 * part.grain; i++) {
      const [x, y] = [r() * size, r() * size];
      dab(l, x, y, size * (0.016 + r() * 0.016), size * 0.0036, 0.6 + (r() - 0.5) * 0.6, r() < 0.5 ? LIGHT : SHADE, 0.12 + r() * 0.12);
    }
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(mask, 0, 0);
    g.drawImage(layer, 0, 0);
  }
  return out;
}
