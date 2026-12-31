import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
// Soranî titles in a face made for Arabic script.
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  compactCount,
  isStoryDialect,
  levelShelves,
  libraryShelves,
  numberText,
  storyQueryString,
  storySpelling,
  storyTextDirection,
  type GameDialect,
  type LibraryShelfKey,
  type StoryCategory,
  type StoryDialect,
  type StoryGameSummary,
  type StoryGameView,
  type StoryLibrary,
  type StoryListItem,
  type StoryQuery,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ErrorState, EmptyState, Loading } from '../components/states';
import { StoryLibrarySkeleton, StoryListSkeleton, StoryProgressSkeleton } from '../components/skeletons';
import { ChevronIcon } from '../components/icons';
import { RequireAccount } from '../components/RequireAccount';
import { useDigits, useLocale, usePageMeta, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import { LearnHeader } from '../learn/LearnHeader';
import { useDebouncedValue } from '../dictionary/useDebouncedValue';
import { STORIES_LIBRARY, gamePath, storyError } from './api';
import { useStoryList } from './catalogue';
import { GAME_SPELLING, categoryLabel, categoryNames, categoryTitle, levelName } from './labels';
import { LibraryFilterBar, NO_FILTERS, isCategoryOnly, isPlain, queryOf, readFilters, writeFilters, type LibraryFilters } from './LibraryFilter';
import { rememberVariety, rememberedExtraTime, shownVariety } from './prefs';
import { MODE_KEY, SetupSheet } from './SetupSheet';
import { StoryCard } from './StoryCard';
import { DisplayShelf, type DisplayShelfProps } from './DisplayShelf';
import { JoinCodeForm } from '../play/JoinCode';
import { VarietySwitch } from '../lore/LoreParts';
import { useArrival } from '../lib/motion';
import '../styles/stories.css';

/** How many stories a filtered page brings, and how many more each "More" adds. */
export const PAGE = 24;
/** A category's shelves ask for the most the server sends at once, so most categories stand whole on one request. */
export const SHELF_PAGE = 50;

/** The category the server sends as its own shelf (`legends`), which also names that shelf. */
const LEGEND_CATEGORY = 'legend';

/** Each shelf's name; the legends' is their category's, which the server names. */
const SHELF_TITLE: Record<Exclude<LibraryShelfKey, 'legends'>, MessageKey> = {
  featured: 'stories.library.featured',
  recent: 'stories.library.recent',
  bookmarks: 'stories.library.bookmarks',
  finished: 'stories.library.finishedShelf',
};

/**
 * The library (/app/learn/stories): one variety at a time, chosen by the same switch as the riddles and proverbs, and
 * everything on the page follows it except the reader's own shelves. The switch opens on the last choice on this device
 * (prefs.ts `shownVariety`); an address naming a variety opens on it without making it the reader's choice. A legend
 * told in both varieties is one story, shelved once. `?id=<game>` is an old invite link: the page joins and opens that
 * game.
 */
export function StoriesLibrary(): React.JSX.Element {
  const [params] = useSearchParams();
  const t = useT();
  usePageMeta(t('meta.stories.title'), t('meta.stories.description'));
  const id = params.get('id');
  if (id) {
    return (
      <RequireAccount what="gate.what.playOthers">
        <OpenGame key={id} target={{ id }} />
      </RequireAccount>
    );
  }
  return (
    <div className="container learn-page story-library">
      <LearnHeader view="stories" />
      <Library />
    </div>
  );
}

/** Joins a game from a link or a code, then opens it. */
function OpenGame({ target }: { target: { id: string } | { code: string } }): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  // One join per link: the target is read once, as the page opens.
  const join = useEffectEvent(async (live: () => boolean): Promise<void> => {
    // The remembered Extra time comes along, however you got in.
    const res = await client.post<StoryGameView>('/story-games/join', { ...target, extraTime: rememberedExtraTime() });
    if (!live()) return;
    if (res.ok) navigate(gamePath(res.data.id), { replace: true });
    else setError(storyError(res.error, t));
  });
  useEffect(() => {
    let live = true;
    void join(() => live);
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="container container-narrow game-page">
      {error ? <ErrorState title={t('stories.join.failed')} message={error} /> : <Loading label={t('games.joining')} />}
      {error && (
        <p className="story-back-row">
          <Link to={STORIES_LIBRARY} className="btn btn-secondary">
            {t('stories.backToStories')}
          </Link>
        </p>
      )}
    </div>
  );
}

/**
 * One variety's front page (`GET /stories/library?dialect=…`), asked for when the variety changes, on sign-in and on
 * demand. Each variety's page is kept once shown, so switching back is instant while it refreshes.
 */
function useLibrary(
  ready: boolean,
  signedIn: boolean,
  dialect: StoryDialect,
): {
  library: StoryLibrary | null;
  error: string | null;
  reload: () => void;
  patch: (fn: (library: StoryLibrary) => StoryLibrary) => void;
} {
  const { client } = useAuth();
  const t = useT();
  // Keyed by variety and sign-in, since a visitor's page lacks the reader's rows.
  const key = `${dialect}:${signedIn ? 'in' : 'out'}`;
  const [pages, setPages] = useState<Record<string, StoryLibrary>>({});
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    setFailed(null);
    void client.get<StoryLibrary>(`/stories/library?dialect=${dialect}`).then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data.featured)) setPages((was) => ({ ...was, [key]: res.data }));
      else if (!res.ok) setFailed({ key, message: describeError(res.error, t) });
    });
    return () => {
      live = false;
    };
  }, [client, ready, dialect, key, nonce, t]);
  return {
    library: pages[key] ?? null,
    error: failed?.key === key ? failed.message : null,
    reload: useCallback(() => setNonce((n) => n + 1), []),
    // A bookmark is the reader's on every page, so each kept page follows it.
    patch: useCallback((fn) => setPages((was) => Object.fromEntries(Object.entries(was).map(([k, l]) => [k, fn(l)]))), []),
  };
}

/**
 * `GET /stories?…` for a search or filter: the first `page` stories when the query changes, as many more on `more`; a
 * stale page is dropped.
 */
function useStoryResults(
  query: StoryQuery | null,
  page = PAGE,
): {
  items: StoryListItem[] | null;
  total: number;
  error: string | null;
  loadingMore: boolean;
  more: () => void;
  reload: () => void;
} {
  const { client } = useAuth();
  const t = useT();
  const [state, setState] = useState<{ key: string; items: StoryListItem[] | null; total: number; error: string | null }>({
    key: '',
    items: null,
    total: 0,
    error: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  const key = query ? storyQueryString(query) : '';
  // The first page is followed through its address, since the query itself is made anew with each render.
  const firstPage = query ? storyQueryString({ ...query, limit: page }) : null;

  useEffect(() => {
    if (firstPage === null) return;
    let live = true;
    setState({ key, items: null, total: 0, error: null });
    void client.get<{ stories: StoryListItem[]; total: number }>(`/stories${firstPage}`).then((res) => {
      if (!live) return;
      if (res.ok) setState({ key, items: Array.isArray(res.data.stories) ? res.data.stories : [], total: res.data.total ?? 0, error: null });
      else setState({ key, items: null, total: 0, error: describeError(res.error, t) });
    });
    return () => {
      live = false;
    };
  }, [client, key, firstPage, nonce, t]);

  const more = useCallback(() => {
    if (!query || !state.items || loadingMore) return;
    const have = state.items.length;
    setLoadingMore(true);
    void client.get<{ stories: StoryListItem[]; total: number }>(`/stories${storyQueryString({ ...query, limit: page, offset: have })}`).then((res) => {
      setLoadingMore(false);
      if (!res.ok) return;
      setState((s) => {
        if (s.key !== key || !s.items) return s;
        const seen = new Set(s.items.map((i) => i.id));
        return { ...s, items: [...s.items, ...(res.data.stories ?? []).filter((i) => !seen.has(i.id))], total: res.data.total ?? s.total };
      });
    });
  }, [client, key, query, page, state.items, loadingMore]);

  return { items: state.key === key ? state.items : null, total: state.total, error: state.error, loadingMore, more, reload: useCallback(() => setNonce((n) => n + 1), []) };
}

function Library(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client, status } = useAuth();
  const signedIn = status === 'signedIn';
  const [params, setParams] = useSearchParams();
  const { q, filters } = useMemo(() => {
    const { q: words, ...rest } = readFilters(params);
    return { q: words, filters: rest };
  }, [params]);
  // Typing waits a moment before it becomes the address and a request.
  const [typed, setTyped] = useState(q);
  const settled = useDebouncedValue(typed, 300);
  // The typed words alone are followed: other filters change through the panel and its chips.
  const writeWords = useEffectEvent((words: string) => {
    if (words.trim() === q.trim()) return;
    setParams(writeFilters(words, filters), { replace: true });
  });
  useEffect(() => {
    writeWords(settled);
  }, [settled]);

  // An address naming a variety opens on it without making it the reader's choice; else the reader's own.
  const [dialect, setDialect] = useState<StoryDialect>(() => {
    const asked = params.get('dialect');
    return isStoryDialect(asked) ? asked : shownVariety(locale);
  });
  // Once read, the address's variety gives way to the switch, once as the page opens.
  const dropVariety = useEffectEvent(() => {
    if (!params.has('dialect')) return;
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        out.delete('dialect');
        return out;
      },
      { replace: true },
    );
  });
  useEffect(() => {
    dropVariety();
  }, []);
  const chooseVariety = (next: GameDialect): void => {
    const spelled = storySpelling(next);
    rememberVariety(spelled);
    setDialect(spelled);
  };

  const { library, error, reload, patch } = useLibrary(status !== 'restoring', signedIn, dialect);
  // The stories begun for the display shelf, and the unread ones shelved (shared/story-shelves.ts).
  const layout = useMemo(() => (library ? libraryShelves(library) : null), [library]);
  const active = q.trim() !== '' || !isPlain(filters);
  // A category alone stands on shelves by level, so it asks for as many stories as a request brings.
  const shelved = isCategoryOnly(q, filters);
  const results = useStoryResults(active ? queryOf(q, filters, dialect) : null, shelved ? SHELF_PAGE : PAGE);
  const names = useMemo(() => categoryNames(library?.categories, locale, t), [library?.categories, locale, t]);
  const [games, setGames] = useState<StoryGameSummary[]>([]);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void client.get<{ games: StoryGameSummary[] }>('/story-games/active').then((r) => {
      if (live && r.ok) setGames(r.data.games ?? []);
    });
    return () => {
      live = false;
    };
  }, [client, signedIn]);

  const choose = (next: LibraryFilters): void => setParams(writeFilters(typed, next), { replace: true });
  /** From a shelf further down, the list or category it opens starts at the top of the page rather than at its end. */
  const openFromShelf = (next: LibraryFilters): void => {
    choose(next);
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const clear = (): void => {
    setTyped('');
    setParams(new URLSearchParams(), { replace: true });
  };

  /** A bookmark toggled on any shelf: the story follows everywhere, and the Bookmarks shelf gains or loses it. */
  const bookmarked = (story: StoryListItem, on: boolean): void =>
    patch((l) => {
      const follow = (list: StoryListItem[]): StoryListItem[] =>
        list.map((s) => (s.id === story.id && s.me ? { ...s, me: { ...s.me, bookmarked: on } } : s));
      const marked = { ...story, me: story.me ? { ...story.me, bookmarked: on } : story.me };
      const bookmarks = on
        ? l.bookmarks.some((s) => s.id === story.id)
          ? follow(l.bookmarks)
          : [marked, ...l.bookmarks]
        : l.bookmarks.filter((s) => s.id !== story.id);
      return {
        ...l,
        featured: follow(l.featured),
        legends: l.legends ? follow(l.legends) : l.legends,
        recent: follow(l.recent),
        continue: follow(l.continue),
        bookmarks,
        finished: l.finished ? follow(l.finished) : l.finished,
      };
    });

  // With no story of this variety published, the page says only that, under the switch to the other variety.
  const nothingYet = !active && library !== null && library.total === 0;
  // The shelves rise in once as the library first arrives, as the phone's rows do (styles/motion.css).
  const arriving = useArrival(!!library && library.total > 0, 'stories-library');
  const variety = (
    <div className="story-variety">
      <VarietySwitch value={GAME_SPELLING[dialect]} onChange={chooseVariety} />
    </div>
  );

  // Search and the funnel come first: the funnel also leads to the riddles and proverbs, so it stays when this is empty.
  const filterBar = (
    <LibraryFilterBar
      q={q}
      typed={typed}
      onType={setTyped}
      value={filters}
      onChange={choose}
      dialect={dialect}
      library={library}
      shownTotal={active && results.items ? results.total : null}
    />
  );

  if (nothingYet) {
    return (
      <>
        {filterBar}
        {variety}
        <EmptyState title={t('stories.library.empty')} />
      </>
    );
  }

  // Your progress, with its placeholder held while the library loads; none for a visitor or once the load fails.
  let progress: React.ReactNode = null;
  if (signedIn && library?.me) progress = <ProgressCard me={library.me} />;
  else if (signedIn && !library && !error) progress = <StoryProgressSkeleton />;

  // Once the shelves are in, the display shelf of stories begun leads them and your progress follows it.
  const shelves = !active && !error && library !== null && library.total > 0;
  const displays: DisplayShelfProps[] = (layout?.shelves ?? []).map((shelf) => ({
    shelf: shelf.key,
    stories: shelf.stories,
    title:
      shelf.key === 'legends'
        ? (categoryLabel(LEGEND_CATEGORY, library?.categories, locale, t) ?? LEGEND_CATEGORY)
        : t(SHELF_TITLE[shelf.key]),
    seeAll:
      shelf.key === 'legends'
        ? () => openFromShelf({ ...NO_FILTERS, category: LEGEND_CATEGORY })
        : shelf.key === 'recent'
          ? () => openFromShelf({ ...NO_FILTERS, sort: 'newest' })
          : // the shelf holds the latest few finished of this variety; all of them are a list away
            shelf.key === 'finished' && (library?.me?.finished ?? 0) > shelf.stories.length
            ? () => openFromShelf({ ...NO_FILTERS, finished: true })
            : undefined,
  }));

  return (
    <>
      {filterBar}
      {variety}
      {/* A category on its own shelves is a page of its own, led by its name, as on the phone. */}
      {!shelves && !(active && shelved) && progress}
      {!signedIn && status !== 'restoring' && <GuestLine />}

      {active && shelved && filters.category ? (
        <CategoryShelves
          results={results}
          title={categoryLabel(filters.category, library?.categories, locale, t) ?? filters.category}
          slug={filters.category}
          onClear={clear}
        />
      ) : active ? (
        <Results results={results} names={names} onClear={clear} onBookmarked={bookmarked} />
      ) : error ? (
        <ErrorState title={t('stories.loadFailed')} message={error} onRetry={reload} />
      ) : !library ? (
        <StoryLibrarySkeleton label="stories.loading" />
      ) : library.total === 0 ? (
        <EmptyState title={t('stories.library.empty')} />
      ) : (
        <div className={arriving ? 'list-arrival rise-in' : 'list-arrival'}>
          {/* The stories begun lead on their own display shelf; another set of books on a shelf starts again at its first. */}
          {signedIn && layout && (
            <DisplayShelf key={layout.reading.map((s) => s.id).join()} shelf="reading" title={t('stories.library.continue')} stories={layout.reading} />
          )}
          {progress}
          {games.length > 0 && <UnfinishedGames games={games} />}
          {displays.map((d) => (
            <DisplayShelf key={`${d.shelf}:${d.stories.map((s) => s.id).join()}`} {...d} />
          ))}
          {layout?.allBegun && <AllBegun onAll={() => openFromShelf({ ...NO_FILTERS, sort: 'newest' })} />}
          <Categories categories={library.categories} onPick={(slug) => openFromShelf({ ...NO_FILTERS, category: slug })} />
        </div>
      )}

      {signedIn && <PlayRow dialect={dialect} />}
    </>
  );
}

/** "Your progress": stories finished of all there are, as a ring, and the mean of the best check scores. */
function ProgressCard({ me }: { me: NonNullable<StoryLibrary['me']> }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const locale = useLocale();
  const share = me.total > 0 ? Math.min(1, me.finished / me.total) : 0;
  const r = 26;
  const c = 2 * Math.PI * r;
  const number = (n: number): string => numberText(n, locale);
  return (
    <section className="story-progress-card" aria-labelledby="story-progress-title">
      <h2 className="story-section-title" id="story-progress-title">
        {t('stories.library.progressTitle')}
      </h2>
      <div className="story-progress-row">
        <p
          className="story-progress-ring-wrap"
          role="progressbar"
          aria-label={t('stories.library.finishedLabel')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          aria-valuetext={t('stories.library.finishedOf', { finished: number(me.finished), total: number(me.total) })}
        >
          <svg className="story-progress-ring" width="64" height="64" viewBox="-32 -32 64 64" aria-hidden="true" focusable="false">
            <circle className="story-progress-ring-track" r={r} />
            {share > 0 && <circle className="story-progress-ring-fill" r={r} strokeDasharray={`${c * share} ${c}`} />}
          </svg>
          <span className="story-progress-text" aria-hidden="true">
            <strong>{t('stories.library.finishedShort', { finished: number(me.finished), total: number(me.total) })}</strong>
            <span>{t('stories.library.finishedWord')}</span>
          </span>
        </p>
        <p className="story-progress-tile">
          <strong>{me.averageScore === null ? '—' : digits(`${Math.round(me.averageScore * 100)}%`)}</strong>
          <span>{me.averageScore === null ? t('stories.library.noScore') : t('stories.library.averageScore')}</span>
        </p>
      </div>
    </section>
  );
}

/** Reading is open to all; shelves and a saved place need an account. */
function GuestLine(): React.JSX.Element {
  const t = useT();
  const location = useLocation();
  return (
    <p className="story-guest-line">
      {t('stories.library.guest')}{' '}
      <Link to="/login" state={{ from: `${location.pathname}${location.search}` }}>
        {t('nav.login')}
      </Link>
    </p>
  );
}

/** A filtered or searched list: a grid, a count, and More until the server has no more. */
function Results({
  results,
  names,
  onClear,
  onBookmarked,
}: {
  results: ReturnType<typeof useStoryResults>;
  names: ReadonlyMap<string, string>;
  onClear: () => void;
  onBookmarked: (story: StoryListItem, on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const arriving = useArrival(!!results.items && results.items.length > 0, 'stories-results');
  if (results.error) return <ErrorState title={t('stories.loadFailed')} message={results.error} onRetry={results.reload} />;
  if (!results.items) return <StoryListSkeleton label="stories.loading" count={6} />;
  if (results.items.length === 0) {
    return (
      <EmptyState
        title={t('stories.library.noMatch')}
        action={
          <Button variant="secondary" onClick={onClear}>
            {t('stories.library.clearFilters')}
          </Button>
        }
      />
    );
  }
  const more = results.items.length < results.total;
  return (
    <section className="story-results" aria-labelledby="story-results-title">
      {/* What narrows the list is shown by the chips under the search, each with its ✕. */}
      <h2 id="story-results-title" className="story-section-title story-results-title">
        {t('stories.library.found', { count: compactCount(results.total, locale) })}
      </h2>
      <ul className={arriving ? 'story-grid rise-in' : 'story-grid'}>
        {results.items.map((s) => (
          <li key={s.id}>
            <StoryCard story={s} category={s.category ? (names.get(s.category) ?? null) : null} onBookmarked={onBookmarked} />
          </li>
        ))}
      </ul>
      {more && (
        <p className="story-more">
          <Button variant="secondary" disabled={results.loadingMore} onClick={results.more}>
            {t('stories.library.more')}
          </Button>
        </p>
      )}
    </section>
  );
}

/**
 * One category's stories on display shelves, a shelf per level and easiest first, under the category's name and count.
 * More brings the next stories onto the same shelves, each keeping the book it shows.
 */
function CategoryShelves({
  results,
  title,
  slug,
  onClear,
}: {
  results: ReturnType<typeof useStoryResults>;
  title: string;
  slug: string;
  onClear: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const shelves = useMemo(() => (results.items ? levelShelves(results.items) : []), [results.items]);
  const arriving = useArrival(shelves.length > 0, 'stories-category');
  if (results.error) return <ErrorState title={t('stories.loadFailed')} message={results.error} onRetry={results.reload} />;
  if (!results.items) return <StoryLibrarySkeleton label="stories.loading" />;
  if (results.items.length === 0) {
    return (
      <EmptyState
        title={t('stories.library.noMatch')}
        action={
          <Button variant="secondary" onClick={onClear}>
            {t('stories.library.clearFilters')}
          </Button>
        }
      />
    );
  }
  const more = results.items.length < results.total;
  return (
    <section className={arriving ? 'story-category rise-in' : 'story-category'} aria-labelledby="story-category-title">
      <header className="story-category-head">
        <h2 id="story-category-title" className="story-category-title">
          {title}
        </h2>
        <p className="story-category-count">{t('stories.library.categoryCount', { count: numberText(results.total, locale) })}</p>
      </header>
      {/* Keyed by category and level, so a shelf that gains books from More keeps its place. */}
      {shelves.map((shelf) => (
        <DisplayShelf key={`${slug}:${shelf.level}`} shelf={`level-${shelf.level}`} title={levelName(shelf.level, t)} stories={shelf.stories} />
      ))}
      {more && (
        <p className="story-more">
          <Button variant="secondary" disabled={results.loadingMore} onClick={results.more}>
            {t('stories.library.more')}
          </Button>
        </p>
      )}
    </section>
  );
}

/** Every story on the shelves begun: a word to say so, and the way to all of them. */
function AllBegun({ onAll }: { onAll: () => void }): React.JSX.Element {
  const t = useT();
  return (
    <p className="story-all-begun">
      <span>{t('stories.library.allBegun')}</span>
      <Button variant="secondary" size="sm" onClick={onAll}>
        {t('stories.library.all')}
      </Button>
    </p>
  );
}

/** The categories as chips with their counts; one opens that category on its own shelves. */
function Categories({ categories, onPick }: { categories: Array<StoryCategory & { count: number }>; onPick: (slug: string) => void }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const filled = categories.filter((c) => c.count > 0);
  if (filled.length === 0) return null;
  return (
    <section className="story-shelf story-categories" aria-labelledby="story-shelf-categories">
      <h2 className="story-section-title" id="story-shelf-categories">
        {t('stories.library.categories')}
      </h2>
      <div className="story-chip-row">
        {filled.map((c) => (
          <button key={c.slug} type="button" className="story-chip story-chip-category" onClick={() => onPick(c.slug)}>
            {categoryTitle(c, locale, t)}
            <span className="story-chip-count" aria-hidden="true">
              {compactCount(c.count, locale)}
            </span>
            <span className="sr-only">{t('stories.library.categoryCount', { count: c.count })}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const STATUS_KEY: Record<'lobby' | 'reading', MessageKey> = {
  lobby: 'stories.status.lobby',
  reading: 'stories.status.reading',
};

/** Games on a story left part-way through, to go back to. */
function UnfinishedGames({ games }: { games: StoryGameSummary[] }): React.JSX.Element {
  const t = useT();
  return (
    <section className="story-continue" aria-labelledby="story-continue-title">
      <h2 id="story-continue-title" className="story-section-title">
        {t('stories.hub.continueTitle')}
      </h2>
      <ul className="story-continue-list">
        {games.map((g) => {
          const { lang, dir } = storyTextDirection(g.dialect);
          const where =
            g.status === 'lobby' || g.status === 'reading'
              ? t(STATUS_KEY[g.status])
              : t('stories.status.question', { index: g.currentIndex + 1, total: g.total });
          return (
            <li key={g.id}>
              <Link to={gamePath(g.id)} className="story-continue-card">
                <span className="story-continue-text">
                  <span className="story-continue-title" lang={lang} dir={dir}>
                    {g.storyTitle}
                  </span>
                  <span className="story-continue-meta">
                    {t(MODE_KEY[g.mode])} · {where}
                  </span>
                </span>
                <span className="story-continue-go">
                  {t('stories.continue')}
                  <ChevronIcon size={16} className="story-chevron" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Playing with others at the foot of the library: set up a game on a story of the variety shown, or join any game by
 * code (play/JoinCode.tsx). The sheet's catalogue is fetched only once it opens.
 */
function PlayRow({ dialect }: { dialect: StoryDialect }): React.JSX.Element {
  const t = useT();
  const [setup, setSetup] = useState(false);
  const { stories } = useStoryList(dialect, setup);

  return (
    <section className="story-play" aria-labelledby="story-play-title">
      <h2 id="story-play-title" className="story-section-title story-play-title">
        {t('stories.library.playTogether')}
      </h2>
      <Button variant="secondary" onClick={() => setSetup(true)}>
        {t('stories.playFriends')}
      </Button>
      <div className="story-join">
        <JoinCodeForm inline />
      </div>
      {setup && stories && <SetupSheet open onClose={() => setSetup(false)} dialect={dialect} initialMode="duo" catalogue={stories} />}
    </section>
  );
}
