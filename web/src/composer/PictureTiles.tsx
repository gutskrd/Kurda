import { useEffect, useId, useRef, useState } from 'react';
import { numberText, POST_ALT_MAX, postTextLength, type PaperSticker, type PictureRejection, type PictureReviewState } from '@kurda/shared';
import { BlockIcon, CheckIcon, ChevronIcon, CloseIcon, DrawIcon, ShieldIcon, StickerIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { PictureStickers, usePictureRatio } from '../letters/Stickers';
import { PictureRefusal } from '../pictures/PictureCheck';
import { textDir } from './textDir';

/** A picture in the composer: what the draft keeps, and what only this page knows. */
export interface ComposerPicture {
  /** This page's own id for it. */
  id: string;
  /** The picked file while this page has it, needed to upload again after an edit or an "I made this" change. */
  file: File | null;
  /** What the tile shows: an object URL or the uploaded picture's address. */
  previewUrl: string | null;
  mediaKey: string | null;
  /** The uploaded picture's public address, which a draft keeps to show it again. */
  serverUrl: string | null;
  altText: string;
  /** "I made this", which adds the signature at upload. */
  ownWork: boolean;
  status: 'uploading' | 'ready' | 'failed';
  /** From 0 to 1 while uploading. */
  progress: number;
  error: string | null;
  /** Uploaded, and shown to others at once (`clear`) or only once a person has checked it (`held`); null before then. */
  review: PictureReviewState | null;
  /** Refused at upload, with its reason and whether a person can be asked to look; uploading it again cannot help. */
  rejection: PictureRejection | null;
  /** Already on the post being edited, so its signature is settled. */
  existing: boolean;
}

/** How long a finger rests on a tile before it can be dragged, so a swipe still scrolls the composer. */
const HOLD_MS = 220;

/** How far a pointer may move before a press stops being one: a mouse starts dragging, a finger has scrolled. */
const SLOP_PX = 6;

/**
 * The pictures on a post being written, as a grid of tiles with the count against the limit ("12 / 30") above them:
 * upload progress, errors and retry, remove, and describe. A tile is dragged to a new place (a finger rests on it
 * first), or moved with its arrows from the keyboard, and the new place is announced. "Describe" opens the details
 * (alt text, "I made this", Edit, move) below rather than in a nested dialog. A tile says "ALT" until described and
 * shows a tick once it is. A picture held for a person to check is marked, with one line under the tiles saying so; a
 * refused one is dimmed, and why it was refused is said under the tiles (PictureRefusals). Each shows its stickers
 * where they are stuck, cropped with the picture.
 */
export function PictureTiles({
  pictures,
  stickers = {},
  max,
  openId,
  onOpen,
  onRemove,
  onRetry,
  onMove,
}: {
  pictures: ComposerPicture[];
  /** The stickers on each picture, by its id. */
  stickers?: Readonly<Record<string, readonly PaperSticker[]>>;
  /** How many this post may have. */
  max: number;
  /** Whose details are open. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onMove: (from: number, to: number) => void;
}): React.JSX.Element | null {
  const t = useT();
  const heldId = useId();
  const list = useRef<HTMLUListElement>(null);
  const [said, setSaid] = useState('');
  const drag = useTileDrag(list, pictures, onMove, (to, total) => setSaid(t('composer.movedTo', { n: to + 1, total })));
  if (pictures.length === 0) return null;
  const held = pictures.some((p) => p.status === 'ready' && p.review === 'held');
  const last = pictures.length - 1;
  const move = (from: number, to: number): void => {
    onMove(from, to);
    setSaid(t('composer.movedTo', { n: to + 1, total: pictures.length }));
  };
  return (
    <>
      <div className="cmp-tiles-head">
        <span className="cmp-tiles-count" role="img" aria-label={t('composer.pictureCountLabel', { n: pictures.length, max })}>
          {t('composer.pictureCount', { n: pictures.length, max })}
        </span>
        {pictures.length > 1 && <span className="cmp-tiles-hint">{t('composer.reorderHint')}</span>}
      </div>
      <ul ref={list} className={`cmp-tiles cmp-tiles-${Math.min(pictures.length, 4)}`} aria-label={t('composer.pictures')}>
        {pictures.map((p, i) => {
          const n = i + 1;
          const described = postTextLength(p.altText) > 0;
          const isHeld = p.status === 'ready' && p.review === 'held';
          return (
            <li
              key={p.id}
              className={`cmp-tile${openId === p.id ? ' is-open' : ''}${p.status === 'failed' ? ' is-failed' : ''}${p.rejection ? ' is-refused' : ''}${drag.id === p.id ? ' is-dragging' : ''}`}
              aria-describedby={isHeld ? heldId : undefined}
              onPointerDown={(e) => drag.start(e, p.id)}
              onContextMenu={(e) => {
                // a finger resting on a tile is starting to drag it, not asking for the picture's menu
                if (drag.id) e.preventDefault();
              }}
            >
              {p.previewUrl ? (
                <TilePicture src={p.previewUrl} alt={described ? p.altText : t('composer.pictureN', { n })} stickers={stickers[p.id]} />
              ) : (
                <span className="cmp-tile-empty" aria-hidden="true" />
              )}

              {p.status === 'uploading' && (
                <span className="cmp-tile-progress" role="progressbar" aria-label={t('composer.uploadingN', { n })}
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.progress * 100)}>
                  <span style={{ '--p': Math.max(0.04, p.progress) } as React.CSSProperties} />
                </span>
              )}

              {isHeld && (
                <span className="cmp-tile-held" aria-hidden="true">
                  <ShieldIcon size={14} />
                </span>
              )}

              {p.status === 'failed' && p.rejection && (
                <span className="cmp-tile-failed" aria-hidden="true">
                  <BlockIcon size={26} />
                </span>
              )}
              {p.status === 'failed' && !p.rejection && (
                <span className="cmp-tile-failed">
                  <span className="cmp-tile-why">{p.error}</span>
                  {p.file && (
                    <button type="button" className="cmp-chip" onClick={() => onRetry(p.id)}>
                      {t('common.retry')}
                    </button>
                  )}
                </span>
              )}

              <button type="button" className="cmp-tile-remove" aria-label={t('composer.removePictureN', { n })} onClick={() => onRemove(p.id)}>
                <CloseIcon size={16} />
              </button>

              {p.status !== 'failed' && (
                <button
                  type="button"
                  className={`cmp-tile-alt${described ? ' is-done' : ''}`}
                  aria-expanded={openId === p.id}
                  aria-label={described ? t('composer.editDetailsN', { n }) : t('composer.describeN', { n })}
                  onClick={() => onOpen(openId === p.id ? null : p.id)}
                >
                  {described && <CheckIcon size={14} />}
                  {t('composer.alt')}
                </button>
              )}

              {pictures.length > 1 && (
                <span className="cmp-tile-move">
                  <button type="button" className="cmp-move-earlier" aria-label={t('composer.moveEarlier', { n })} disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ChevronIcon size={14} weight="bold" />
                  </button>
                  <button type="button" className="cmp-move-later" aria-label={t('composer.moveLater', { n })} disabled={i === last} onClick={() => move(i, i + 1)}>
                    <ChevronIcon size={14} weight="bold" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
      {held && (
        <p className="cmp-held" id={heldId}>
          <ShieldIcon size={14} />
          {t('pictureCheck.held.upload')}
        </p>
      )}
    </>
  );
}

/** A tile's picture filling it, with its stickers cropped the same way. */
function TilePicture({ src, alt, stickers }: { src: string; alt: string; stickers?: readonly PaperSticker[] }): React.JSX.Element {
  const [ratio, onLoad] = usePictureRatio();
  return (
    <>
      <img src={src} alt={alt} draggable={false} onLoad={onLoad} />
      {stickers && <PictureStickers stickers={stickers} ratio={ratio} fit="cover" />}
    </>
  );
}

/** Why each refused picture was refused, with the way to ask a person, numbered when the post has more than one. */
export function PictureRefusals({ pictures }: { pictures: ComposerPicture[] }): React.JSX.Element | null {
  const t = useT();
  const refused = pictures.map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => p.rejection);
  if (refused.length === 0) return null;
  return (
    <div className="cmp-refusals">
      {refused.map(({ p, n }) => (
        <section key={p.id} aria-label={t('composer.pictureN', { n })}>
          {pictures.length > 1 && <h3 className="cmp-refusal-n">{t('composer.pictureN', { n })}</h3>}
          <PictureRefusal rejection={p.rejection!} />
        </section>
      ))}
    </div>
  );
}

/**
 * Dragging a tile to a new place. A mouse drags once it moves; a finger rests on the tile first (HOLD_MS), so a swipe
 * over the tiles still scrolls. While a tile is held its neighbours make way as it passes over them, and the page does
 * not scroll under the finger. Buttons inside a tile keep their own presses.
 */
function useTileDrag(
  list: React.RefObject<HTMLUListElement | null>,
  pictures: ComposerPicture[],
  onMove: (from: number, to: number) => void,
  onDropped: (to: number, total: number) => void,
): { id: string | null; start: (e: React.PointerEvent, id: string) => void } {
  const [id, setId] = useState<string | null>(null);
  const latest = useRef({ pictures, onMove, onDropped });
  latest.current = { pictures, onMove, onDropped };
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: React.PointerEvent, tileId: string): void => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    stop.current?.();
    const from = { x: e.clientX, y: e.clientY };
    const pointer = e.pointerId;
    const touch = e.pointerType !== 'mouse';
    let dragging = false;
    let moved = false;
    const begin = (): void => {
      dragging = true;
      setId(tileId);
    };
    const timer = touch ? window.setTimeout(begin, HOLD_MS) : null;
    const onPointerMove = (ev: PointerEvent): void => {
      if (ev.pointerId !== pointer) return;
      if (!dragging) {
        const far = Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > SLOP_PX;
        if (far && touch) end();
        else if (far) begin();
        if (!dragging) return;
      }
      // the tile under the pointer makes way for the one being dragged
      const tiles = [...(list.current?.children ?? [])] as HTMLElement[];
      const over = tiles.findIndex((tile) => {
        const r = tile.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      });
      const { pictures: now, onMove: move } = latest.current;
      const at = now.findIndex((p) => p.id === tileId);
      if (over >= 0 && at >= 0 && over !== at) {
        move(at, over);
        moved = true;
      }
    };
    // a finger holding a tile drags it rather than the page
    const holdPage = (ev: TouchEvent): void => {
      if (dragging) ev.preventDefault();
    };
    const end = (): void => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', holdPage);
      stop.current = null;
      if (dragging && moved) {
        const { pictures: now, onDropped: dropped } = latest.current;
        dropped(now.findIndex((p) => p.id === tileId), now.length);
      }
      dragging = false;
      setId(null);
    };
    const onPointerUp = (ev: PointerEvent): void => {
      if (ev.pointerId === pointer) end();
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', holdPage, { passive: false });
    stop.current = end;
  };

  return { id, start };
}

/** The open picture's details: its description, whether you made it, Edit, stickers, and moving it in the slideshow. */
export function PictureDetails({
  picture,
  index,
  total,
  onMove,
  onAltChange,
  onOwnWorkChange,
  onEdit,
  onStickers,
  onDone,
}: {
  picture: ComposerPicture;
  index: number;
  total: number;
  /** Moves it to this place among the post's pictures. */
  onMove: (to: number) => void;
  onAltChange: (text: string) => void;
  onOwnWorkChange: (own: boolean) => void;
  /** Omitted when this page does not have the file to edit. */
  onEdit?: () => void;
  /** Opens it large to put stickers on. */
  onStickers?: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const altId = useId();
  const ownId = useId();
  const used = postTextLength(picture.altText);
  // The signature is set at upload, so only a picture this page still has can be uploaded again.
  const canChangeOwn = !picture.existing && picture.file !== null;

  return (
    <section className="cmp-details" aria-label={t('composer.detailsN', { n: index + 1 })}>
      <label className="cmp-label" htmlFor={altId}>
        {t('composer.altLabel')}
      </label>
      <textarea
        id={altId}
        dir={textDir(picture.altText)}
        className="input cmp-input cmp-alt"
        rows={2}
        value={picture.altText}
        placeholder={t('composer.altPlaceholder')}
        aria-describedby={`${altId}-hint`}
        onChange={(e) => onAltChange(e.target.value)}
      />
      <p className="cmp-hint" id={`${altId}-hint`}>
        {t('composer.altHint')}
        {used > POST_ALT_MAX * 0.9 && (
          <span className={used > POST_ALT_MAX ? ' cmp-over' : ''}> {t('composer.charsLeft', { n: numberText(POST_ALT_MAX - used, locale) })}</span>
        )}
      </p>

      {picture.existing ? (
        // The server does not say whether a posted picture was signed, so no switch claims either way.
        <p className="cmp-hint cmp-own-posted">{t('composer.ownWorkPosted')}</p>
      ) : (
        <>
          <div className="cmp-switch-row">
            <input
              id={ownId}
              type="checkbox"
              role="switch"
              className="cmp-switch"
              checked={picture.ownWork}
              disabled={!canChangeOwn}
              aria-describedby={`${ownId}-hint`}
              onChange={(e) => onOwnWorkChange(e.target.checked)}
            />
            <label htmlFor={ownId} className="cmp-switch-label">
              {t('composer.ownWork')}
            </label>
          </div>
          <p className="cmp-hint" id={`${ownId}-hint`}>
            {canChangeOwn ? t('composer.ownWorkHint') : t('composer.ownWorkFixed')}
          </p>
        </>
      )}

      <div className="cmp-details-actions">
        {total > 1 && (
          <>
            <button type="button" className="cmp-chip" disabled={index === 0} onClick={() => onMove(index - 1)}>
              <ChevronIcon size={14} className="cmp-chev-back" />
              {t('composer.moveEarlier', { n: index + 1 })}
            </button>
            <button type="button" className="cmp-chip" disabled={index === total - 1} onClick={() => onMove(index + 1)}>
              {t('composer.moveLater', { n: index + 1 })}
              <ChevronIcon size={14} />
            </button>
          </>
        )}
        {onEdit && (
          <button type="button" className="cmp-chip" onClick={onEdit}>
            <DrawIcon size={16} />
            {t('composer.editPicture')}
          </button>
        )}
        {onStickers && (
          <button type="button" className="cmp-chip" onClick={onStickers}>
            <StickerIcon size={16} />
            {t('letters.paper.tool.stickers')}
          </button>
        )}
        <button type="button" className="cmp-chip cmp-chip-strong" onClick={onDone}>
          {t('composer.detailsDone')}
        </button>
      </div>
    </section>
  );
}
