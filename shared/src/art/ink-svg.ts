/** A drawing as SVG, every stroke laid down as its passes of paint (letter-paper.ts `strokeLayers`), as the apps draw it. */
import { inkGroups, passColor } from '../ink.js';
import { CUT_BOX } from '../own-stickers.js';
import { PAPER_W, paintColor, strokeLayers, type PaperStroke, type PaperTone, type StrokeLayer } from '../letter-paper.js';
import { grainHref, grainId } from './paper-grain.js';
import { n, n2 } from './svg.js';

const line = ({ d, width }: StrokeLayer, ink: string, more: string): string => `<path d="${d}" stroke="${ink}" stroke-width="${n(width)}"${more}/>`;

/** The strokes on a sheet `length` long, in page units. Every id begins with `prefix`. */
export function inkSvg(strokes: readonly PaperStroke[], tone: PaperTone, length: number, prefix: string): string {
  const defs = new Map<string, string>();
  const inkOf = (paint: string, layer: StrokeLayer): string => {
    const color = passColor(paint, layer);
    if (!layer.grain) return color;
    const { size } = layer.grain;
    const id = `${prefix}${grainId(color, layer.grain)}`;
    if (!defs.has(id)) defs.set(id, `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><image href="${grainHref(color, layer.grain)}" width="${size}" height="${size}"/></pattern>`);
    return `url(#${id})`;
  };
  const drawn = (stroke: PaperStroke): string => {
    const paint = paintColor(stroke.color, tone);
    return strokeLayers(stroke)
      .map((layer) => {
        const opacity = layer.opacity === 1 ? '' : ` ${layer.filled ? 'fill' : 'stroke'}-opacity="${n2(layer.opacity)}"`;
        return layer.filled ? `<path d="${layer.d}" fill="${inkOf(paint, layer)}" stroke="none"${opacity}/>` : line(layer, inkOf(paint, layer), opacity);
      })
      .join('');
  };
  const groups = inkGroups(strokes).map(({ strokes: own, rubs }, i) => {
    const body = own.map(drawn).join('');
    if (rubs.length === 0) return body;
    const id = `${prefix}rub-${i}`;
    const sheet = `x="0" y="0" width="${PAPER_W}" height="${n(length)}"`;
    defs.set(id, `<mask id="${id}" maskUnits="userSpaceOnUse" ${sheet}><rect ${sheet} fill="#ffffff" stroke="none"/>${rubs.flatMap((rub) => strokeLayers(rub).map((layer) => line(layer, '#000000', ''))).join('')}</mask>`);
    return `<g mask="url(#${id})">${body}</g>`;
  });
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${defs.size > 0 ? `<defs>${[...defs.values()].join('')}</defs>` : ''}${groups.join('')}</g>`;
}

/** What somebody drew for a sticker, on nothing: the server cuts it out from this (api/src/stickers/cut.ts). */
export const drawnStickerSvg = (strokes: readonly PaperStroke[], size: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(size)}" height="${n(size)}" viewBox="0 0 ${CUT_BOX} ${CUT_BOX}">${inkSvg(strokes, 'white', CUT_BOX, 'own-')}</svg>`;
