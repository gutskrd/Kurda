/**
 * A sheet of letter paper (the model is shared/src/letter-paper.ts): its tone, ruling, the pen, brush or marker
 * strokes on it and the stickers stuck over them, but never its text, which each app sets in its own type so Kurmancî
 * and Soranî shape properly.
 * Drawn in page units (`PAPER_W` across) so writing lands on the lines at any size. The web, the phone, the admin
 * console and the server (for the home-screen widget, via sharp) all draw it, so it uses only a rectangle, paths and a
 * title: no patterns or filters.
 */
import { DEFAULT_PAPER, PAPER_EDGE, PAPER_H, PAPER_MARGIN_X, PAPER_PAGES, PAPER_PRINT, PAPER_SIDE, PAPER_W, paintColor, paperColors, paperLay, printBelow, strokeLayers } from '../letter-paper.js';
import type { LetterPaper, PaperSticker, PaperStroke } from '../letter-paper.js';
import { isPaintedSticker, type PaintedSticker } from '../stickers.js';
import { paperEdge } from './paper-edge.js';
import { paperPrint } from './paper-page.js';
import { stickerInner } from './stickers.js';
import { escapeXml, hashOf, n, n2, prefixFor } from './svg.js';

export interface LetterPaperOptions {
  paper: LetterPaper;
  /** The strokes drawn on it, in page units. */
  strokes?: readonly PaperStroke[];
  /** The stickers stuck on it, in page units; one stuck on a post's picture (`on`) is not on the paper and is left out. */
  stickers?: readonly PaperSticker[];
  /** A painted sticker's picture as an address the drawing can hold; without one, painted stickers are left out. */
  picture?: (kind: PaintedSticker) => string | null;
  /** The sheet's length in page units: one page by default, up to `PAPER_H * PAPER_PAGES` for a long letter. */
  length?: number;
  /** The sheet goes on past this drawing, so what is printed at a sheet's foot is left out. */
  goesOn?: boolean;
  /**
   * Display size in pixels. Given one, the other follows the sheet; given both in another shape, the sheet fills them
   * from the top, where the writing starts (a widget shows a letter's top).
   */
  width?: number;
  height?: number;
  /** The sheet's ends (letter-paper.ts `PAPER_EDGES`); on by default, off where they are laid over a painted paper (`letterEdgeSvg`). */
  edged?: boolean;
  /** The accessible label; apps usually say who the letter is from beside it. */
  title?: string;
  idPrefix?: string;
}

/** Ruling widths in page units, faint enough to write over. */
const RULE_WIDTH = 2;
const GRID_WIDTH = 1.5;
const MARGIN_WIDTH = 2.5;
const DOT_SIZE = 5;

/** The y of every ruled line on a sheet `length` long, the last a line's height clear of the bottom. */
function ruledLines(first: number, rule: number, length: number): number[] {
  const ys: number[] = [];
  for (let y = first; y <= length - rule; y += rule) ys.push(y);
  return ys;
}

/** Positions every `step` from `start` in both directions within 0…`end`, so a pattern is centred on the writing. */
function across(start: number, step: number, end: number): number[] {
  const out: number[] = [];
  let first = start;
  while (first - step >= 0) first -= step;
  for (let v = first; v <= end; v += step) out.push(v);
  return out;
}

/** The ends of a sheet `length` long; one that goes on has no foot. */
function edgeOf(paper: LetterPaper, length: number, goesOn = false): string {
  if (!paper.edge) return '';
  const { head, foot } = PAPER_EDGE[paper.edge];
  return paperEdge(paper, { head, foot: goesOn ? undefined : length - foot, height: length });
}

/** A sheet's ends alone, to lay over whatever is painted on its paper; null for one without an edge. */
export function letterEdgeSvg({ paper, length, goesOn, width }: { paper: LetterPaper; length: number; goesOn?: boolean; width: number }): string | null {
  if (!paper.edge) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(width)}" height="${n2((width * length) / PAPER_W)}" viewBox="0 0 ${PAPER_W} ${n(length)}">${edgeOf(paper, length, goesOn)}</svg>`;
}

/** A sheet of letter paper with what is drawn on it, and no text. */
export function letterPaperSvg(opts: LetterPaperOptions): string {
  const paper = opts.paper ?? DEFAULT_PAPER;
  const colors = paperColors(paper);
  const length = opts.length ?? PAPER_H;
  if (!Number.isFinite(length) || length < PAPER_W / 4 || length > PAPER_H * PAPER_PAGES) {
    throw new RangeError(`art: a letter's paper is ${PAPER_W / 4}…${PAPER_H * PAPER_PAGES} units long, got ${String(length)}`);
  }
  for (const s of [opts.width, opts.height]) {
    if (s !== undefined && (!Number.isFinite(s) || s <= 0)) throw new RangeError(`art: size must be a positive number, got ${String(s)}`);
  }
  const strokes = opts.strokes ?? [];
  const { first, rule } = paperLay(paper);
  const width = opts.width ?? (opts.height !== undefined ? (opts.height * PAPER_W) / length : PAPER_W);
  const height = opts.height ?? (width * length) / PAPER_W;
  const fill = opts.width !== undefined && opts.height !== undefined && Math.abs(width / height - PAPER_W / length) > 0.001;
  const prefix = prefixFor(opts.idPrefix, 'letter-paper', paper.style, paper.tone, paper.ink, length, hashOf(JSON.stringify(strokes)));
  const parts: string[] = [`<rect width="${PAPER_W}" height="${n(length)}" fill="${colors.sheet}"/>`];

  if (paper.style === 'lined' || paper.style === 'margin') {
    const d = ruledLines(first, rule, length).map((y) => `M0 ${n(y)}H${PAPER_W}`).join('');
    parts.push(`<path d="${d}" fill="none" stroke="${colors.rule}" stroke-width="${RULE_WIDTH}"/>`);
  }
  if (paper.style === 'margin') {
    parts.push(`<path d="M${PAPER_MARGIN_X} 0V${n(length)}" fill="none" stroke="${colors.margin}" stroke-width="${MARGIN_WIDTH}"/>`);
  }
  if (paper.style === 'grid') {
    // Squares are half a line apart, so the writing stands on every other one.
    const rows = across(first, rule / 2, length).map((y) => `M0 ${n(y)}H${PAPER_W}`);
    const columns = across(PAPER_W / 2, rule / 2, PAPER_W).map((x) => `M${n(x)} 0V${n(length)}`);
    parts.push(`<path d="${[...rows, ...columns].join('')}" fill="none" stroke="${colors.grid}" stroke-width="${GRID_WIDTH}"/>`);
  }
  if (paper.style === 'dotted') {
    // Each dot is a round cap on a 0.1-unit step, so every dot on the page is one path.
    const columns = across(PAPER_W / 2, rule, PAPER_W).filter((x) => x >= PAPER_SIDE / 2 && x <= PAPER_W - PAPER_SIDE / 2);
    const d = ruledLines(first, rule, length)
      .flatMap((y) => columns.map((x) => `M${n(x)} ${n(y)}h0.1`))
      .join('');
    parts.push(`<path d="${d}" fill="none" stroke="${colors.dot}" stroke-width="${DOT_SIZE}" stroke-linecap="round"/>`);
  }
  const cut = paper.edge ? PAPER_EDGE[paper.edge] : { head: 0, foot: 0 };
  if (!opts.goesOn || !PAPER_PRINT[paper.style]?.foot) parts.push(paperPrint(paper, { head: cut.head + printBelow(paper), foot: length - cut.foot }));
  if (opts.edged !== false) parts.push(edgeOf(paper, length, opts.goesOn));

  if (strokes.length > 0) {
    const lines: string[] = [];
    // Each tool is painted as its layers (`strokeLayers`), the same ones the apps draw while writing.
    for (const s of strokes) {
      const color = paintColor(s.color, paper.tone);
      for (const layer of strokeLayers(s)) {
        if (!layer.d) continue;
        const opacity = layer.opacity === 1 ? '' : ` stroke-opacity="${n2(layer.opacity)}"`;
        const cap = layer.cap === 'round' ? '' : ` stroke-linecap="${layer.cap}"`;
        const dash = layer.dash ? ` stroke-dasharray="${n(layer.dash[0])} ${n(layer.dash[1])}"` : '';
        lines.push(`<path d="${layer.d}" stroke="${color}" stroke-width="${n(layer.width)}"${opacity}${cap}${dash}/>`);
      }
    }
    parts.push(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}</g>`);
  }

  const stuck = (opts.stickers ?? []).filter((k) => k.on === undefined);
  if (stuck.length > 0) {
    // Copies of one sticker share its gradients, so each kind's are written once, with the first copy.
    const defined = new Set<string>();
    const placed = stuck.map((k) => {
      const place = `translate(${n(k.x)} ${n(k.y)}) rotate(${n(k.turn)}) scale(${n2(k.size / 100)}) translate(-50 -50)`;
      if (isPaintedSticker(k.kind)) {
        const href = opts.picture?.(k.kind);
        return href ? `<g transform="${place}"><image href="${escapeXml(href)}" width="100" height="100"/></g>` : '';
      }
      const inner = stickerInner(k.kind);
      const end = inner.indexOf('</defs>') + '</defs>'.length;
      const defs = defined.has(k.kind) ? '' : inner.slice(0, end);
      defined.add(k.kind);
      return `${defs}<g transform="${place}">${inner.slice(end)}</g>`;
    });
    parts.push(placed.join(''));
  }

  const t = `${prefix}t`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(width)}" height="${n2(height)}" viewBox="0 0 ${PAPER_W} ${n(length)}"` +
    `${fill ? ' preserveAspectRatio="xMidYMin slice"' : ''} role="img" aria-labelledby="${t}">` +
    `<title id="${t}">${escapeXml(opts.title ?? 'A sheet of letter paper')}</title>${parts.join('')}</svg>`
  );
}
