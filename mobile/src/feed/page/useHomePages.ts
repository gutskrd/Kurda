import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { HOME_FIRST_PAGES, SEEN_AFTER_MS, SEEN_AT_ONCE, pageWords, paperOfPost, type HomePage, type HomeScope, type LetterPaper, type PostTag } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { isGone } from '../../api/kept';
import { lastTime, useForNextTime } from '../../api/opening';
import type { ApiError } from '../../api/types';
import type { ComposerPost } from '../../composer/api';
import { onPostDeleted, samePost, useDeleting } from '../../composer/postDeleted';
import { onPostSaved, onPostShared } from '../../composer/postSaved';
import { asFeedItem } from '../../library/asFeedItem';
import { ownAvatarUrl } from '../../profile/Avatar';
import { useHiddenByBlock } from '../../social/blocks';
import { quietKey, useNotInterested, useQuieted } from '../quiet';
import { getEngagement, getHomePages, tellSeen, type FeedQuery } from '../api';
import { onEngaged } from '../engaged';
import { firstPage, openingPicture } from '../mixed';
import { sidesOf, wordsLarge } from '../postSides';
import { feedImages, type FeedItem } from '../types';
import { useBackOnline } from '../../net/backOnline';
import { useNewest } from '../../theme/useNewest';

/**
 * Home's pages as the server lays them out, and what is told back: which posts were looked at. The pages never change
 * under the reader. Coming back after a while, newer ones are read and wait to be asked for. What the reader shares
 * themselves stands in front at once.
 *
 * The app opens on the posts that stood next when it was last left (api/opening.ts); the server's pages come in behind
 * the one being looked at.
 */

export type HomePageItem = HomePage<FeedItem>;

/** What Home is asked for: whose posts, and what the reader narrowed them to. */
export type HomeQuery = { scope: HomeScope } & Pick<FeedQuery, 'section' | 'kind' | 'tag' | 'words' | 'sort' | 'period'>;

/** Home is read again on coming back to it after this long. */
const STALE_MS = 10 * 60_000;
/**
 * The next pages are asked for when this few are left: on turning to the second of the six the app opens with
 * (`HOME_FIRST_PAGES`), so that whoever opens it for a lesson asks for no more than those.
 */
const LEFT = HOME_FIRST_PAGES - 2;
/** Posts looked at are told together, this many or this long after the first. */
const TELL_AT = 8;
const TELL_AFTER_MS = 15_000;
/** What is left for the next opening: this many posts and characters at most, for this long where Hevalo cannot be reached. */
const NEXT = 'posts';
const NEXT_POSTS = 8;
const NEXT_CHARS = 200_000;
const NEXT_KEPT_MS = 2 * 24 * 60 * 60_000;

export interface HomePagesState {
  pages: HomePageItem[] | null;
  /** There were posts, and the reader has put every one of them away. */
  cleared: boolean;
  /** For the Community grid: the kinds there are enough posts of to narrow it to. */
  kinds: readonly string[];
  /** And the tags, the commonest first. */
  tags: readonly PostTag[];
  error: ApiError | null;
  /** The first read of these pages is on its way, asked for by a pull. */
  refreshing: boolean;
  more: 'more' | 'loading' | 'failed' | 'end';
  /** Newer pages have come and wait. */
  waiting: boolean;
  showWaiting: () => void;
  refresh: () => Promise<void>;
  loadMore: (again?: boolean) => void;
  /** Replaces one post in place, so a comment does not ask for the pages again. */
  replace: (next: FeedItem) => void;
  /** The page of this post, or null for another page, is the one standing still. */
  standing: (index: number) => void;
}

type PostPageItem = Extract<HomePageItem, { type: 'post' }>;
const isPost = (page: HomePageItem): page is PostPageItem => page.type === 'post';
/** What a page is on, for the ink of what stands over it: its paper, pictures, or null for a plain page. A post may have been `turned` to its other side. */
export function groundOf(page: { type: string } | HomePageItem, turned = false): LetterPaper | 'pictures' | null {
  if (page.type === 'post' && 'post' in page) {
    const sides = sidesOf(page.post);
    if (sides && wordsLarge(sides, turned)) return paperOfPost(page.post);
    // Of pages of several kinds the first, or one on the other ground than the first.
    const pictured = firstPage(page.post) ? (openingPicture(page.post) !== null) !== turned : feedImages(page.post).length > 0;
    return pictured ? 'pictures' : paperOfPost(page.post);
  }
  if (page.type === 'learn' && 'learn' in page) return paperOfPost({ id: page.learn.slug });
  if (page.type === 'day') return 'pictures';
  return null;
}

const seenKey = (post: FeedItem): string => `${post.targetType}:${post.id}`;

/** The first of these that are worth keeping on the phone. */
function forNextTime(posts: PostPageItem[]): PostPageItem[] | null {
  let room = NEXT_CHARS;
  const kept = posts.slice(0, NEXT_POSTS).filter((page) => (room -= JSON.stringify(page).length) >= 0);
  return kept.length > 0 ? kept : null;
}

const NO_KINDS: readonly string[] = [];
const NO_TAGS: readonly PostTag[] = [];

/**
 * `onShared` is called when a post of the reader's own has just come to stand in front. With `quietStays`, what the reader
 * turns down is not taken out, for a grid that keeps its place and says so there.
 */
export function useHomePages(query: HomeQuery, closed: boolean, onShared?: () => void, quietStays = false): HomePagesState {
  const { client, isGuest, user } = useAuth();
  const { scope, section, kind, tag, words, sort, period } = query;
  const whole = scope === 'all' && (section ?? 'all') === 'all' && !kind && !tag && !words && !sort && !closed;
  const [pages, setPages] = useState<HomePageItem[] | null>(() => (whole ? lastTime<PostPageItem[]>(NEXT) : null));
  // The pages are the last opening's, until the server has answered.
  const [before, setBefore] = useState(pages !== null);
  const [next, setNext] = useState<string | null>(null);
  const [kinds, setKinds] = useState(NO_KINDS);
  const [tags, setTags] = useState(NO_TAGS);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState<'loading' | 'failed' | null>(null);
  const [fresh, setFresh] = useState<{ pages: HomePageItem[]; next: string | null } | null>(null);
  /** What the reader shared since these pages were read, the newest first. */
  const [mine, setMine] = useState<PostPageItem[]>([]);
  const readAt = useRef(0);
  // Which pages an answer belongs to: one for pages the reader has left is let go.
  const turn = useRef(0);

  const read = useCallback((cursor: string | null) => getHomePages(client, { scope, section, kind, tag, words, sort, period, cursor }), [client, scope, section, kind, tag, words, sort, period]);

  // The post being looked at.
  const under = useRef<string | null>(null);
  const now = useRef({ pages, next, error, before });
  /** Puts the server's pages behind the post being looked at, of those the app opened on; one the server has too is its. */
  const behind = useCallback(
    (answer: HomePageItem[]): HomePageItem[] => {
      const was = now.current.pages ?? [];
      const front = was.slice(0, was.findIndex((page) => page.key === under.current) + 1);
      const newer = new Map(answer.map((page) => [page.key, page]));
      const had = new Set(front.map((page) => page.key));
      const last = front.at(-1);
      // It may have been taken down since, and its reactions are the last opening's.
      if (last && isPost(last) && !newer.has(last.key)) {
        void getEngagement(client, last.post).then((res) => {
          if (res.ok) setPages((all) => all && all.map((page) => (isPost(page) && page.key === last.key ? { ...page, post: { ...page.post, engagement: res.data.engagement } } : page)));
          else if (isGone(res.error)) setPages((all) => all && all.filter((page) => page.key !== last.key));
        });
      }
      return [...front.map((page) => newer.get(page.key) ?? page), ...answer.filter((page) => !had.has(page.key))];
    },
    [client],
  );

  // The first pages are being asked for.
  const asking = useRef(false);
  const first = useCallback(async (anew = false) => {
    const mine = ++turn.current;
    if (closed) {
      setPages([]);
      setBefore(false);
      setNext(null);
      return;
    }
    asking.current = true;
    const res = await read(null);
    if (turn.current !== mine) return;
    asking.current = false;
    if (!res.ok) {
      setError(res.error);
      const kept = whole && now.current.pages === null ? lastTime<PostPageItem[]>(NEXT, NEXT_KEPT_MS) : null;
      if (kept) {
        setPages(kept);
        setBefore(true);
      }
      return;
    }
    readAt.current = Date.now();
    setPages(now.current.before && !anew ? behind(res.data.pages) : res.data.pages);
    setBefore(false);
    setNext(res.data.next);
    if (res.data.kinds) setKinds(res.data.kinds);
    if (res.data.tags) setTags(res.data.tags);
    setMine([]);
    setFresh(null);
    setMore(null);
    setError(null);
  }, [read, closed, whole, behind]);

  // The pages left behind go before the next are drawn: for one frame longer they would pass for an answer to what is asked now.
  const [asked, setAsked] = useState(() => first);
  if (asked !== first) {
    setAsked(() => first);
    setPages(null);
    setBefore(false);
    setNext(null);
    setError(null);
  }
  useEffect(() => {
    void first();
  }, [first]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await first(true);
    setRefreshing(false);
  }, [first]);

  useNewest(now, { pages, next, error, before });
  useFocusEffect(
    useCallback(() => {
      let here = true;
      if (now.current.error && (!now.current.pages || now.current.before)) void first();
      else if (now.current.pages && !now.current.before && !closed && !words && Date.now() - readAt.current > STALE_MS) {
        const mine = turn.current;
        void read(null).then((res) => {
          if (!here || !res.ok || turn.current !== mine) return;
          readAt.current = Date.now();
          const had = new Set((now.current.pages ?? []).map((p) => p.key));
          if (res.data.pages.some((p) => isPost(p) && !had.has(p.key))) setFresh(res.data);
        });
      }
      return () => {
        here = false;
      };
    }, [first, read, closed, words]),
  );

  const showWaiting = useCallback(() => {
    if (!fresh) return;
    turn.current += 1;
    setPages(fresh.pages);
    setNext(fresh.next);
    setMine([]);
    setFresh(null);
    setMore(null);
    setError(null);
  }, [fresh]);

  const busy = useRef(false);
  const loadMore = useCallback(
    (again = false) => {
      if (now.current.before) {
        if (!again || asking.current) return;
        setError(null);
        void first();
        return;
      }
      const cursor = now.current.next;
      if (busy.current || !cursor || (more === 'failed' && !again)) return;
      busy.current = true;
      setMore('loading');
      const mine = turn.current;
      void read(cursor).then(async (page) => {
        // Where these pages stood is not known to the server any more: they go on with what is new.
        const res = !page.ok && page.error.code === 'BAD_CURSOR' ? await read(null) : page;
        busy.current = false;
        if (turn.current !== mine) return;
        if (!res.ok) {
          setError(res.error);
          setMore('failed');
          return;
        }
        setPages((was) => {
          const had = new Set((was ?? []).map((p) => p.key));
          return [...(was ?? []), ...res.data.pages.filter((p) => !had.has(p.key))];
        });
        // At once: until these pages are drawn, the page in front may ask for more again.
        now.current.next = res.data.next;
        setNext(res.data.next);
        setMore(null);
        setError(null);
      });
    },
    [read, more, first],
  );

  useBackOnline(() => loadMore(true), before ? error !== null : more === 'failed');

  const replace = useCallback((post: FeedItem) => {
    const changed = <P extends HomePageItem>(p: P): P => (isPost(p) && p.key === post.key ? { ...p, post: { ...p.post, ...post } } : p);
    setPages((was) => was && was.map(changed));
    setMine((was) => was.map(changed));
  }, []);

  // Reacted to or saved, here or on the post's own page.
  useEffect(
    () =>
      onEngaged((key, engagement) => {
        const changed = <P extends HomePageItem>(p: P): P => (isPost(p) && p.post.key === key ? { ...p, post: { ...p.post, engagement } } : p);
        setPages((was) => was && was.map(changed));
        setMine((was) => was.map(changed));
      }),
    [],
  );

  // Written anew, or somebody took their part out of it.
  useEffect(
    () =>
      onPostSaved((saved) => {
        const { key, title, excerpt, pages: many, images, imageUrl, decor, makers, tags } = asFeedItem(saved);
        const now = { title, excerpt, pages: many, images, imageUrl, decor, makers, tags, words: pageWords(saved.body, many) };
        const changed = <P extends HomePageItem>(p: P): P => (isPost(p) && p.post.key === key ? { ...p, post: { ...p.post, ...now } } : p);
        setPages((was) => was && was.map(changed));
        setMine((was) => was.map(changed));
      }),
    [],
  );

  useEffect(
    () =>
      onPostDeleted((gone) => {
        const stays = (p: HomePageItem): boolean => !isPost(p) || !samePost(p.post, gone);
        setPages((was) => was && was.filter(stays));
        setMine((was) => was.filter(stays));
      }),
    [],
  );

  const share = useEffectEvent((post: ComposerPost) => {
    // What was just shared need not hold the words that were looked for.
    if (closed || words || !user) return;
    const item: FeedItem = {
      ...asFeedItem(post),
      author: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: ownAvatarUrl(user) },
      poll: post.poll ?? null,
      quoted: post.quoted ?? null,
    };
    setMine((was) => [{ type: 'post', key: item.key, post: { ...item, words: pageWords(post.body, item.pages) } }, ...was.filter((p) => p.key !== item.key)]);
    onShared?.();
  });
  useEffect(() => onPostShared((post) => share(post)), []);

  const deleting = useDeleting();
  const quieted = useQuieted();
  const notInterested = useNotInterested();
  const own = useMemo(() => new Set(mine.map((p) => p.key)), [mine]);
  const blocked = useHiddenByBlock();
  // The same list while nothing in it changes: every drawing of Home would otherwise go through all its pages again.
  const shown = useMemo(() => {
    const heard = (id: string): boolean => !quieted(id) && !blocked.has(id);
    const stays = (p: HomePageItem): boolean => {
      if (p.type === 'day') return heard(p.day.user.id);
      return !isPost(p) || (!deleting(p.post) && (quietStays || (heard(p.post.author.id) && !notInterested.has(quietKey(p.post)))));
    };
    return pages && [...mine, ...pages.filter((p) => !own.has(p.key))].filter(stays);
  }, [pages, mine, own, deleting, quieted, blocked, notInterested, quietStays]);

  // What was looked at, told a few at a time, and whatever is left when Home is.
  const told = useRef(new Set<string>());
  const untold = useRef<string[]>([]);
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tell = useCallback(() => {
    clearTimeout(later.current);
    later.current = undefined;
    const posts = untold.current.splice(0, SEEN_AT_ONCE);
    if (posts.length > 0) void tellSeen(client, posts);
  }, [client]);
  useFocusEffect(useCallback(() => tell, [tell]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') tell();
    });
    return () => sub.remove();
  }, [tell]);

  // There were pages, and every one was a post just put away: the ones behind them come at once.
  const cleared = pages !== null && pages.length > 0 && shown?.length === 0;
  useEffect(() => {
    if (cleared && next) loadMore();
  }, [cleared, next, loadMore]);

  const list = useRef(shown);
  useNewest(list, shown);
  const still = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(still.current), []);
  const standing = useCallback(
    (index: number) => {
      clearTimeout(still.current);
      const all = list.current ?? [];
      if (all.length - 1 - index <= LEFT) loadMore();
      const page = all[index];
      // Past the last one the reader waits for more, and what they have read stays.
      if (index < all.length) under.current = page?.key ?? null;
      if (isGuest || !page || !isPost(page)) return;
      const key = seenKey(page.post);
      if (told.current.has(key)) return;
      still.current = setTimeout(() => {
        told.current.add(key);
        untold.current.push(key);
        if (untold.current.length >= TELL_AT) tell();
        else if (later.current === undefined) later.current = setTimeout(tell, TELL_AFTER_MS);
      }, SEEN_AFTER_MS);
    },
    [isGuest, loadMore, tell],
  );

  const atEnd = next ? 'more' : 'end';
  const unanswered = error ? 'failed' : 'loading';
  useForNextTime(user?.id, NEXT, () => {
    if (!whole) return null;
    const all = list.current ?? [];
    const at = Math.max(0, all.findIndex((page) => page.key === under.current));
    return forNextTime(all.slice(at).filter((page): page is PostPageItem => isPost(page) && !told.current.has(seenKey(page.post)) && !own.has(page.key)));
  });

  return { pages: shown, cleared, kinds, tags, error, refreshing, more: before ? unanswered : (more ?? atEnd), waiting: fresh !== null, showWaiting, refresh, loadMore, replace, standing };
}
