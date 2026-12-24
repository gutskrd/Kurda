import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PAPER,
  NOTE_TEXT,
  PAPER_H,
  PAPER_MARGIN_X,
  PAPER_PRINT,
  PAPER_SIDE,
  PAPER_W,
  letterPaperSvg,
  paintColor,
  paperColors,
  paperLay,
  strokeLayers,
  type LetterDecor,
  type LetterPaper,
  type PaperNote,
  type PaperSticker,
  type PaperStroke,
  type PaperTone,
} from '@kurda/shared';
import { writingFaceStyle } from '../lib/writingFaces';
import { PAGE_FOOT } from './paper';
import { PaperStickers } from './Stickers';
import './paper.css';

/**
 * A sheet of letter paper, read or written: the paper (shared letterPaperSvg) with the drawing over it, the body on its
 * ruled lines in the writer's face, the stickers and the notes. Every length is in units of a thousandth of the sheet's
 * width (`--u`, from a size container), so a letter looks the same at any size; only the type has a floor, for phones.
 * The face's baseline is measured (`useBaseline`) so the first line sits just above the first rule whatever the face.
 */

/** Half a page: the shortest sheet a letter is read on, and the step a longer one grows by, as paper folds. */
const HALF_PAGE = PAPER_H / 2;

/** How far above its rule a line of writing sits, in page units: a hair, so the letters stand on the line and their tails cross it. */
const LIFT = 5;

/** Where the writing begins on 'margin' paper: a little after its red line. */
const MARGIN_WRITING = PAPER_MARGIN_X + 30;

/** Whether the page is drawn dark (theme/theme.ts puts the scheme on the root element), followed as it changes. */
export function useScheme(): 'light' | 'dark' {
  const read = (): 'light' | 'dark' => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const [scheme, setScheme] = useState(read);
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => setScheme(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return scheme;
}

/** The sheet's custom properties: colours from the shared paperColors, measures in units of `--u`, and the writing inset. */
export function sheetStyle(paper: LetterPaper, scheme: 'light' | 'dark'): React.CSSProperties {
  const c = paperColors(paper, scheme);
  const { text, rule, first } = paperLay(paper);
  return {
    '--sheet': c.sheet,
    '--sheet-ink': c.ink,
    '--sheet-muted': c.muted,
    '--sheet-edge': c.edge,
    '--page-u': PAPER_H,
    '--rule-u': rule,
    '--top-u': first - LIFT,
    '--foot-u': PAPER_SIDE + (PAPER_PRINT[paper.style]?.foot ?? 0),
    '--side-u': PAPER_SIDE,
    '--start-u': paper.style === 'margin' ? MARGIN_WRITING : PAPER_SIDE,
    '--type-u': text,
  } as React.CSSProperties;
}

/** A note's place, size, colour and turn on its sheet. */
export function noteStyle(note: PaperNote, tone: LetterPaper['tone']): React.CSSProperties {
  return {
    '--x': note.x,
    '--y': note.y,
    '--note-u': NOTE_TEXT[note.size],
    '--turn': `${note.turn}deg`,
    color: paintColor(note.color, tone),
  } as React.CSSProperties;
}

/** How far down the page the drawing, the notes and the stickers reach, in page units, with the page's foot margin under them. */
export function reachOf(strokes: readonly PaperStroke[], notes: readonly PaperNote[], stickers: readonly PaperSticker[] = []): number {
  let reach = 0;
  for (const s of strokes) {
    for (let i = 1; i < s.points.length; i += 2) reach = Math.max(reach, (s.points[i] as number) + s.width / 2);
  }
  // a note is measured as a line or two of its type below its centre
  for (const n of notes) reach = Math.max(reach, n.y + NOTE_TEXT[n.size]);
  for (const k of stickers) if (k.on === undefined) reach = Math.max(reach, k.y + k.size / 2);
  return reach > 0 ? reach + PAPER_SIDE : 0;
}

/**
 * Measures where the sheet's type puts its baseline and sets `--baseline`, so the first line sits on the first rule;
 * remeasured on width changes and when a face arrives, with the stylesheet's estimate until then.
 */
export function useBaseline(sheet: React.RefObject<HTMLElement | null>, probe: React.RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = sheet.current;
    const mark = probe.current?.firstElementChild as HTMLElement | null | undefined;
    if (!el || !mark) return;
    const measure = (): void => {
      const at = mark.offsetTop;
      if (at > 0) el.style.setProperty('--baseline', `${at}px`);
    };
    measure();
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      fonts?.removeEventListener?.('loadingdone', measure);
    };
  }, [sheet, probe]);
}

/** The line used to find the baseline: one letter and a mark with no height of its own, which sits on the baseline. */
export function BaselineProbe({ probeRef }: { probeRef: React.RefObject<HTMLSpanElement | null> }): React.JSX.Element {
  return (
    <span className="paper-probe" ref={probeRef} aria-hidden="true">
      <span className="paper-probe-mark" />x
    </span>
  );
}

/**
 * The lines drawn on a sheet, in page units over a sheet `length` long: every tool laid down as its passes of paint
 * (shared strokeLayers), as the phone and the server draw them. Drawn again only when the lines or the paper change.
 */
export const PaperStrokes = memo(function PaperStrokes({
  strokes,
  tone,
  length,
  className,
}: {
  strokes: readonly PaperStroke[];
  tone: PaperTone;
  length: number;
  className?: string;
}): React.JSX.Element | null {
  if (strokes.length === 0) return null;
  return (
    <svg className={className} viewBox={`0 0 ${PAPER_W} ${length}`} aria-hidden="true" focusable="false">
      <g fill="none" strokeLinejoin="round">
        {strokes.flatMap((s, i) => {
          const color = paintColor(s.color, tone);
          return strokeLayers(s).map((layer, j) =>
            layer.d ? (
              <path
                key={`${i}.${j}`}
                d={layer.d}
                stroke={color}
                strokeWidth={layer.width}
                strokeOpacity={layer.opacity === 1 ? undefined : layer.opacity}
                strokeLinecap={layer.cap}
                strokeDasharray={layer.dash ? layer.dash.join(' ') : undefined}
              />
            ) : null,
          );
        })}
      </g>
    </svg>
  );
});

/**
 * The paper and its drawing behind the sheet: decorative when nothing is drawn, otherwise titled `label` so screen
 * readers hear there is a drawing. It ignores the pointer, so the title is never a tooltip.
 */
export function PaperArt({ paper, strokes, length, label }: { paper: LetterPaper; strokes: readonly PaperStroke[]; length: number; label?: string }): React.JSX.Element {
  const id = `lp${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const named = Boolean(label) && strokes.length > 0;
  const art = Math.min(PAGE_FOOT, Math.max(PAPER_W / 4, length));
  // The shared picture draws the sheet alone; the lines go over it from strokeLayers, the one description of each tool.
  const svg = useMemo(
    () => ({ __html: letterPaperSvg({ paper, strokes: [], length: art, title: named ? label : undefined, idPrefix: id }) }),
    [paper, art, label, named, id],
  );
  return (
    <div className="paper-art" aria-hidden={named ? undefined : true}>
      <div dangerouslySetInnerHTML={svg} />
      <PaperStrokes strokes={strokes} tone={paper.tone} length={art} className="paper-art-strokes" />
    </div>
  );
}

/** A letter as read on its paper, with drawing, stickers and notes; at least half a page, growing by half pages with its content. */
export function LetterOnPaper({
  body,
  decor,
  drawnLabel,
  notesLabel,
}: {
  body: string;
  decor: LetterDecor | null;
  /** what the drawing is, for whoever cannot see it */
  drawnLabel: string;
  /** what the list of notes is called */
  notesLabel: string;
}): React.JSX.Element {
  const paper = decor?.paper ?? DEFAULT_PAPER;
  const strokes = decor?.strokes ?? NONE_DRAWN;
  const notes = decor?.notes ?? NONE_PLACED;
  const stickers = decor?.stickers ?? NONE_STUCK;
  const scheme = useScheme();
  const sheet = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  useBaseline(sheet, probe);
  const words = useUnitsTall(text, sheet);
  const reach = Math.max(words, reachOf(strokes, notes, stickers));
  const length = Math.min(PAGE_FOOT, Math.max(HALF_PAGE, Math.ceil(reach / HALF_PAGE) * HALF_PAGE));
  return (
    <div className="paper-frame">
      <div
        className={`paper-sheet is-read${length > PAPER_H ? ' is-two' : ''}`}
        ref={sheet}
        style={{ ...sheetStyle(paper, scheme), ...writingFaceStyle(paper.font, body), '--length-u': length } as React.CSSProperties}
      >
        <PaperArt paper={paper} strokes={strokes} length={length} label={drawnLabel} />
        <BaselineProbe probeRef={probe} />
        <p className="paper-body" ref={text} dir="auto">
          {body}
        </p>
        <PaperStickers stickers={stickers} />
        {notes.length > 0 && (
          <ul className="paper-notes" aria-label={notesLabel}>
            {notes.map((n, i) => (
              <li key={i} className="paper-note" style={noteStyle(n, paper.tone)} dir="auto">
                {n.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const NONE_DRAWN: PaperStroke[] = [];
const NONE_PLACED: PaperNote[] = [];
const NONE_STUCK: PaperSticker[] = [];

/** How tall an element is in page units, measured against its sheet's width, followed as either changes; 0 where nothing is laid out. */
export function useUnitsTall(el: React.RefObject<HTMLElement | null>, sheet: React.RefObject<HTMLElement | null>): number {
  const [units, setUnits] = useState(0);
  useLayoutEffect(() => {
    const node = el.current;
    const page = sheet.current;
    if (!node || !page) return;
    const measure = (): void => {
      const width = page.clientWidth;
      setUnits(width > 0 ? Math.ceil((node.offsetHeight * PAPER_W) / width) : 0);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(page);
    return () => observer.disconnect();
  }, [el, sheet]);
  return units;
}
