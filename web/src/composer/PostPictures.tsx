import { useCallback, useEffect, useRef, useState } from 'react';
import { localeDir, slideDots, type FeedImage, type PaperSticker, type PostPictureState } from '@kurda/shared';
import { BlockIcon, ChevronIcon, CloseIcon } from '../components/icons';
import { HeldChip } from '../pictures/PictureCheck';
import { useDigits, useI18n, useT } from '../i18n/I18nProvider';
import { prefersReducedMotion } from '../lib/motion';
import { lockPageScroll } from '../lib/scrollLock';
import { PictureStickers, usePictureRatio } from '../letters/Stickers';
import './pictures.css';

/** How long one click on a picture waits for a second before it opens the picture. */
const DOUBLE_MS = 260;

/** How far either side of the shown picture is loaded; the rest wait until they come near. */
const LOAD_AROUND = 2;

/** How far a finger must travel in the viewer to move to the next picture. */
const SWIPE_PX = 48;

/**
 * A picture as a slideshow shows it. The author's own copy says where each stands: one waiting for a person is marked,
 * one moderation took down has no address and is shown as a gap only they see.
 */
export interface SlideImage extends Omit<FeedImage, 'url'> {
  url: string | null;
  state?: PostPictureState;
}

/** The stickers on each picture, by its place among the pictures shown (feed/PostPaper.tsx `pictureStickers`). */
export type StickersOn = ReadonlyMap<number, readonly PaperSticker[]>;
const NONE_ON: StickersOn = new Map();
const NONE: readonly PaperSticker[] = [];

/**
 * A post's pictures: one at its own shape (within limits), several as a slideshow. The slideshow keeps one frame,
 * sized from the first picture, and fits the others inside it, so a post never changes height as it is swiped. Each
 * picture opens full screen, and its stickers stay on it wherever it is shown. Alt text is the author's description,
 * never the post's text; an undescribed picture is "Picture 2 of 3".
 */
export function PostPictures({
  images,
  stickers = NONE_ON,
  className,
  onDoubleActivate,
}: {
  images: SlideImage[];
  stickers?: StickersOn;
  className?: string;
  /**
   * A double click or tap on a picture, which likes the post on the wall. When given, a single click waits briefly
   * before opening the picture; Enter or Space opens it at once.
   */
  onDoubleActivate?: () => void;
}): React.JSX.Element | null {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  // where the slideshow should be after the viewer closes on another picture
  const [land, setLand] = useState<{ at: number } | null>(null);
  const pending = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (pending.current !== null) window.clearTimeout(pending.current);
    },
    [],
  );
  if (images.length === 0) return null;
  const total = images.length;

  /** A picture as a button that opens it, waiting a moment for a second click when a double click likes the post. */
  const activate = (i: number) => (e: React.MouseEvent) => {
    if (pending.current !== null) window.clearTimeout(pending.current);
    pending.current = null;
    // `detail` counts clicks in a row; a key press is 0.
    if (!onDoubleActivate || e.detail === 0) setOpen(i);
    else if (e.detail === 2) onDoubleActivate();
    else if (e.detail === 1) {
      pending.current = window.setTimeout(() => {
        pending.current = null;
        setOpen(i);
      }, DOUBLE_MS);
    }
  };

  const label = (img: SlideImage, i: number): string =>
    img.alt ? t('pictures.openDescribed', { n: i + 1, total, alt: img.alt }) : t('pictures.open', { n: i + 1, total });

  return (
    <div className={className}>
      {total === 1 ? (
        <div className="pp-single" style={{ aspectRatio: String(frameRatio(images[0]!)) }} role="group" aria-label={t('pictures.group', { count: 1 })}>
          <Slide img={images[0]!} stickers={stickers.get(0) ?? NONE} fit="cover" label={label(images[0]!, 0)} load onActivate={activate(0)} />
        </div>
      ) : (
        <Slideshow images={images} stickers={stickers} label={label} onActivate={activate} land={land} />
      )}
      {open !== null && (
        <Lightbox
          images={images}
          stickers={stickers}
          start={open}
          onClose={(at) => {
            setOpen(null);
            if (at !== open) setLand({ at });
          }}
        />
      )}
    </div>
  );
}

/** The frame a post's pictures share: the first one's shape, kept between a tall phone photo and a wide screenshot. */
export function frameRatio(img: Pick<FeedImage, 'width' | 'height'>): number {
  return img.width && img.height ? Math.min(Math.max(img.width / img.height, 0.8), 1.91) : 16 / 10;
}

/**
 * One picture in its frame, filling it (`cover`) or fitted inside it (`contain`), with its stickers fitted the same way;
 * a picture not near enough to be seen yet is an empty frame until it is.
 */
function Slide({
  img,
  stickers,
  fit,
  label,
  load,
  eager = false,
  onActivate,
  className = '',
}: {
  img: SlideImage;
  stickers: readonly PaperSticker[];
  fit: 'cover' | 'contain';
  label: string;
  load: boolean;
  eager?: boolean;
  onActivate: (e: React.MouseEvent) => void;
  className?: string;
}): React.JSX.Element {
  const t = useT();
  const [ratio, onLoad] = usePictureRatio(img.width, img.height);
  if (img.state === 'removed' || !img.url) {
    // only the author is ever sent a picture moderation took down, and never its address
    return (
      <div className={`pp-cell pp-gone${className}`} role="img" aria-label={t('pictureCheck.removed.slide')}>
        <BlockIcon size={28} />
        <span>{t('pictureCheck.removed.slide')}</span>
      </div>
    );
  }
  return (
    <button type="button" className={`pp-cell${className}`} onClick={onActivate} aria-label={label} aria-haspopup="dialog">
      {load ? <img src={img.url} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} onLoad={onLoad} /> : <span className="pp-wait" />}
      {load && <PictureStickers stickers={stickers} ratio={ratio} fit={fit} />}
      {img.alt && (
        <span className="pp-alt" aria-hidden="true">
          {t('composer.alt')}
        </span>
      )}
      {img.state === 'held' && <HeldChip className="pp-held" />}
    </button>
  );
}

/**
 * Several pictures one at a time, full width, in a row that snaps as it is swiped. A "3/12" counter and slim dots show
 * the position, hidden from screen readers since each picture names itself and a move by key or button is announced.
 * With a mouse, side buttons step through (on hover or focus, not at the ends), and the arrow keys move while the
 * slideshow has focus. Only the pictures near the one shown are loaded, the next among them. In a right-to-left language
 * the row runs from the right.
 */
function Slideshow({
  images,
  stickers,
  label,
  onActivate,
  land,
}: {
  images: SlideImage[];
  stickers: StickersOn;
  label: (img: SlideImage, i: number) => string;
  onActivate: (i: number) => (e: React.MouseEvent) => void;
  /** a picture to show, from the viewer closing on it */
  land: { at: number } | null;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const [said, setSaid] = useState('');
  const track = useRef<HTMLDivElement>(null);
  const last = images.length - 1;

  // A right-to-left row scrolls into negative numbers, so the position uses the absolute value.
  // While a button's smooth scroll is on its way, the pictures it passes are not where the reader is.
  const heading = useRef<{ to: number; until: number } | null>(null);

  const onScroll = (): void => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const at = Math.min(last, Math.max(0, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
    const aim = heading.current;
    if (aim && aim.to !== at && Date.now() < aim.until) return;
    heading.current = null;
    setIndex(at);
    setReached((r) => Math.max(r, at));
  };

  const go = useCallback(
    (to: number, announce: boolean, smooth = true): void => {
      const el = track.current;
      const next = Math.min(last, Math.max(0, to));
      if (el) {
        const rtl = getComputedStyle(el).direction === 'rtl';
        const glide = smooth && !prefersReducedMotion();
        heading.current = glide ? { to: next, until: Date.now() + 800 } : null;
        el.scrollTo?.({ left: (rtl ? -1 : 1) * next * el.clientWidth, behavior: glide ? 'smooth' : 'auto' });
      }
      setIndex(next);
      setReached((r) => Math.max(r, next));
      if (announce) setSaid(t('pictures.viewerN', { n: next + 1, total: images.length }));
    },
    [last, images.length, t],
  );

  useEffect(() => {
    if (land) go(land.at, false, false);
  }, [land, go]);

  /** A side button's step; at either end that button goes, so focus moves to the picture now shown. */
  const step = (to: number): void => {
    go(to, true);
    if (to === 0 || to === last) track.current?.querySelectorAll<HTMLElement>('.pp-slide')[to]?.focus({ preventScroll: true });
  };

  function onKeyDown(e: React.KeyboardEvent): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const rtl = track.current ? getComputedStyle(track.current).direction === 'rtl' : false;
    const forward = e.key === 'ArrowRight' ? !rtl : rtl;
    const to = index + (forward ? 1 : -1);
    if (to < 0 || to > last) return;
    e.preventDefault();
    go(to, true);
    // focus follows, so Enter opens the picture now shown
    track.current?.querySelectorAll<HTMLElement>('.pp-slide')[to]?.focus({ preventScroll: true });
  }

  return (
    <div
      className="pp-strip"
      style={{ aspectRatio: String(frameRatio(images[0]!)) }}
      role="group"
      aria-roledescription={t('pictures.slideshow')}
      aria-label={t('pictures.group', { count: images.length })}
      onKeyDown={onKeyDown}
    >
      <div
        className="pp-track"
        ref={track}
        onScroll={onScroll}
        onPointerDown={() => {
          // a finger takes over from a button's scroll
          heading.current = null;
        }}
      >
        {images.map((img, i) => (
          <Slide
            key={`${img.url ?? 'gone'}-${i}`}
            img={img}
            stickers={stickers.get(i) ?? NONE}
            fit="contain"
            label={label(img, i)}
            // the ones up to a little past the furthest seen are loaded; the next is asked for at once
            load={i <= Math.max(reached, index) + LOAD_AROUND}
            eager={i === index || i === index + 1}
            onActivate={onActivate(i)}
            className=" pp-slide"
          />
        ))}
      </div>
      <span className="pp-counter" aria-hidden="true">
        {digits(index + 1)}/{digits(images.length)}
      </span>
      <Dots total={images.length} index={index} />
      {index > 0 && (
        <button type="button" className="pp-step pp-step-prev" aria-label={t('pictures.previous')} onClick={() => step(index - 1)}>
          <ChevronIcon size={16} weight="bold" />
        </button>
      )}
      {index < last && (
        <button type="button" className="pp-step pp-step-next" aria-label={t('pictures.next')} onClick={() => step(index + 1)}>
          <ChevronIcon size={16} weight="bold" />
        </button>
      )}
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}

/** Where you are, as slim dots: one each up to seven, then a sliding window of seven (`@kurda/shared` slideDots). */
export function Dots({ total, index }: { total: number; index: number }): React.JSX.Element {
  return (
    <span className="pp-dots" aria-hidden="true">
      {slideDots(total, index).map((d) => (
        <span key={d.index} data-i={d.index} className={`pp-dot${d.on ? ' is-on' : ''}${d.size === 'full' ? '' : ` is-${d.size}`}`} />
      ))}
    </span>
  );
}

/**
 * One picture at a time, as large as the screen allows, with its description below. A swipe, the arrow keys and the
 * side buttons move between pictures (mirrored right to left), stopping at either end; the pictures either side are
 * loaded ahead. Escape, × or a click outside closes it, on the picture last shown, and focus returns to the picture
 * opened.
 */
function Lightbox({ images, stickers, start, onClose }: { images: SlideImage[]; stickers: StickersOn; start: number; onClose: (at: number) => void }): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const rtl = localeDir(locale) === 'rtl';
  const [index, setIndex] = useState(start);
  const [drag, setDrag] = useState(0);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const many = images.length > 1;
  const img = images[index]!;
  const close = (): void => onClose(index);

  useEffect(() => {
    const restore = document.activeElement as HTMLElement | null;
    const unlock = lockPageScroll();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      unlock();
      restore?.focus?.({ preventScroll: true });
    };
  }, []);

  // the pictures either side are fetched ahead, so a swipe never waits on the network
  useEffect(() => {
    for (const near of [images[index - 1], images[index + 1]]) {
      if (near?.url && near.state !== 'removed') new Image().src = near.url;
    }
  }, [images, index]);

  const go = (step: number): void => setIndex((i) => Math.min(images.length - 1, Math.max(0, i + step)));

  function onKeyDown(e: React.KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (many && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const forward = e.key === 'ArrowRight' ? !rtl : rtl;
      go(forward ? 1 : -1);
    } else if (e.key === 'Tab') {
      // Keep focus among the viewer's buttons.
      const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  }

  // A finger drags the picture along with it; let go past SWIPE_PX and the next one (in reading order) comes in.
  const onPointerDown = (e: React.PointerEvent): void => {
    if (!many || e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent): void => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > Math.abs(e.clientY - s.y)) setDrag(dx);
  };
  const onPointerEnd = (e: React.PointerEvent): void => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    setDrag(0);
    if (Math.abs(dx) < SWIPE_PX) return;
    // dragged toward the start of the reading direction brings the next picture
    const forward = rtl ? dx > 0 : dx < 0;
    go(forward ? 1 : -1);
  };

  const atStart = index === 0;
  const atEnd = index === images.length - 1;

  return (
    <div
      className="pp-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={many ? t('pictures.viewerN', { n: index + 1, total: images.length }) : t('pictures.viewer')}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <button ref={closeRef} type="button" className="pp-close" aria-label={t('common.close')} onClick={close}>
        <CloseIcon size={22} />
      </button>

      <figure
        className="pp-figure"
        onMouseDown={(e) => e.target === e.currentTarget && close()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {img.url && img.state !== 'removed' ? (
          <Shot key={index} img={img} url={img.url} alt={img.alt ?? t('pictures.undescribed', { n: index + 1 })} stickers={stickers.get(index) ?? NONE} drag={drag} />
        ) : (
          <div className="pp-gone pp-gone-large" role="img" aria-label={t('pictureCheck.removed.slide')}>
            <BlockIcon size={36} />
            <span>{t('pictureCheck.removed.slide')}</span>
          </div>
        )}
        {(img.alt || many) && (
          <figcaption className="pp-caption">
            {many && <span className="pp-count">{t('pictures.position', { n: index + 1, total: images.length })}</span>}
            {img.alt && (
              <span className="pp-caption-text" dir="auto">
                {img.alt}
              </span>
            )}
          </figcaption>
        )}
      </figure>

      {many && (
        <>
          {/* Said to be unavailable at an end rather than disabled, so focus stays on the button just pressed. */}
          <button type="button" className="pp-nav pp-prev" aria-label={t('pictures.previous')} onClick={() => go(-1)} aria-disabled={atStart}>
            <ChevronIcon size={26} />
          </button>
          <button type="button" className="pp-nav pp-next" aria-label={t('pictures.next')} onClick={() => go(1)} aria-disabled={atEnd}>
            <ChevronIcon size={26} />
          </button>
        </>
      )}
    </div>
  );
}

/** The picture in the viewer at its own shape, its stickers on it, following a finger that drags it aside. */
function Shot({ img, url, alt, stickers, drag }: { img: SlideImage; url: string; alt: string; stickers: readonly PaperSticker[]; drag: number }): React.JSX.Element {
  const [ratio, onLoad] = usePictureRatio(img.width, img.height);
  return (
    <span className={`pp-shot${drag ? ' is-dragged' : ''}`} style={drag ? { transform: `translateX(${drag}px)` } : undefined}>
      <img src={url} alt={alt} draggable={false} onLoad={onLoad} />
      <PictureStickers stickers={stickers} ratio={ratio} fit="contain" />
    </span>
  );
}
