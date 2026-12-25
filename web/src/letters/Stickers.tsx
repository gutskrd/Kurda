import { useEffect, useId, useRef, useState } from 'react';
import {
  PICTURE_W,
  STICKERS_MAX,
  STICKER_LABELS,
  STICKER_SETS,
  STICKER_SIZES,
  STICKER_TURN_MAX,
  isPaintedSticker,
  isStickerKind,
  stickerSays,
  stickerSize,
  stickerSpot,
  stickerSvg,
  type DrawnSticker,
  type PaperSticker,
  type StickerKind,
  type StickerSet,
} from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import { useT } from '../i18n/I18nProvider';
import { CloseIcon } from '../components/icons';
import { captureIfPossible } from '../images/layers';
import './paper.css';
import './stickers.css';

/**
 * Stickers on a sheet of paper and on a post's pictures (shared `PaperSticker`): read as images of the shared drawing or painting,
 * and placed from a tray onto a board where each is dragged, sized and turned by its corner, or moved with the keys.
 * Places are in the sheet's or the picture's own units (`--u`, a thousandth of its width), so they hold at any size.
 */

/** Each drawn sticker's name, for whoever cannot see it. */
export const STICKER_NAMES: Readonly<Record<DrawnSticker, MessageKey>> = {
  hevalo: 'letters.sticker.hevalo',
  streak: 'letters.sticker.streak',
  zer: 'letters.sticker.zer',
  gift: 'letters.sticker.gift',
  chest: 'letters.sticker.chest',
  pigeon: 'letters.sticker.pigeon',
  book: 'letters.sticker.book',
  trophy: 'letters.sticker.trophy',
  tea: 'letters.sticker.tea',
  saz: 'letters.sticker.saz',
  narcissus: 'letters.sticker.narcissus',
  pomegranate: 'letters.sticker.pomegranate',
  mountains: 'letters.sticker.mountains',
  newroz: 'letters.sticker.newroz',
  kilim: 'letters.sticker.kilim',
  rose: 'letters.sticker.rose',
  heart: 'letters.sticker.heart',
  star: 'letters.sticker.star',
  sparkle: 'letters.sticker.sparkle',
  moon: 'letters.sticker.moon',
  rainbow: 'letters.sticker.rainbow',
  cloud: 'letters.sticker.cloud',
};

/** A sticker's name: a painted one, which the phone app sticks on, is called by the words on it or its English name. */
const stickerName = (t: ReturnType<typeof useT>, kind: StickerKind): string => (isPaintedSticker(kind) ? (stickerSays(kind)?.says ?? STICKER_LABELS[kind]) : t(STICKER_NAMES[kind]));

/** A sticker sent by itself from the phone app, as a message or a comment; one this version does not know is named as a sticker. */
export function SentSticker({ kind }: { kind: string | null | undefined }): React.JSX.Element {
  const t = useT();
  if (!isStickerKind(kind)) return <em className="muted">{t('chat.preview.sticker')}</em>;
  return <img className="sent-sticker" src={stickerUrl(kind)} alt={t('chat.sticker', { name: stickerName(t, kind) })} width={132} height={132} draggable={false} />;
}

const SET_NAMES: Readonly<Record<StickerSet, MessageKey>> = {
  hevalo: 'letters.stickers.set.hevalo',
  kurdish: 'letters.stickers.set.kurdish',
  mood: 'letters.stickers.set.mood',
};
const SETS = Object.keys(STICKER_SETS) as StickerSet[];

const urls = new Map<DrawnSticker, string>();

/** A sticker's image address: its painting's, or its drawing itself, made once per kind. */
export function stickerUrl(kind: StickerKind): string {
  if (isPaintedSticker(kind)) return `/paper-stickers/${kind}.webp`;
  let url = urls.get(kind);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stickerSvg({ kind }))}`;
    urls.set(kind, url);
  }
  return url;
}

/** How far a sticker's centre may go: across the sheet or picture, and down it. */
export interface StickerRoom {
  w: number;
  h: number;
}

/** The room on a picture of this shape, as tall as the shared check lets a sticker reach. */
export const pictureRoom = (ratio: number): StickerRoom => ({ w: PICTURE_W, h: Math.round(Math.min(PICTURE_W * 4, PICTURE_W / (ratio > 0 ? ratio : 1))) });

/** A sticker kept to whole units, its centre inside the room, its width and turn inside the shared limits. */
export function keptSticker(s: PaperSticker, room: StickerRoom): PaperSticker {
  const [least, most] = STICKER_SIZES;
  return {
    ...s,
    x: Math.max(0, Math.min(room.w, Math.round(s.x))),
    y: Math.max(0, Math.min(room.h, Math.round(s.y))),
    size: Math.max(least, Math.min(most, Math.round(s.size))),
    turn: Math.max(-STICKER_TURN_MAX, Math.min(STICKER_TURN_MAX, Math.round(s.turn))) || 0,
  };
}

/** The `count`th sticker stuck on near a spot, where the shared spiral puts it so none hides another (letter-paper.ts `stickerSpot`). */
export function newSticker(kind: StickerKind, at: { x: number; y: number }, room: StickerRoom, count = 0): PaperSticker {
  const spot = stickerSpot(at, { width: room.w, height: room.h }, count);
  return keptSticker({ kind, x: spot.x, y: spot.y, size: stickerSize(kind), turn: spot.turn }, room);
}

function stickerStyle(s: PaperSticker): React.CSSProperties {
  return { '--x': s.x, '--y': s.y, '--size': s.size, '--turn': `${s.turn}deg` } as React.CSSProperties;
}

/** The stickers on a sheet, as read: over the words and the drawing, never in the way of a pointer. */
export function PaperStickers({ stickers }: { stickers: readonly PaperSticker[] }): React.JSX.Element | null {
  const stuck = stickers.filter((s) => s.on === undefined);
  if (stuck.length === 0) return null;
  return (
    <div className="stk-layer" aria-hidden="true">
      {stuck.map((s, i) => (
        <img key={i} className="stk" src={stickerUrl(s.kind)} alt="" draggable={false} style={stickerStyle(s)} />
      ))}
    </div>
  );
}

/**
 * The stickers on a picture, laid over it in a frame of the picture's own shape fitted as the picture is: whole inside
 * its box (`contain`) or filling it and cropped (`cover`). Nothing shows until the picture's shape is known.
 */
export function PictureStickers({ stickers, ratio, fit }: { stickers: readonly PaperSticker[]; ratio: number | null; fit: 'contain' | 'cover' }): React.JSX.Element | null {
  if (stickers.length === 0 || !ratio) return null;
  return (
    <span className={`stk-over is-${fit}`} style={{ '--ratio': ratio } as React.CSSProperties} aria-hidden="true">
      <span className="stk-frame">
        {stickers.map((s, i) => (
          <img key={i} className="stk" src={stickerUrl(s.kind)} alt="" draggable={false} style={stickerStyle(s)} />
        ))}
      </span>
    </span>
  );
}

/** A picture's shape, from its known size or else from the image once it loads. */
export function usePictureRatio(width?: number | null, height?: number | null): [number | null, (e: React.SyntheticEvent<HTMLImageElement>) => void] {
  const [loaded, setLoaded] = useState<number | null>(null);
  const known = width && height ? width / height : null;
  const onLoad = (e: React.SyntheticEvent<HTMLImageElement>): void => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) setLoaded(img.naturalWidth / img.naturalHeight);
  };
  return [known ?? loaded, onLoad];
}

const NUDGE: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const GROW: Readonly<Record<string, number>> = { '+': 10, '=': 10, '-': -10, '_': -10, '−': -10 };
const TURN: Readonly<Record<string, number>> = { '[': -5, ']': 5 };

/** A sticker held by the pointer: moved by its middle, or sized and turned by its corner about its centre. */
type Hold =
  | { mode: 'move'; index: number; pointer: number; x0: number; y0: number; scale: number; start: PaperSticker }
  | { mode: 'turn'; index: number; pointer: number; cx: number; cy: number; d0: number; a0: number; start: PaperSticker };

/**
 * The stickers being placed. Each is a button named for what it shows: dragged to move, or chosen and moved with the
 * arrow keys, + and − to size it, [ and ] to turn it, and Delete to take it off. The chosen one has a corner to size
 * and turn it by and a button to take it off; Escape or a press anywhere else lets it go. Drags and held keys
 * preview and settle as one step, as the rest of the paper's tools do.
 */
export function StickerBoard({
  stickers,
  room,
  chosen,
  onChoose,
  onChange,
  onSettle,
  fresh = null,
  onPopped,
  hintId,
  label,
  onEmptied,
}: {
  stickers: readonly PaperSticker[];
  room: StickerRoom;
  chosen: number | null;
  onChoose: (index: number | null) => void;
  /** the stickers as they now are; `gesture` while a drag or a held key goes on */
  onChange: (next: PaperSticker[], gesture?: boolean) => void;
  onSettle: () => void;
  /** the one just stuck on, which pops into place */
  fresh?: number | null;
  onPopped?: () => void;
  /** the line saying how stickers are moved */
  hintId: string;
  /** what the board is, for whoever cannot see it */
  label: string;
  /** the last sticker was taken off from the board, so the focus goes on elsewhere */
  onEmptied?: () => void;
}): React.JSX.Element {
  const t = useT();
  const board = useRef<HTMLDivElement>(null);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const held = useRef<Hold | null>(null);
  const [focusAt, setFocusAt] = useState<{ index: number } | null>(null);

  useEffect(() => {
    if (focusAt) buttons.current[focusAt.index]?.focus({ preventScroll: true });
  }, [focusAt]);

  // While one is chosen, Escape anywhere or a press off the stickers lets it go, heard before whatever holds the board.
  useEffect(() => {
    if (chosen === null) return;
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onChoose(null);
    };
    const press = (e: PointerEvent): void => {
      if (!(e.target instanceof Node) || !board.current?.contains(e.target)) onChoose(null);
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', press, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', press, true);
    };
  }, [chosen, onChoose]);

  function put(index: number, patch: Partial<PaperSticker>, gesture: boolean): void {
    onChange(
      stickers.map((s, i) => (i === index ? keptSticker({ ...s, ...patch }, room) : s)),
      gesture,
    );
  }

  function remove(index: number): void {
    const next = stickers.filter((_, i) => i !== index);
    onChange(next);
    onChoose(null);
    if (next.length === 0) onEmptied?.();
    else setFocusAt({ index: Math.min(index, next.length - 1) });
  }

  function grab(e: React.PointerEvent<HTMLButtonElement>, index: number): void {
    const s = stickers[index];
    if (!s || held.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = board.current?.getBoundingClientRect();
    onChoose(index);
    captureIfPossible(e.currentTarget, e.pointerId);
    held.current = { mode: 'move', index, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, scale: r && r.width > 0 ? room.w / r.width : 1, start: s };
  }

  function hold(e: React.PointerEvent<HTMLSpanElement>, index: number): void {
    const s = stickers[index];
    const box = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!s || !box || held.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.stopPropagation();
    captureIfPossible(e.currentTarget, e.pointerId);
    // A turned square's bounds share its centre, so the corner turns and sizes it about the middle of what is seen.
    const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
    held.current = { mode: 'turn', index, pointer: e.pointerId, cx, cy, d0: Math.hypot(e.clientX - cx, e.clientY - cy), a0: Math.atan2(e.clientY - cy, e.clientX - cx), start: s };
  }

  function drag(e: React.PointerEvent): void {
    const h = held.current;
    if (!h || e.pointerId !== h.pointer) return;
    if (h.mode === 'move') {
      put(h.index, { x: h.start.x + (e.clientX - h.x0) * h.scale, y: h.start.y + (e.clientY - h.y0) * h.scale }, true);
      return;
    }
    let turned = Math.atan2(e.clientY - h.cy, e.clientX - h.cx) - h.a0;
    if (turned > Math.PI) turned -= 2 * Math.PI;
    if (turned < -Math.PI) turned += 2 * Math.PI;
    const size = h.d0 > 0 ? (h.start.size * Math.hypot(e.clientX - h.cx, e.clientY - h.cy)) / h.d0 : h.start.size;
    put(h.index, { size, turn: h.start.turn + (turned * 180) / Math.PI }, true);
  }

  function drop(e: React.PointerEvent): void {
    if (!held.current || e.pointerId !== held.current.pointer) return;
    held.current = null;
    onSettle();
  }

  function key(e: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    const s = stickers[index];
    if (!s) return;
    const way = NUDGE[e.key];
    const grow = GROW[e.key];
    const turn = TURN[e.key];
    if (way) {
      const step = e.shiftKey ? 40 : 8;
      put(index, { x: s.x + way[0] * step, y: s.y + way[1] * step }, true);
    } else if (grow !== undefined) put(index, { size: s.size + grow }, true);
    else if (turn !== undefined) put(index, { turn: s.turn + turn }, true);
    else if (e.key === 'Delete' || e.key === 'Backspace') remove(index);
    else return;
    e.preventDefault();
    if (e.key !== 'Delete' && e.key !== 'Backspace') onChoose(index);
  }

  function keyUp(e: React.KeyboardEvent): void {
    if (NUDGE[e.key] || GROW[e.key] !== undefined || TURN[e.key] !== undefined) onSettle();
  }

  return (
    <div
      ref={board}
      className="stk-board"
      role="group"
      aria-label={label}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onChoose(null);
      }}
    >
      {stickers.map((s, i) => (
        <div
          key={i}
          className={`stk-placed${i === chosen ? ' is-chosen' : ''}${i === fresh ? ' is-new' : ''}`}
          style={stickerStyle(s)}
          onAnimationEnd={i === fresh ? onPopped : undefined}
        >
          <button
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            className="stk-grab"
            aria-label={t('letters.stickers.placed', { name: stickerName(t, s.kind) })}
            aria-pressed={i === chosen}
            aria-describedby={hintId}
            onPointerDown={(e) => grab(e, i)}
            onPointerMove={drag}
            onPointerUp={drop}
            onPointerCancel={drop}
            onKeyDown={(e) => key(e, i)}
            onKeyUp={keyUp}
            onClick={() => onChoose(i)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <img src={stickerUrl(s.kind)} alt="" draggable={false} />
          </button>
          {i === chosen && (
            <>
              <span className="stk-corner" aria-hidden="true" onPointerDown={(e) => hold(e, i)} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} />
              <button type="button" className="stk-remove" aria-label={t('letters.stickers.remove')} onClick={() => remove(i)}>
                <CloseIcon size={14} />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * The tray: Hevalo's own stickers, Kurdish ones and a few for fun, one set at a time, each a button that sticks it on.
 * Once the sheet holds all it may, the tray says so and sticks on no more.
 */
export function StickerTray({ count, onPick, firstRef }: { count: number; onPick: (kind: StickerKind) => void; firstRef?: React.Ref<HTMLButtonElement> }): React.JSX.Element {
  const t = useT();
  const ids = useId();
  const [set, setSet] = useState<StickerSet>(SETS[0]!);
  const full = count >= STICKERS_MAX;
  return (
    <div className="stk-tray">
      <fieldset className="paper-pens stk-sets">
        <legend className="sr-only">{t('letters.stickers.sets')}</legend>
        {SETS.map((k) => (
          <label key={k} className={`paper-pen${k === set ? ' is-active' : ''}`}>
            <input type="radio" name={`${ids}-set`} checked={k === set} onChange={() => setSet(k)} />
            <span>{t(SET_NAMES[k])}</span>
          </label>
        ))}
      </fieldset>
      <div className="stk-picks" role="group" aria-label={t(SET_NAMES[set])}>
        {STICKER_SETS[set].map((kind, i) => {
          const name = stickerName(t, kind);
          return (
            <button
              key={kind}
              ref={i === 0 ? firstRef : undefined}
              type="button"
              className="stk-pick"
              aria-label={name}
              title={name}
              aria-disabled={full || undefined}
              onClick={() => {
                if (!full) onPick(kind);
              }}
            >
              <img src={stickerUrl(kind)} alt="" draggable={false} />
            </button>
          );
        })}
      </div>
      <p className="paper-notice" role="status">
        {full ? t('letters.stickers.full', { max: STICKERS_MAX }) : ''}
      </p>
    </div>
  );
}
