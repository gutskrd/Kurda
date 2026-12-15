import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { STORY_LEVELS, bookCloth, shelfSize, storyCoverFor, storyTextDirection, type ShelfSize, type StoryListItem } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { ChevronIcon } from '../components/icons';
import { useRingRoom } from '../games/ringRoom';
import { useEdgeFade } from '../lib/edgeFade';
import { haptic } from '../lib/haptics';
import { playsMotion } from '../lib/motion';
import { readerPath } from './api';
import { StoryCover } from './Cover';
import { levelName } from './labels';
import '../styles/stories.css';

/** The row's padding at either end, as the stylesheet sets it (`.story-shelf-books`). */
const ROW_PAD = 20;

export interface BookcaseShelf {
  key: string;
  /** In the reader's language. */
  title: string;
  stories: StoryListItem[];
  /** Opens the whole list this shelf is drawn from, when there is one. */
  seeAll?: () => void;
}

/**
 * The stories not read yet, on shelves as on the front page (landing/Legends.tsx): spines out, with one book on each
 * shelf turned to show its cover. Pressing a spine turns that book out and the open one back in; pressing the cover, or
 * Read under the shelf, opens the story. A shelf longer than the page scrolls sideways and brings the open book into
 * view. The shelves stand in one dark case in both themes, as on the front page. Each shelf is one stop for the Tab key,
 * and the arrow keys move along it.
 */
export function Bookcase({ shelves }: { shelves: BookcaseShelf[] }): React.JSX.Element | null {
  const [box, room] = useRingRoom();
  const size = shelfSize(room);
  if (shelves.length === 0) return null;
  return (
    <div ref={box} className="story-bookcase scheme-night">
      {shelves.map((shelf) => (
        <Shelf key={`${shelf.key}:${shelf.stories.map((s) => s.id).join()}`} shelf={shelf} size={size} />
      ))}
    </div>
  );
}

function Shelf({ shelf, size }: { shelf: BookcaseShelf; size: ShelfSize }): React.JSX.Element {
  const t = useT();
  const { stories } = shelf;
  const [open, setOpen] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const row = useRef<HTMLUListElement>(null);
  const fade = useEdgeFade(row);
  const boxes = useRef<Array<HTMLButtonElement | null>>([]);
  const read = useRef<HTMLAnchorElement>(null);
  const at = Math.min(open, stories.length - 1);
  const story = stories[at]!;

  /** Scrolls the row so book `i`, once turned out, stands whole inside it. */
  const reveal = (i: number): void => {
    const el = row.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const start = ROW_PAD + i * (size.spine + size.gap);
    const end = start + size.cover;
    const seen = Math.abs(el.scrollLeft);
    let to = seen;
    if (end + ROW_PAD > seen + el.clientWidth) to = end + ROW_PAD - el.clientWidth;
    if (start - ROW_PAD < to) to = start - ROW_PAD;
    to = Math.max(0, to);
    if (Math.abs(to - seen) < 1) return;
    // Right-to-left rows count scrollLeft from zero downwards.
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.scrollTo({ left: rtl ? -to : to, behavior: playsMotion() ? 'smooth' : 'auto' });
  };

  const choose = (i: number, focus = false): void => {
    if (i < 0 || i >= stories.length) return;
    if (focus) boxes.current[i]?.focus({ preventScroll: true });
    if (i === at) return;
    haptic('tap');
    setLast(at);
    setOpen(i);
    reveal(i);
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const rtl = row.current ? getComputedStyle(row.current).direction === 'rtl' : false;
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const to = e.key === forward ? at + 1 : e.key === back ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? stories.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    choose(Math.max(0, Math.min(stories.length - 1, to)), true);
  };

  const id = `story-shelf-${shelf.key}`;
  const sizes = {
    '--book-w': `${size.cover}px`,
    '--book-h': `${size.height}px`,
    '--book-d': `${size.spine}px`,
    '--book-gap': `${size.gap}px`,
    // A page title fits a cover 240px wide; a narrower one takes its title smaller in step.
    '--book-title-fit': Math.min(1, size.cover / 240).toFixed(3),
  } as React.CSSProperties;
  const words = storyTextDirection(story.dialect);
  const readLabel = t('stories.overview.read');

  return (
    <section className="story-shelf-unit" aria-labelledby={id}>
      <div className="story-shelf-head">
        <h2 id={id} className="story-shelf-name">
          {shelf.title}
        </h2>
        {shelf.seeAll && (
          <button type="button" className="story-shelf-all" onClick={shelf.seeAll}>
            {t('feed.seeAllSaved')}
            <ChevronIcon size={14} className="story-chevron" />
          </button>
        )}
      </div>
      <div className="story-shelf-stand" style={sizes}>
        {/* One stop for the Tab key: the open book; the arrows move along the shelf. */}
        <ul ref={fade} className="story-shelf-books" onKeyDown={onKeyDown}>
          {stories.map((s, i) => {
            const isOpen = i === at;
            const title = storyTextDirection(s.dialect);
            return (
              <li key={s.id} className={`story-book${isOpen ? ' is-open' : i === last ? ' is-closing' : ''}`} style={clothOf(s)}>
                <button
                  ref={(el) => {
                    boxes.current[i] = el;
                  }}
                  type="button"
                  className="story-book-box"
                  tabIndex={isOpen ? 0 : -1}
                  aria-label={isOpen ? `${s.title}, ${readLabel}` : `${s.title}, ${levelName(s.level, t)}`}
                  onClick={() => (isOpen ? read.current?.click() : choose(i))}
                >
                  <span className="story-book-spine" aria-hidden="true">
                    <span className="story-book-spine-title" lang={title.lang} dir={title.dir}>
                      {s.title}
                    </span>
                    {/* Its level as five dots, filled to it: readers are never shown the CEFR letters. */}
                    <span className="story-book-spine-mark">
                      {STORY_LEVELS.map((n) => (
                        <i key={n} className={n <= s.level ? 'is-on' : undefined} />
                      ))}
                    </span>
                  </span>
                  <span className="story-book-cover" aria-hidden="true">
                    <StoryCover slug={s.slug} cover={s.cover} className="story-book-painting" />
                    <span className="story-book-cover-title" lang={title.lang} dir={title.dir}>
                      {s.title}
                    </span>
                  </span>
                  <span className="story-book-pages" aria-hidden="true" />
                  <span className="story-book-back" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {/* The open book's name, level and length, and the way into it. */}
      <div className="story-shelf-caption">
        <p className="story-shelf-caption-text">
          <span className="story-shelf-caption-title" lang={words.lang} dir={words.dir}>
            {story.title}
          </span>
          <span className="story-shelf-caption-meta">
            {levelName(story.level, t)} · {t('stories.minutes', { count: story.readingMinutes })}
          </span>
        </p>
        <Link ref={read} to={readerPath(story.slug)} className="btn btn-sm story-shelf-read" aria-label={`${story.title}, ${readLabel}`}>
          {readLabel}
        </Link>
      </div>
    </section>
  );
}

/** The cloth and its ink for the stylesheet, from the hue of the story's painting, as on the display shelf. */
function clothOf(story: StoryListItem): React.CSSProperties {
  const { cloth, ink } = bookCloth(storyCoverFor(story).cover.hue);
  return { '--book-cloth': cloth, '--book-ink': ink } as React.CSSProperties;
}
