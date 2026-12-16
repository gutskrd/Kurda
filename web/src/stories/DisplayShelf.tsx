import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  bookCloth,
  displayAt,
  displayFront,
  displayPlace,
  displaySettle,
  displaySize,
  isFinished,
  localeDir,
  storyCoverFor,
  storyTextDirection,
  type StoryListItem,
} from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { CheckIcon, ChevronIcon } from '../components/icons';
import { useRingRoom } from '../games/ringRoom';
import { haptic } from '../lib/haptics';
import { playsMotion } from '../lib/motion';
import { useGrowsFrom } from '../lib/viewTransition';
import { readerPath } from './api';
import { StoryCover } from './Cover';
import { levelName, minutesLeft } from './labels';
import '../styles/stories.css';

/** A press that moves less than this is a tap, not a drag. */
const DRAG_START = 6;
/** The spring that settles the shelf on a book: quick, and damped so it never swings back. */
const SPRING = { stiffness: 170, damping: 26 } as const;
/** How far past either end the shelf gives under a finger before it holds. */
const END_GIVE = 0.3;
/** Books further than this from the plinth are faded out, so they are not drawn at all. */
const DRAWN = 3;

export interface DisplayShelfProps {
  /** The shelf's key in the library's layout (shared story-shelves.ts), or `reading` for the stories begun. */
  shelf: string;
  /** In the reader's language. */
  title: string;
  stories: readonly StoryListItem[];
  /** Opens the whole list this shelf is drawn from, when there is one. */
  seeAll?: () => void;
}

/**
 * One shelf of the library: its stories standing with their covers out (shared art/book.ts), as on the phone. The
 * first stands on a plinth in the middle and the next ones beside it, cut off by the column's edges in reading order. A
 * swipe or a flick moves the row and it settles with a book on the plinth, with a light tick as each arrives; pressing a
 * book beside the plinth brings it there, and pressing the one on it opens it. Under the shelf, what that story is
 * about, then how far in the reader is for a story begun, a mark for one finished, or its level and length for a new
 * one, and one button that goes on with it, reads it again or starts it, between the arrows that move the row.
 *
 * The row is drawn by writing each book's transform once a frame, never through React state, so a move costs no renders
 * until another book reaches the plinth. The stage holds the one perspective all books are seen from. Only the books
 * near the plinth are drawn, so a long row costs no more than a short one. For assistive technology it is a carousel
 * showing one story at a time, and under Reduce Motion every move is a jump.
 */
export function DisplayShelf({ shelf, title, stories, seeAll }: DisplayShelfProps): React.JSX.Element | null {
  const t = useT();
  const way = localeDir(useLocale()) === 'rtl' ? -1 : 1;
  const [box, room] = useRingRoom();
  const size = displaySize(room);
  const count = stories.length;
  const [front, setFront] = useState(0);
  const [announced, setAnnounced] = useState(false);
  const at = Math.max(0, Math.min(front, count - 1));
  const current = stories[at] ?? null;
  // The book on the plinth opens into the story, from the book or the button under the shelf.
  const grows = useGrowsFrom(current ? `story:${current.slug}` : null, { within: '.story-display-section' });
  const read = useRef<HTMLAnchorElement>(null);

  const stage = useRef<HTMLDivElement>(null);
  const bookEls = useRef<Array<HTMLDivElement | null>>([]);
  // Where the row stands, as a fractional index; kept out of state so a move costs no renders.
  const position = useRef(at);
  const shown = useRef(at);
  const frame = useRef(0);
  const heading = useRef<number | null>(null);

  /** Draws the row at `place`: each book's place, size and turn, and how strongly it is drawn. */
  const paint = (place: number): void => {
    bookEls.current.forEach((book, i) => {
      if (!book) return;
      const p = displayPlace(i - place, size);
      book.style.zIndex = String(p.layer);
      book.style.opacity = p.opacity.toFixed(3);
      book.style.visibility = p.opacity > 0 ? '' : 'hidden';
      book.style.transform = `translateX(${(p.x * way).toFixed(2)}px) rotateY(${(p.turn * way).toFixed(2)}deg) scale(${p.scale.toFixed(4)})`;
    });
  };

  /** Moves the row to `place`, telling the page and the hand when another book reaches the plinth. */
  const moveTo = (place: number): void => {
    position.current = place;
    paint(place);
    const next = displayFront(place, count);
    if (next === shown.current) return;
    shown.current = next;
    setAnnounced(true);
    haptic('tap');
    setFront(next);
  };

  /** Springs the row to `target`, starting at `velocity` books a second; a jump where motion is off. */
  const settle = (target: number, velocity = 0): void => {
    cancelAnimationFrame(frame.current);
    heading.current = target;
    if (!playsMotion()) {
      heading.current = null;
      moveTo(target);
      return;
    }
    let now0 = performance.now();
    let place = position.current;
    let speed = velocity;
    const tick = (now: number): void => {
      const dt = Math.min(0.032, Math.max(0, (now - now0) / 1000));
      now0 = now;
      speed += (-SPRING.stiffness * (place - target) - SPRING.damping * speed) * dt;
      place += speed * dt;
      if (Math.abs(place - target) < 0.0005 && Math.abs(speed) < 0.005) {
        heading.current = null;
        moveTo(target);
        return;
      }
      moveTo(place);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const hold = (): void => {
    cancelAnimationFrame(frame.current);
    heading.current = null;
  };

  // Laid out again whenever the books, their size or the reading direction change, standing still on the plinth's book.
  const layOut = useEffectEvent((): void => {
    hold();
    position.current = at;
    shown.current = at;
    paint(at);
  });
  useLayoutEffect(() => layOut(), [count, size.width, size.pitch, way]);
  // A book coming near the plinth is drawn where the row stands before it shows.
  const repaint = useEffectEvent((): void => paint(position.current));
  useLayoutEffect(() => repaint(), [at]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Moves the row by `by` books from where it stands or is heading. */
  const turn = (by: number): void => settle(displayFront((heading.current ?? Math.round(position.current)) + by, count));

  // ---- swiping and flicking --------------------------------------------------------------
  // `caught` says the press stopped a moving row, which it then only settles, as a scrolling list is caught.
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    from: number;
    moved: boolean;
    caught: boolean;
    trail: Array<{ at: number; time: number }>;
  } | null>(null);
  const swallowClick = useRef(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    swallowClick.current = false;
    if (e.button !== 0 || count < 2) return;
    const caught = heading.current !== null;
    hold();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: position.current, moved: false, caught, trail: [{ at: position.current, time: e.timeStamp }] };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < DRAG_START) return;
      d.moved = true;
      stage.current?.setPointerCapture?.(e.pointerId);
    }
    // Drawn towards the start of the line, the books after the plinth come onto it.
    const to = d.from - (dx * way) / size.pitch;
    const held = Math.max(0, Math.min(count - 1, to));
    const place = held + (to - held) * END_GIVE;
    moveTo(place);
    d.trail.push({ at: place, time: e.timeStamp });
    while (d.trail.length > 2 && e.timeStamp - d.trail[0]!.time > 100) d.trail.shift();
  };
  const release = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) {
      // A tap that caught a moving row only stops it, on the nearest book, and is not also a press on that book.
      if (d.caught || position.current !== Math.round(position.current)) {
        swallowClick.current = d.caught && !cancelled;
        settle(displaySettle(position.current, 0, count));
      }
      return;
    }
    swallowClick.current = !cancelled;
    const first = d.trail[0]!;
    const last = d.trail[d.trail.length - 1]!;
    const span = (last.time - first.time) / 1000;
    const velocity = cancelled || span <= 0 ? 0 : (last.at - first.at) / span;
    settle(displaySettle(position.current, velocity, count), velocity);
  };

  const onClickCapture = (e: React.MouseEvent): void => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  // A book beside the plinth is brought onto it; the one on it opens. A press in the air between books finds the nearest.
  const onClick = (e: React.MouseEvent<HTMLDivElement>): void => {
    const book = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-book]') : null;
    let index = book ? Number(book.dataset.book) : -1;
    if (index < 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width === 0) return;
      index = displayAt((e.clientX - rect.left - rect.width / 2) * way, position.current, count, size);
    }
    if (index === at) read.current?.click();
    else settle(index);
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // The arrow keys follow the page: in a right-to-left language the next book stands to the left.
    const by = e.key === 'ArrowRight' ? way : e.key === 'ArrowLeft' ? -way : 0;
    if (by !== 0) {
      e.preventDefault();
      turn(by);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      settle(e.key === 'Home' ? 0 : count - 1);
    }
  };

  if (!current) return null;
  const placeOf = (i: number): string => t('pictures.position', { n: i + 1, total: count });
  const stageStyle = {
    '--display-width': `${size.width}px`,
    '--display-height': `${size.height}px`,
    '--display-pages': `${size.pages}px`,
    '--plinth-width': `${size.plinth.width}px`,
    '--plinth-top': `${size.plinth.top}px`,
    '--plinth-front': `${size.plinth.front}px`,
    height: `${size.stage}px`,
    perspective: `${size.perspective}px`,
  } as React.CSSProperties;
  const { lang, dir } = storyTextDirection(current.dialect);
  const headingId = `story-display-${shelf}`;
  // A story begun goes on where the reader stopped; one finished is read again; any other starts at its beginning.
  const done = isFinished(current);
  const goesOn = !done && (shelf === 'reading' || isBegun(current));
  const action = t(done ? 'stories.overview.readAgain' : goesOn ? 'stories.continue' : 'stories.overview.read');

  return (
    <section ref={box} className="story-display-section" aria-labelledby={headingId}>
      <div className="story-display-head">
        <h2 id={headingId} className="story-display-label">
          {title}
        </h2>
        {seeAll && (
          <button type="button" className="story-display-all" onClick={seeAll}>
            {t('feed.seeAllSaved')}
            <ChevronIcon size={14} className="story-chevron" />
          </button>
        )}
      </div>
      <div
        className="story-display"
        role="group"
        tabIndex={0}
        aria-roledescription={t('games.ring.carousel')}
        aria-label={title}
        onKeyDown={onKeyDown}
      >
        <div
          ref={stage}
          className="story-display-stage"
          style={stageStyle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => release(e, false)}
          onPointerCancel={(e) => release(e, true)}
          onClickCapture={onClickCapture}
          onClick={onClick}
        >
          {/* The plinth stays put while the books move over it. */}
          <span className="story-display-plinth" aria-hidden="true" />
          {stories.map((story, i) => {
            if (Math.abs(i - at) > DRAWN) return null;
            const title = storyTextDirection(story.dialect);
            const onPlinth = i === at;
            return (
              <div
                key={story.id}
                ref={(el) => {
                  bookEls.current[i] = el;
                  // The book on the plinth is what opens into the story.
                  const strike = onPlinth ? grows(el) : undefined;
                  return () => {
                    bookEls.current[i] = null;
                    strike?.();
                  };
                }}
                data-book={i}
                className={`story-display-book${onPlinth ? ' is-front' : ''}`}
                style={clothOf(story)}
                role="group"
                aria-roledescription={t('stories.stack.slide')}
                aria-label={`${placeOf(i)}: ${story.title}`}
                aria-hidden={onPlinth ? undefined : true}
              >
                <span className="story-display-back" aria-hidden="true" />
                <span className="story-display-pages" aria-hidden="true" />
                <span className="story-display-cover">
                  <StoryCover slug={story.slug} cover={story.cover} className="story-display-painting" />
                  <span className="story-display-title" lang={title.lang} dir={title.dir}>
                    {story.title}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* What the plinth's story is about, how far in the reader is or how long it is, and the one thing to do, between the arrows. */}
      <p className="story-display-about" lang={lang} dir={dir}>
        {current.summary ?? ''}
      </p>
      {goesOn ? (
        <Progress story={current} />
      ) : (
        <p className={done ? 'story-display-facts is-done' : 'story-display-facts'}>
          {done && (
            <span className="story-display-done">
              <CheckIcon size={15} />
              {t('stories.library.finished')}
            </span>
          )}
          {done && ' · '}
          {levelName(current.level, t)} · {t('stories.minutes', { count: current.readingMinutes })}
        </p>
      )}
      <div className="story-display-go">
        {count > 1 && (
          <button
            type="button"
            className="story-display-arrow story-display-arrow--back"
            aria-label={t('stories.stack.previous')}
            disabled={at === 0}
            onClick={() => turn(-1)}
          >
            <ChevronIcon size={20} />
          </button>
        )}
        {/* Named with the story, since "Continue" or "Read" alone names none. */}
        <Link ref={read} to={readerPath(current.slug)} className="btn btn-primary btn-lg story-display-read" aria-label={`${current.title}, ${action}`}>
          {action}
        </Link>
        {count > 1 && (
          <button
            type="button"
            className="story-display-arrow story-display-arrow--on"
            aria-label={t('stories.stack.next')}
            disabled={at === count - 1}
            onClick={() => turn(1)}
          >
            <ChevronIcon size={20} />
          </button>
        )}
      </div>

      {/* Said when another book reaches the plinth, not when the page opens. */}
      <p className="sr-only" aria-live="polite">
        {announced ? `${placeOf(at)}: ${current.title}` : ''}
      </p>
    </section>
  );
}

/** Whether the reader has begun a story and not finished it, as the bookmarks' shelf may hold. */
function isBegun(story: StoryListItem): boolean {
  return (story.me?.share ?? 0) > 0 && !story.me?.finishedAt;
}

/** The cloth, its ink and the back board for the stylesheet, from the hue of the story's painting. */
function clothOf(story: StoryListItem): React.CSSProperties {
  const { cloth, ink, board } = bookCloth(storyCoverFor(story).cover.hue);
  return { '--book-cloth': cloth, '--book-ink': ink, '--book-board': board } as React.CSSProperties;
}

/** How far into the plinth's story the reader is, as a line that fills and in words. */
function Progress({ story }: { story: StoryListItem }): React.JSX.Element {
  const t = useT();
  const share = Math.max(0, Math.min(1, story.me?.share ?? 0));
  const left = minutesLeft(story);
  const percent = Math.round(share * 100);
  return (
    <div className="story-display-progress">
      <span className="story-display-progress-bar" aria-hidden="true">
        <span style={{ '--p': share } as React.CSSProperties} />
      </span>
      <span className="story-display-progress-text">
        {t('stories.library.progress', { percent })}
        {left !== null && ` · ${t('stories.library.minutesLeft', { count: left })}`}
      </span>
    </div>
  );
}
