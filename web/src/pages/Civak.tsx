import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DEFAULT_FEED_PERIOD, FEED_FIRST_PAGE, isFeedPeriod, isFeedSort, sortRanks } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import type { ApiError, FeedItem } from '../lib/types';
import { EmptyState, ErrorState } from '../components/states';
import { Button, LinkButton } from '../components/Button';
import { FeedSkeleton } from '../components/skeletons';
import { FeedCard } from '../feed/FeedCard';
import { FeedFilter, FeedFilterChips, isDefaultFilter, plainFilter, useFeedFilter, usePlainSort, useWallEnds, type FeedFilterValue } from '../feed/FeedFilter';
import { PostButton } from '../feed/PostButton';
import { WhatsNew } from '../feed/WhatsNew';
import { usePosted } from '../feed/posted';
import { useMediaQuery } from '../lib/useMediaQuery';
import { PHONE_CHROME } from '../layouts/roots';
import { CaughtUp, type CaughtUpOffer } from '../feed/CaughtUp';
import { feedPath } from '../feed/feedPath';
import { asSection, kindWithin } from '../feed/postKinds';
import { EventCard } from '../events/EventCard';
import { TodayRow } from '../home/TodayRow';
import { learnedToday, useToday } from '../daily/today';
import { useT } from '../i18n/I18nProvider';
import { useArrival } from '../lib/motion';
import { lastAnswer, remember } from '../lib/apiMemory';
import { useMemoryOwner } from '../lib/useApi';
import { HeldBanner } from '../reports/HeldNotice';
import { ParentalOffPlace, useClosedHere } from '../parental/ParentalNote';
import { quietKey, useQuieted } from '../feed/quiet';

/** One page as the server sends it: its posts, where the next starts, and where For you's last days end on it. */
export interface WallPage {
  items: FeedItem[];
  next?: string | null;
  olderFrom?: number | null;
}

/**
 * The wall as it stands, keyed by the filter and order it was fetched for: its posts, the cursor the next page starts
 * from (null at the end), and the first post past For you's last days, where the "all caught up" line goes.
 */
interface Wall {
  key: string;
  items: FeedItem[];
  next: string | null;
  olderKey: string | null;
}

/** The first post of `page` past the last days, if the line falls on it. */
const olderOn = (page: WallPage): string | null => (page.olderFrom != null ? (page.items[page.olderFrom]?.key ?? null) : null);

/** Where the caught-up line goes on `items`: above `key`, unless that is the very first post, when there was nothing recent to be caught up on. */
const lineAt = (items: FeedItem[], key: string | null): string | null => (key && items.findIndex((i) => i.key === key) > 0 ? key : null);

/**
 * Lays a fresh first page over the wall already showing (from memory, or before a refresh after posting). The new page
 * leads, and what was read further down stays under it, so returning to a scrolled wall keeps its place. A post that was
 * on the old first page and is in neither now, with nothing new pushing it out, was taken down and goes.
 */
export function firstPage(showing: Wall | null, key: string, page: WallPage): Wall {
  const held = showing?.items ?? [];
  const next = page.next ?? null;
  if (!showing || held.length <= FEED_FIRST_PAGE) return { key, items: page.items, next, olderKey: lineAt(page.items, olderOn(page)) };
  const fresh = new Set(page.items.map((i) => i.key));
  const before = new Set(held.map((i) => i.key));
  const nothingNew = page.items.every((i) => before.has(i.key));
  const rest = held.filter((i, at) => !fresh.has(i.key) && !(nothingNew && at < FEED_FIRST_PAGE));
  const items = [...page.items, ...rest];
  // The line stays where it was read unless the fresh page draws it.
  return { key, items, next: showing.next, olderKey: lineAt(items, olderOn(page) ?? showing.olderKey) };
}

/**
 * Civak: everything the community posts on one wall, with a filter by kind and the order (newest, oldest, most popular,
 * most discussed, and their range) behind one button. Both live in the URL, so a wall can be linked to and old
 * /app/stories and /app/poems addresses redirect here; the plain wall's values are left out.
 */
export function Civak(): React.JSX.Element {
  // On a phone the bar of places carries the "+" (layouts/PlacesBar.tsx), so the wall's own is only on a wide screen.
  const phone = useMediaQuery(PHONE_CHROME);
  const { client, status, user } = useAuth();
  // A visitor has no + to post with, so an empty wall asks them in instead.
  const guest = status !== 'signedIn';
  const t = useT();
  // The day, asked for once here for the row over the wall and the caught-up line's offer.
  const today = useToday(!guest);
  const [params, setParams] = useSearchParams();
  const section = asSection(params.get('section'));
  // A kind from the other half is dropped rather than sent, since the server would refuse it.
  const kind = kindWithin(section, params.get('kind'));
  // An order or range the address does not mean falls back to the plain wall's, which is newest first for anyone not known to be an adult.
  const plain = usePlainSort();
  // Where the law keeps the wall from a teen's age, the wall is not read; where it asks for a wall with an end, the wall
  // reads newest first only and stops at the last few days (shared/src/country-rules.ts).
  const wallClosed = useClosedHere('posts') !== null;
  const wallEnds = useWallEnds();
  const rawSort = params.get('sort');
  const sort = wallEnds ? 'newest' : isFeedSort(rawSort) ? rawSort : plain;
  const rawPeriod = params.get('period');
  const period = sortRanks(sort) && isFeedPeriod(rawPeriod) ? rawPeriod : DEFAULT_FEED_PERIOD;
  const value: FeedFilterValue = { section, kind, sort, period };
  const row = useRef<HTMLDivElement>(null);

  const choose = (to: FeedFilterValue): void => {
    const next: Record<string, string> = {};
    if (to.section !== 'all') next.section = to.section;
    if (to.kind) next.kind = to.kind;
    if (to.sort !== plain) next.sort = to.sort;
    if (sortRanks(to.sort) && to.period !== DEFAULT_FEED_PERIOD) next.period = to.period;
    setParams(next, { replace: true });
    // A new order or filter starts at its first post, so jump back to the top if scrolled past, at once rather than
    // gliding through the wall being replaced.
    const top = row.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) row.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  };
  // One panel behind the funnel on the title line and the chips over the wall.
  const filter = useFeedFilter(value, choose);

  /*
   * The wall as last drawn in this tab for this filter and order (lib/apiMemory.ts), shown at once on returning, as far
   * down as it was read, while the first page refreshes; only an unseen wall waits on a skeleton.
   */
  const who = useMemoryOwner();
  const wallKey = `feed:${section}:${kind ?? ''}:${sort}:${sortRanks(sort) ? period : ''}`;
  const wallNow = useRef(wallKey);
  wallNow.current = wallKey;
  const recall = (key: string): Wall | null => (who ? (lastAnswer<Wall>(who, key)?.data ?? null) : null);
  const [held, setWall] = useState<Wall | null>(() => recall(wallKey));
  // Just after a filter change the wall in hand is still the previous one's.
  const wall = held && held.key === wallKey ? held : null;
  const shown = useRef(wall);
  shown.current = wall;
  const quieted = useQuieted();
  // Posts marked Not interested or by someone muted leave at once, before the server answers (feed/quiet.ts).
  const items = wall ? wall.items.filter((i) => !quieted.authors.has(i.author.id) && !quieted.posts.has(quietKey(i))) : null;
  // Only a wall that arrives rises in, once per tab; one from memory is simply there.
  const arriving = useArrival(!!items && items.length > 0, 'civak');
  const [error, setError] = useState<ApiError | null>(null);
  // Where the day's lit fire goes by the title once the row over the wall folds away.
  const [daySlot, setDaySlot] = useState<HTMLSpanElement | null>(null);
  /*
   * Where the newest posts end, an adult who has not learned today is offered the lesson, and anyone not known to be an
   * adult is told it is a good place to stop, the older posts waiting behind a press until asked for on this wall.
   */
  const young = !guest && user?.knownAdult !== true;
  const offer: CaughtUpOffer = guest ? null : young ? 'rest' : today.view && !learnedToday(today.view) ? 'lesson' : null;
  const [olderFor, setOlderFor] = useState<string | null>(null);
  const more = !!wall?.next;
  const [loadingMore, setLoadingMore] = useState(false);
  const fetchingMore = useRef(false);

  const load = useCallback(
    async (cursor: string | null): Promise<void> => {
      const res = await client.get<WallPage>(feedPath({ section, kind, sort, period, cursor }));
      // The filter or order changed while this was in flight, so it belongs to another wall.
      if (wallNow.current !== wallKey) return;
      if (!res.ok) {
        // A wall already on screen stays when the server cannot be reached; an empty one says why.
        if (shown.current && shown.current.items.length > 0) return;
        setError(res.error);
        setWall({ key: wallKey, items: [], next: null, olderKey: null });
        return;
      }
      setError(null);
      const page: WallPage = { ...res.data, items: res.data.items ?? [] };
      setWall((prev) => {
        const showing = prev && prev.key === wallKey ? prev : null;
        if (cursor === null) return firstPage(showing, wallKey, page);
        // A ranked wall can shift between pages (a post liked meanwhile moves up), so a post already shown is skipped.
        const before = showing?.items ?? [];
        const seen = new Set(before.map((i) => i.key));
        const items = [...before, ...page.items.filter((i) => !seen.has(i.key))];
        // The line goes once, before the first older post.
        return { key: wallKey, items, next: page.next ?? null, olderKey: lineAt(items, showing?.olderKey ?? olderOn(page)) };
      });
    },
    [client, section, kind, sort, period, wallKey],
  );

  // Asked once per wall: on opening, and when the filter or order changes (`load` is that wall's).
  const recallNow = useRef(recall);
  recallNow.current = recall;
  useEffect(() => {
    if (wallClosed) return;
    setError(null);
    setWall(recallNow.current(wallKey));
    void load(null);
  }, [load, wallKey, wallClosed]);

  // A post made from the bar's "+" while the wall is on screen shows at once.
  const reloadFirst = useCallback(() => void load(null), [load]);
  usePosted(reloadFirst);

  // What is on the wall now is what returning shows (never a wall that only failed to load).
  useEffect(() => {
    if (who && wall && !error) remember(who, wall.key, wall);
  }, [who, wall, error]);

  /* The next page loads as the wall's end nears; the button under it stays for keyboards, screen readers and old browsers. */
  const next = wall?.next ?? null;
  const loadMore = useCallback(async (): Promise<void> => {
    // One page at a time: the end can be seen and the button pressed while one is in flight.
    if (fetchingMore.current || !next) return;
    fetchingMore.current = true;
    setLoadingMore(true);
    await load(next);
    fetchingMore.current = false;
    setLoadingMore(false);
  }, [load, next]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !more || typeof IntersectionObserver !== 'function') return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      // Two screens early, so the next posts and their pictures are there before the reader is.
      { rootMargin: '0px 0px 200% 0px' },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [more, loadMore]);

  /** Replaces one card in place, so a like does not reload the wall. */
  const replace = useCallback((next: FeedItem) => {
    setWall((prev) => (prev ? { ...prev, items: prev.items.map((i) => (i.key === next.key ? next : i)) } : prev));
  }, []);

  /** Removes a post its author just deleted. */
  const drop = useCallback((gone: FeedItem) => {
    setWall((prev) => (prev ? { ...prev, items: prev.items.filter((i) => i.key !== gone.key) } : prev));
  }, []);

  // Behind the caught-up line for anyone told to rest there, until they ask for the older posts on this wall.
  const cutAt = offer === 'rest' && olderFor !== wallKey && items && wall?.olderKey ? items.findIndex((i) => i.key === wall.olderKey) : -1;
  const wallItems = items && cutAt >= 0 ? items.slice(0, cutAt) : items;
  const moreShown = more && cutAt < 0;

  return (
    <div className="container container-feed">
      <div className="page-header">
        {/* The funnel and, on a wide screen, the + on the title's line, at its end, so the wall's tools take no row of their own. */}
        <div className="civak-head">
          <h1 className="page-title">{t('civak.title')}</h1>
          <div className="civak-tools">
            {/* The day done: its lit fire waits here once the row over the wall folds away (home/TodayRow.tsx). */}
            <span className="civak-day" ref={setDaySlot} />
            {!wallClosed && <FeedFilter control={filter} value={value} />}
            {!phone && !wallClosed && <PostButton />}
          </div>
        </div>
        <p className="page-sub">{t('civak.subtitle')}</p>
      </div>

      {/* Your picture over a grey "What’s new?": the wall's own way in to the composer. */}
      <WhatsNew />

      {/* Where a held account lands: what waits and that learning does not. */}
      <HeldBanner />

      {/* An event while one runs; nothing otherwise. */}
      <EventCard />

      {/* The day in one slim row: the streak, today's quests and at most one button. */}
      <TodayRow titleSlot={daySlot} today={today} />

      {/* What the wall is narrowed to, as chips over it; also where a new order or filter scrolls back to. */}
      <div className="feed-filters" ref={row}>
        {!wallClosed && <FeedFilterChips control={filter} value={value} />}
      </div>

      {/* A wall that could not be read says so alone, not also that it is empty. */}
      {wallClosed ? (
        <ParentalOffPlace control="posts" />
      ) : error && !items?.length ? (
        <ErrorState message={describeError(error, t)} onRetry={() => void load(null)} />
      ) : items === null ? (
        <FeedSkeleton label="civak.loading" />
      ) : items.length === 0 ? (
        // An empty wall still has a next step: people whose posts would fill it, or the whole wall when only a kind or
        // range is empty.
        <EmptyState
          title={t('civak.empty')}
          message={isDefaultFilter(value, plain) && !guest ? t('civak.emptyBody') : undefined}
          action={
            isDefaultFilter(value, plain) && guest ? (
              <LinkButton to="/register" size="sm" className="state-action">
                {t('auth.login.createAccount')}
              </LinkButton>
            ) : isDefaultFilter(value, plain) ? (
              <LinkButton to="/app/search" size="sm" className="state-action">
                {t('rail.findPeople')}
              </LinkButton>
            ) : (
              <Button type="button" variant="secondary" size="sm" className="state-action" onClick={() => choose(plainFilter(plain))}>
                {t('civak.filter.clear')}
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* The first screenful rises in once as the wall arrives (styles/motion.css). */}
          <div className={arriving ? 'feed rise-in' : 'feed'}>
            {wallItems!.map((item) => (
              <Fragment key={item.key}>
                {/* For you's last days end here, or on the newest-first wall of anyone told to rest; older posts follow, newest first. */}
                {item.key === wall?.olderKey && <CaughtUp offer={offer === 'rest' ? null : offer} />}
                <FeedCard item={item} onChanged={replace} onRemoved={drop} onWall />
              </Fragment>
            ))}
            {cutAt >= 0 && <CaughtUp offer="rest" onOlder={() => setOlderFor(wallKey)} />}
            {/* A wall with an end says so where it ends, with nothing older behind it. */}
            {wallEnds && !more && <CaughtUp offer="rest" />}
          </div>
          {moreShown && (
            <>
              {/* Watched for the wall's end coming near. */}
              <div ref={end} aria-hidden="true" />
              <button type="button" className="mkp-more" onClick={() => void loadMore()} aria-busy={loadingMore || undefined}>
                {t('common.showMore')}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
