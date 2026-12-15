import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookCloth, stackFront, stackOrder, stackPlace, stackSettle, stackSize, storyCoverFor, storyTextDirection, type StoryListItem } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { ChevronIcon } from '../components/icons';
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
/** The spring that settles the pile on a book: quick, and damped so it never swings back. */
const SPRING = { stiffness: 170, damping: 26 } as const;
/** How far past either end the pile gives under a finger before it holds. */
const END_GIVE = 0.3;
/** Books further than this from the front are faded out, so they are not drawn at all. */
const DRAWN = 4;

/**
 * The stories the reader has begun, as a pile of hardcovers seen from their spines (shared art/book.ts), as on the
 * phone: the front book lies at eye level showing only its spine and title, and the books above and below it tip back
 * towards it so a strip of each painted cover shows. The latest read lies at the front. A drag or a flick moves the pile
 * and it settles on a book, with a light tick as each reaches the front; pressing another book brings it to the front,
 * and pressing the front one opens it where the reader stopped. Under the pile, what the front story is about, how far
 * into it the reader is, and one button that goes on with it, between the arrows that move the pile.
 *
 * The pile is drawn by writing each book's transforms once a frame, never through React state, so a move costs no
 * renders until another book reaches the front. Every face is laid out on the stage's middle with its own perspective,
 * so all of them are seen from one point. Only the books near the front are drawn, so a long pile costs no more than a
 * short one. For assistive technology it is a carousel showing one story at a time, and under Reduce Motion every move
 * is a jump.
 */
export function ReadingPile({ stories }: { stories: readonly StoryListItem[] }): React.JSX.Element | null {
  const t = useT();
  const [box, room] = useRingRoom();
  const size = stackSize(room);
  const { books, start } = useMemo(() => stackOrder(stories), [stories]);
  const count = books.length;
  const [front, setFront] = useState(start);
  const [announced, setAnnounced] = useState(false);
  const at = Math.max(0, Math.min(front, count - 1));
  const current = books[at] ?? null;
  // The front spine opens into the story, from the book or the button under the pile.
  const grows = useGrowsFrom(current ? `story:${current.slug}` : null, { within: '.story-stack-section' });
  const read = useRef<HTMLAnchorElement>(null);

  const stage = useRef<HTMLDivElement>(null);
  const bookEls = useRef<Array<HTMLDivElement | null>>([]);
  const coverEls = useRef<Array<HTMLDivElement | null>>([]);
  const spineEls = useRef<Array<HTMLDivElement | null>>([]);
  // Where the pile stands, as a fractional index; kept out of state so a move costs no renders.
  const position = useRef(at);
  const shown = useRef(at);
  const frame = useRef(0);
  const heading = useRef<number | null>(null);

  /** Draws the pile at `place`: each spine's place, each cover's tilt, and how strongly each book is drawn. */
  const paint = (place: number): void => {
    bookEls.current.forEach((book, i) => {
      const cover = coverEls.current[i];
      const spine = spineEls.current[i];
      if (!book || !cover || !spine) return;
      const p = stackPlace(i - place, size);
      book.style.zIndex = String(p.layer);
      book.style.opacity = p.opacity.toFixed(3);
      book.style.visibility = p.opacity > 0 ? '' : 'hidden';
      spine.style.transform = `perspective(${size.perspective}px) translateY(${p.spineY.toFixed(2)}px)`;
      cover.style.transform = `perspective(${size.perspective}px) translateY(${p.hingeY.toFixed(2)}px) rotateX(${p.turn.toFixed(2)}deg) translateY(${p.reach.toFixed(2)}px)`;
      cover.style.visibility = p.covered ? '' : 'hidden';
      // The hinge's shadow lies along the cover's edge at the spine: its head for a book above the front, its foot below.
      cover.dataset.hinge = p.reach < 0 ? 'foot' : 'head';
    });
  };

  /** Moves the pile to `place`, telling the page and the hand when another book reaches the front. */
  const moveTo = (place: number): void => {
    position.current = place;
    paint(place);
    const next = stackFront(place, count);
    if (next === shown.current) return;
    shown.current = next;
    setAnnounced(true);
    haptic('tap');
    setFront(next);
  };

  /** Springs the pile to `target`, starting at `velocity` books a second; a jump where motion is off. */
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

  // Laid out again whenever the books or their size change, standing still on the front book.
  const layOut = useEffectEvent((): void => {
    hold();
    position.current = at;
    shown.current = at;
    paint(at);
  });
  useLayoutEffect(() => layOut(), [count, size.long, size.pitch]);
  // A book coming near the front is drawn where the pile stands before it shows.
  const repaint = useEffectEvent((): void => paint(position.current));
  useLayoutEffect(() => repaint(), [at]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Moves the pile by `by` books from where it stands or is heading. */
  const turn = (by: number): void => settle(stackFront((heading.current ?? Math.round(position.current)) + by, count));

  // ---- dragging and flicking ------------------------------------------------------------
  // `caught` says the press stopped a moving pile, which it then only settles, as a scrolling list is caught.
  const drag = useRef<{ id: number; y: number; from: number; moved: boolean; caught: boolean; trail: Array<{ at: number; time: number }> } | null>(null);
  const swallowClick = useRef(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    swallowClick.current = false;
    if (e.button !== 0 || count < 2) return;
    const caught = heading.current !== null;
    hold();
    drag.current = { id: e.pointerId, y: e.clientY, from: position.current, moved: false, caught, trail: [{ at: position.current, time: e.timeStamp }] };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dy) < DRAG_START) return;
      d.moved = true;
      stage.current?.setPointerCapture?.(e.pointerId);
    }
    // Drawn down, the books above come to the front.
    const to = d.from - dy / size.pitch;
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
      // A tap that caught a moving pile only stops it, on the nearest book, and is not also a press on that book.
      if (d.caught || position.current !== Math.round(position.current)) {
        swallowClick.current = d.caught && !cancelled;
        settle(stackSettle(position.current, 0, count));
      }
      return;
    }
    swallowClick.current = !cancelled;
    const first = d.trail[0]!;
    const last = d.trail[d.trail.length - 1]!;
    const span = (last.time - first.time) / 1000;
    const velocity = cancelled || span <= 0 ? 0 : (last.at - first.at) / span;
    settle(stackSettle(position.current, velocity, count), velocity);
  };

  const onClickCapture = (e: React.MouseEvent): void => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  // Another book is brought to the front; the front one opens.
  const onClick = (e: React.MouseEvent): void => {
    const book = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-book]') : null;
    const index = book ? Number(book.dataset.book) : -1;
    if (index < 0) return;
    if (index === at) read.current?.click();
    else settle(index);
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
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
    '--stack-long': `${size.long}px`,
    '--stack-depth': `${size.depth}px`,
    '--stack-spine': `${size.spine}px`,
    height: `${size.height}px`,
  } as React.CSSProperties;
  const { lang, dir } = storyTextDirection(current.dialect);

  return (
    <section ref={box} className="story-stack-section" aria-labelledby="story-stack-label">
      <h2 id="story-stack-label" className="story-stack-label">
        {t('stories.library.continue')}
      </h2>
      <div
        className="story-stack"
        role="group"
        tabIndex={0}
        aria-roledescription={t('games.ring.carousel')}
        aria-label={t('stories.library.continue')}
        onKeyDown={onKeyDown}
      >
        <div
          ref={stage}
          className="story-stack-stage"
          style={stageStyle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => release(e, false)}
          onPointerCancel={(e) => release(e, true)}
          onClickCapture={onClickCapture}
          onClick={onClick}
        >
          {books.map((story, i) => {
            if (Math.abs(i - at) > DRAWN) return null;
            const title = storyTextDirection(story.dialect);
            const isFront = i === at;
            return (
              <div
                key={story.id}
                ref={(el) => {
                  bookEls.current[i] = el;
                }}
                data-book={i}
                className={`story-stack-book${isFront ? ' is-front' : ''}`}
                style={clothOf(story)}
                role="group"
                aria-roledescription={t('stories.stack.slide')}
                aria-label={`${placeOf(i)}: ${story.title}`}
                aria-hidden={isFront ? undefined : true}
              >
                <div
                  className="story-stack-cover"
                  ref={(el) => {
                    coverEls.current[i] = el;
                  }}
                >
                  <StoryCover slug={story.slug} cover={story.cover} className="story-stack-painting" />
                </div>
                <div
                  className="story-stack-spine"
                  ref={(el) => {
                    spineEls.current[i] = el;
                    // The front spine is what opens into the story.
                    const strike = isFront ? grows(el) : undefined;
                    return () => {
                      spineEls.current[i] = null;
                      strike?.();
                    };
                  }}
                >
                  <span className="story-stack-title" lang={title.lang} dir={title.dir}>
                    {story.title}
                  </span>
                  <span className="story-stack-level">{levelName(story.level, t)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* What the front story is about, how far in the reader is, and the one thing to do, between the arrows. */}
      <p className="story-stack-about" lang={lang} dir={dir}>
        {current.summary ?? ''}
      </p>
      <Progress story={current} />
      <div className="story-stack-go">
        {count > 1 && (
          <button type="button" className="story-stack-arrow story-stack-arrow--up" aria-label={t('stories.stack.previous')} disabled={at === 0} onClick={() => turn(-1)}>
            <ChevronIcon size={20} />
          </button>
        )}
        {/* Named with the story, since "Continue" alone names none. */}
        <Link ref={read} to={readerPath(current.slug)} className="btn btn-primary btn-lg story-stack-read" aria-label={`${current.title}, ${t('stories.continue')}`}>
          {t('stories.continue')}
        </Link>
        {count > 1 && (
          <button type="button" className="story-stack-arrow story-stack-arrow--down" aria-label={t('stories.stack.next')} disabled={at === count - 1} onClick={() => turn(1)}>
            <ChevronIcon size={20} />
          </button>
        )}
      </div>

      {/* Said when another book reaches the front, not when the page opens. */}
      <p className="sr-only" aria-live="polite">
        {announced ? `${placeOf(at)}: ${current.title}` : ''}
      </p>
    </section>
  );
}

/** The cloth and its ink for the stylesheet, from the hue of the story's painting. */
function clothOf(story: StoryListItem): React.CSSProperties {
  const { cloth, ink } = bookCloth(storyCoverFor(story).cover.hue);
  return { '--book-cloth': cloth, '--book-ink': ink } as React.CSSProperties;
}

/** How far into the front story the reader is, as a line that fills and in words. */
function Progress({ story }: { story: StoryListItem }): React.JSX.Element {
  const t = useT();
  const share = Math.max(0, Math.min(1, story.me?.share ?? 0));
  const left = minutesLeft(story);
  const percent = Math.round(share * 100);
  return (
    <div className="story-stack-progress">
      <span className="story-stack-progress-bar" aria-hidden="true">
        <span style={{ '--p': share } as React.CSSProperties} />
      </span>
      <span className="story-stack-progress-text">
        {t('stories.library.progress', { percent })}
        {left !== null && ` · ${t('stories.library.minutesLeft', { count: left })}`}
      </span>
    </div>
  );
}
