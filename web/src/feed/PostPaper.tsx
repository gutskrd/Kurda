import { useRef } from 'react';
import {
  PAPER_H, PAPER_SIDE, PAPER_W, isPlainDecor, pageDecor, paperColors, paperLay, paperPages, paperStickers, photoRatio, stickersOnPictures, writtenPages, type LetterDecor, type PaperSticker,
} from '@kurda/shared';
import type { SlideImage } from '../composer/PostPictures';
import { useT } from '../i18n/I18nProvider';
import { writingFaceStyle } from '../lib/writingFaces';
import { BaselineProbe, PaperArt, noteStyle, reachOf, sheetStyle, useBaseline, useScheme, useUnitsTall } from '../letters/PaperSheet';
import { PAGE_FOOT } from '../letters/paper';
import { PaperStickers } from '../letters/Stickers';
import './postPaper.css';

/**
 * A post written on paper (shared checkPostDecor), read as a letter is (letters/PaperSheet.tsx): its words on the sheet
 * in their face, with the drawing, the stickers and the notes. On a card the sheet is at most as tall as it is wide and
 * fades where the post goes on; on the post's own page it is whole. Over pictures a post carries only its face and paper
 * colour, so its words sit on a strip of that colour instead, and its stickers are on the pictures themselves.
 */

/**
 * Whether a post's paper shows at all: a plain one, or none from an older API, leaves the post as it always was. Stickers
 * on its pictures are shown with the pictures, so they alone do not put the words on paper.
 */
export function decorated(decor: LetterDecor | null | undefined): decor is LetterDecor {
  return Boolean(decor?.paper) && !isPlainDecor({ ...decor!, sides: undefined, stickers: paperStickers(decor) });
}

/** The stickers on each of a post's pictures, by the picture's place among those shown. */
export function pictureStickers(decor: LetterDecor | null | undefined): Map<number, PaperSticker[]> {
  const on = new Map<number, PaperSticker[]>();
  for (const s of stickersOnPictures(decor)) on.set(s.on!, [...(on.get(s.on!) ?? []), s]);
  return on;
}

/** Whether anything is drawn or stuck on one of its pages, which a post with pictures cannot carry; the first page's stickers are asked for apart. */
export const drawnOn = (decor: LetterDecor | null | undefined): boolean =>
  Boolean(decor) && paperPages(decor).some((page, i) => page.strokes.length > 0 || Boolean(page.photos?.length) || page.notes.length > 0 || (i > 0 && (page.stickers?.length ?? 0) > 0));

const NO_PICTURES: readonly SlideImage[] = [];

/** The fewest lines a sheet has on a card. */
const CARD_LINES = 3;
/** The tallest sheet on a card: a square, so a post on paper takes no more of the wall than one with a picture. */
const CARD_MOST = PAPER_W;
/** The shortest sheet on the post's own page, and the step a longer one grows by, as a letter's does. */
const HALF_PAGE = PAPER_H / 2;

/** A post's sheets are shown as they were laid out, whole and never grown or cut, where several people made it or photos lie on them. */
export const madeWhole = (post: { makers?: readonly unknown[] }, decor: Pick<LetterDecor, 'photos'>): boolean => Boolean(post.makers?.length || decor.photos?.length);

/** The photos laid on a sheet as prints, white all round, under everything drawn there. */
function PaperPrints({ photos, pictures }: { photos: NonNullable<LetterDecor['photos']>; pictures: readonly SlideImage[] }): React.JSX.Element {
  const t = useT();
  return (
    <>
      {photos.map(({ picture, x, y, size, turn }) => {
        const image = pictures[picture];
        const label = image?.alt?.trim() || t('pictures.viewerN', { n: picture + 1, total: pictures.length });
        return (
          <span key={picture} className="paper-print" style={{ '--x': x, '--y': y, '--size': size, '--turn': `${turn}deg`, aspectRatio: photoRatio(image ?? { width: null, height: null }) } as React.CSSProperties}>
            {image?.url && image.state !== 'removed' ? <img src={image.url} alt={label} loading="lazy" decoding="async" /> : null}
          </span>
        );
      })}
    </>
  );
}

/** A post on its paper: on a card (`card`), or whole on its own page; `board` takes the stickers' place while they are placed. */
export function PostOnPaper({
  body,
  decor,
  card = false,
  whole = false,
  pictures = NO_PICTURES,
  board,
}: {
  body: string;
  decor: LetterDecor;
  card?: boolean;
  /** The sheet is one page long whatever is on it (`madeWhole`). */
  whole?: boolean;
  /** The post's pictures, some of which may lie on this sheet as prints. */
  pictures?: readonly SlideImage[];
  board?: React.ReactNode;
}): React.JSX.Element {
  const t = useT();
  const paper = decor.paper;
  const scheme = useScheme();
  const sheet = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  useBaseline(sheet, probe);
  const words = useUnitsTall(text, sheet);
  const stickers = paperStickers(decor);
  const { first, rule } = paperLay(paper);
  const reach = Math.max(words, reachOf(decor.strokes, decor.notes, stickers));
  // Measured before the first paint, so the card takes its height at once; it grows by whole lines, never past a square.
  const length = whole
    ? PAPER_H
    : card
    ? Math.min(CARD_MOST, Math.max(first + rule * CARD_LINES + PAPER_SIDE, Math.ceil(reach / rule) * rule))
    : Math.min(PAGE_FOOT, Math.max(HALF_PAGE, Math.ceil(reach / HALF_PAGE) * HALF_PAGE));
  const cut = card && !whole && reach > CARD_MOST;
  return (
    <div className={`paper-frame post-sheet${card ? ' is-card' : ' is-page'}${cut ? ' is-cut' : ''}`}>
      <div
        className={`paper-sheet is-read${!card && length > PAPER_H ? ' is-two' : ''}`}
        ref={sheet}
        style={{ ...sheetStyle(paper, scheme), ...writingFaceStyle(paper.font, body), '--length-u': length } as React.CSSProperties}
      >
        <PaperArt paper={paper} strokes={decor.strokes} length={length} label={t('post.paper.drawn')} under={decor.photos && <PaperPrints photos={decor.photos} pictures={pictures} />} />
        <BaselineProbe probeRef={probe} />
        <p className="paper-body" ref={text} dir="auto">
          {body}
        </p>
        {board ?? <PaperStickers stickers={stickers} />}
        {decor.notes.length > 0 && (
          <ul className="paper-notes" aria-label={t('post.paper.notes')}>
            {decor.notes.map((n, i) => (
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

/** A text on its own page: its sheet, or one under another when it was written over several, each named by its number. */
export function PostSheets({ body, decor, whole = false }: { body: string; decor: LetterDecor; whole?: boolean }): React.JSX.Element {
  const t = useT();
  const pages = writtenPages(body, decor);
  if (pages.length === 1) return <PostOnPaper body={body} decor={decor} whole={whole} />;
  return (
    <ol className="post-pages">
      {pages.map(({ words }, i) => (
        <li key={i} aria-label={t('post.pageOf', { n: i + 1, total: pages.length })}>
          <PostOnPaper body={words} decor={pageDecor(decor, i)!} whole={whole} />
        </li>
      ))}
    </ol>
  );
}

/** The colours of a post's paper and the face for `text`, for words that are on it without being on a sheet. */
export function paperWordsStyle(decor: LetterDecor, scheme: 'light' | 'dark', text: string): React.CSSProperties {
  const c = paperColors(decor.paper, scheme);
  return { '--sheet': c.sheet, '--sheet-ink': c.ink, '--sheet-muted': c.muted, '--sheet-edge': c.edge, ...writingFaceStyle(decor.paper.font, text) } as React.CSSProperties;
}

/** A post's words over its pictures, on a strip of its paper's colour and in its face. */
export function PostStrip({
  decor,
  text,
  className,
  dir,
  children,
}: {
  decor: LetterDecor;
  /** the words it holds, whose script picks the face */
  text: string;
  className?: string;
  dir?: 'auto';
  children: React.ReactNode;
}): React.JSX.Element {
  const scheme = useScheme();
  return (
    <div className={`post-strip${className ? ` ${className}` : ''}`} dir={dir} style={paperWordsStyle(decor, scheme, text)}>
      {children}
    </div>
  );
}
