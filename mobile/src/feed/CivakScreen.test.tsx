// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation, refocus } from '../play/testing/navigation';
import { UnreadProvider } from '../messages/unread';
import { CivakScreen } from './CivakScreen';
import { TODAY_PATH, todayView } from '../daily/testing/today';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  // an adult unless a test says otherwise, whose wall opens on For you
  testAuth.user = { ...signedIn, knownAdult: true };
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  localStorage.clear();
  vi.restoreAllMocks();
});

/** One post on the wall, by the letter a test reads it as. */
const post = (id: string) => ({
  key: `library:${id}`,
  targetType: 'library',
  id,
  kind: 'poem',
  title: `Post ${id}`,
  excerpt: 'Şev e…',
  imageUrl: null,
  images: [],
  href: `/library/${id}`,
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 },
});

/** The plain wall’s first page, as the screen asks for it for an adult, and for anyone not known to be one. */
const FIRST = '/feed?section=all&sort=foryou&limit=8';
const NEWEST = '/feed?section=all&sort=newest&limit=8';

function open({
  first = FIRST,
  unread = 0,
  items = [] as unknown[],
  next = null as string | null,
  olderFrom = null as number | null,
  extra = {} as Record<string, ReturnType<typeof ok>>,
  props = {} as React.ComponentProps<typeof CivakScreen>,
} = {}) {
  const client = fakeClient({
    [`GET ${first}`]: ok({ items, next, olderFrom }),
    ...extra,
    'GET /chat/conversations': ok({ conversations: [] }),
    'GET /me/groups/unread': ok({ unread: [] }),
    'GET /friends/requests': ok({ requests: [] }),
    'GET /me/notifications/unread-count': ok({ count: unread }),
    'GET /me/social': ok({ unread: { gifts: 0 } }),
    'GET /me/gifts/unseen': ok({ unseen: 0 }),
  });
  testAuth.client = client;
  renderWithProviders(
    <UnreadProvider>
      <CivakScreen {...props} />
    </UnreadProvider>,
  );
  return client;
}

describe('Home', () => {
  /* Notifications are Activity on Messages: Home's corner keeps search alone. */
  it('keeps search alone in its corner, with no bell', async () => {
    open({ unread: 2 });
    fireEvent.click(await screen.findByRole('button', { name: 'Search' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
    expect(screen.queryByRole('button', { name: /^Notifications/ })).toBeNull();
  });

  /* Laid out as the website's Home: the page's name and line, the day's slim row, then the wall. */
  it('leads with its name and line, then the day over the wall, as the website does', async () => {
    open({ extra: { [TODAY_PATH]: ok(todayView()), 'GET /me/quests': ok({ date: '2026-11-18', monthDone: 0, waiting: [], quests: [] }) } });
    expect(screen.getByRole('heading', { name: 'Community' })).toBeTruthy();
    expect(screen.getByText('Stories, poems and pictures from everyone.')).toBeTruthy();
    // Nothing learned yet, ever: the day is only the first lesson's card.
    const card = await screen.findByTestId('first-lesson');
    expect(within(card).getByText('Your first Kurdish lesson')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Start lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  /* The old Library and Memes pages are Home's two halves now: a link or the menu opens the wall on one. */
  it('opens on the half of the wall a link or the menu asks for, once', async () => {
    const shown = vi.fn();
    const client = open({
      extra: { 'GET /feed?section=gotin&kind=cirok&sort=foryou&limit=8': ok({ items: [post('s1')] }) },
      props: { section: 'gotin', kind: 'cirok', onFilterShown: shown },
    });
    expect(await screen.findByText('Post s1')).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Writing · Story/ })).toBeTruthy();
    expect(client.calls.filter((c) => c.path.startsWith('/feed?section=gotin&kind=cirok'))).toHaveLength(1);
  });

  /* The + in the middle of the tab bar is the one way to write, so the header does not offer a second. */
  it('starts writing from the “What’s new?” row at the top of the wall, with no second way in its header', async () => {
    open();
    await screen.findByTestId('civak-list');
    const ways = screen.getAllByRole('button', { name: 'Post something' });
    expect(ways.map((way) => way.getAttribute('data-testid'))).toEqual(['whats-new']);
    fireEvent.click(ways[0]!);
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', { start: 'write', prompt: 'whatsNew.p1' });
  });

  /* A new reader's wall is empty because they follow nobody and have written nothing: it offers both, finding people first. */
  it('greets a new reader with two next steps: find people, or write something', async () => {
    open({ items: [] });
    expect(await screen.findByText('Welcome to Hevalo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Find people to learn with' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
    fireEvent.click(screen.getByRole('button', { name: 'Write your first post' }));
    fireEvent.click(within(await screen.findByTestId('post-chooser')).getByRole('button', { name: 'Choose photos' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('Compose', { pickPictures: true }));
  });

  it('narrows the wall from the sort and filter sheet, only on Show posts, and goes back to everything from the ✕', async () => {
    const client = open({ items: [post('a')], extra: { 'GET /feed?section=dimen&kind=mim&sort=foryou&limit=8': ok({ items: [post('m1')] }) } });
    // No row of choices on the wall itself: one quiet chip over the first post opens them.
    expect(screen.queryByRole('button', { name: 'Writing' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Sort and filter' }));
    const show = screen.getByRole('radiogroup', { name: 'Show' });
    expect(show.querySelector('[aria-checked="true"]')?.textContent).toBe('Everything');
    fireEvent.click(screen.getByRole('radio', { name: 'Meme' }));
    // A choice is a draft until it is shown: nothing is asked for yet.
    expect(client.calls.some((c) => c.path.includes('kind=mim'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Show posts' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/feed?section=dimen&kind=mim&sort=foryou&limit=8')).toBe(true));
    // A chip under the faces says what is shown, in place of the way in.
    expect(screen.queryByRole('button', { name: 'Sort and filter' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pictures · Meme' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sort and filter' })).toBeTruthy());
    expect(screen.queryByText('Pictures · Meme')).toBeNull();
  });

  it('sorts by the most popular this week, says so in a chip, and goes back to For you from its ✕', async () => {
    const client = open({ items: [post('a')], extra: { 'GET /feed?section=all&sort=popular&period=week&limit=8': ok({ items: [post('b')] }) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Sort and filter' }));
    // A range is only offered for an order that ranks.
    expect(screen.queryByRole('radiogroup', { name: 'From' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Most popular, Hearts, reposts and comments' }));
    fireEvent.click(screen.getByRole('radio', { name: 'This week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show posts' }));
    expect(await screen.findByText('Post b')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/feed?section=all&sort=popular&period=week&limit=8')).toBe(true);
    expect(screen.getByRole('button', { name: 'Most popular · This week' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to For you' }));
    expect(await screen.findByText('Post a')).toBeTruthy();
    expect(screen.queryByText('Most popular · This week')).toBeNull();
  });

  /* Returning to Home (from a post, a profile or another tab) keeps the posts, and the reload is quiet. */
  it('keeps the posts on the screen when it is come back to, and brings them up to date quietly', async () => {
    const liked = { ...post('a'), engagement: { ...post('a').engagement, liked: true, likes: 3 } };
    let reads = 0;
    const client = open({
      extra: {
        // The first read, then what a later one finds: a like on the post shown, and a post that is new.
        [`GET ${FIRST}`]: (() => ok({ items: reads++ === 0 ? [post('a')] : [post('n'), liked] })) as never,
      },
    });
    expect(await screen.findByText('Post a')).toBeTruthy();
    act(() => refocus());
    // No skeleton, and the post never leaves the screen while the wall is asked for again.
    expect(screen.queryByTestId('skeleton')).toBeNull();
    expect(screen.getByText('Post a')).toBeTruthy();
    await waitFor(() => expect(client.calls.filter((c) => c.path === FIRST)).toHaveLength(2));
    // The wall was at its top, so the new post is on it, and the shown one has its new count.
    expect(await screen.findByText('Post n')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unlike (3)' })).toBeTruthy();
  });

  it('offers new posts that came while the wall was read further down, and goes up to them on a tap', async () => {
    const page = Array.from({ length: 8 }, (_, i) => post(`p${i}`));
    let reads = 0;
    open({
      extra: {
        // A full page each time, the second with a post that is new.
        [`GET ${FIRST}`]: (() => ok({ items: reads++ === 0 ? page : [post('n'), ...page.slice(0, 7)], next: 'more' })) as never,
      },
    });
    expect(await screen.findByText('Post p0')).toBeTruthy();
    const list = screen.getByTestId('civak-list');
    list.scrollTop = 900;
    fireEvent.scroll(list);
    act(() => refocus());
    // Not slipped in above what is being read: a pill says it is there.
    const pill = await screen.findByRole('button', { name: 'New posts' });
    expect(screen.queryByText('Post n')).toBeNull();
    fireEvent.click(pill);
    expect(await screen.findByText('Post n')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New posts' })).toBeNull());
  });

  it('says nothing when a quiet read fails: what was shown stays', async () => {
    let reads = 0;
    open({
      extra: {
        [`GET ${FIRST}`]: (() => (reads++ === 0 ? ok({ items: [post('a')] }) : fail({ kind: 'network', message: 'offline' }))) as never,
      },
    });
    expect(await screen.findByText('Post a')).toBeTruthy();
    act(() => refocus());
    await waitFor(() => expect(reads).toBe(2));
    expect(screen.getByText('Post a')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('goes back to its skeleton only for another way of reading the wall', async () => {
    let answer: (() => void) | null = null;
    open({
      items: [post('a')],
      extra: {
        'GET /feed?section=dimen&kind=mim&sort=foryou&limit=8': (() => new Promise((resolve) => (answer = () => resolve(ok({ items: [post('m1')] }))))) as never,
      },
    });
    expect(await screen.findByText('Post a')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Meme' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show posts' }));
    // The posts of the wall before say nothing about this one: grey until it answers.
    await waitFor(() => expect(screen.queryByText('Post a')).toBeNull());
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    await act(async () => answer?.());
    expect(await screen.findByText('Post m1')).toBeTruthy();
  });

  it('leaves the wall as it was when the sheet is closed another way, and Reset puts the choices back', async () => {
    const client = open({ items: [post('a')] });
    fireEvent.click(await screen.findByRole('button', { name: 'Sort and filter' }));
    const disabled = () => screen.getByRole('button', { name: 'Reset' }).getAttribute('aria-disabled') === 'true';
    expect(disabled()).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Oldest' }));
    expect(disabled()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('radiogroup', { name: 'Sort by' }).querySelector('[aria-checked="true"]')?.textContent).toContain('For you');
    fireEvent.click(screen.getByRole('radio', { name: 'Oldest' }));
    fireEvent.click(within(screen.getByTestId('feed-filter-sheet')).getByRole('button', { name: 'Close' }));
    // Closed without Show posts: the wall was not reloaded, and reopening the sheet starts from it.
    expect(client.calls.some((c) => c.path.includes('sort=oldest'))).toBe(false);
    expect(screen.getByRole('button', { name: 'Sort and filter' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    await waitFor(() =>
      expect(screen.getByRole('radiogroup', { name: 'Sort by' }).querySelector('[aria-checked="true"]')?.textContent).toContain('For you'),
    );
  });
});

describe('the wall’s far end', () => {
  /** Scrolls the wall to its bottom, as a thumb would, so it asks for the next page. */
  function toBottom(): void {
    const list = screen.getByTestId('civak-list');
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 4000 });
    Object.defineProperty(list, 'clientHeight', { configurable: true, value: 800 });
    Object.defineProperty(list, 'offsetHeight', { configurable: true, value: 800 });
    list.scrollTop = 3200;
    fireEvent.scroll(list);
  }

  it('says when the next page did not come, and brings it on Try again', async () => {
    const page = Array.from({ length: 8 }, (_, i) => post(`p${i}`));
    let tries = 0;
    const client = open({
      items: page,
      next: 'p8',
      extra: {
        'GET /feed?section=all&sort=foryou&limit=10&cursor=p8': (() =>
          tries++ === 0 ? fail({ kind: 'network', message: 'offline' }) : ok({ items: [post('last')], next: null })) as never,
      },
    });
    await screen.findByText('Post p0');
    // A finger keeps scrolling until the list has drawn its end.
    await waitFor(() => {
      toBottom();
      expect(screen.getByText('Couldn’t load more.')).toBeTruthy();
    });
    // Not asked for again by itself as the list settles.
    toBottom();
    expect(client.calls.filter((c) => c.path.endsWith('cursor=p8'))).toHaveLength(1);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Post last')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load more.')).toBeNull();
    // The server said that was the end of the wall, and it says so.
    expect(screen.getByText('You’re all caught up.')).toBeTruthy();
  });
});

describe('For you', () => {
  it('opens on For you, and offers the other orders in the sheet', async () => {
    const client = open({ items: [post('a')] });
    expect(await screen.findByText('Post a')).toBeTruthy();
    expect(client.calls.some((c) => c.path === FIRST)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    const sortBy = screen.getByRole('radiogroup', { name: 'Sort by' });
    expect(sortBy.querySelector('[aria-checked="true"]')?.textContent).toContain('For you');
    expect(within(sortBy).getByRole('radio', { name: 'For you, Recent posts, lifted by hearts, comments and friends' })).toBeTruthy();
    // For you looks back over the last days on its own, so there is no range to choose.
    expect(screen.queryByRole('radiogroup', { name: 'From' })).toBeNull();
  });

  it('draws the caught-up line once, above the first older post', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true };
    open({ items: [post('a'), post('b'), post('c')], olderFrom: 2 });
    expect(await screen.findByText('Post c')).toBeTruthy();
    const lines = screen.getAllByTestId('feed-caught-up');
    expect(lines).toHaveLength(1);
    expect(within(lines[0]!).getByText('You’re all caught up')).toBeTruthy();
    expect(within(lines[0]!).getByText('You’ve seen the latest posts. Older ones follow below.')).toBeTruthy();
    // It comes after the last recent post and before the first older one.
    const order = (text: string) => screen.getByText(text);
    expect(order('Post b').compareDocumentPosition(lines[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lines[0]!.compareDocumentPosition(order('Post c')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('offers an adult who has not learned today the lesson there', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true };
    open({ items: [post('a'), post('b'), post('c')], olderFrom: 2, extra: { [TODAY_PATH]: ok(todayView()) } });
    const line = await screen.findByTestId('feed-caught-up');
    await waitFor(() => expect(within(line).getByText('Older posts follow below. Today’s lesson is still waiting.')).toBeTruthy());
    fireEvent.click(within(line).getByRole('button', { name: 'Continue' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    expect(screen.getByText('Post c')).toBeTruthy();
  });

  it('opens newest first for anyone not known to be an adult, with For you theirs to choose', async () => {
    testAuth.user = { ...signedIn, knownAdult: false };
    const client = open({ first: NEWEST, items: [post('a')], extra: { [`GET ${FIRST}`]: ok({ items: [post('f')] }) } });
    expect(await screen.findByText('Post a')).toBeTruthy();
    expect(client.calls.some((c) => c.path === FIRST)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    const sortBy = screen.getByRole('radiogroup', { name: 'Sort by' });
    expect(sortBy.querySelector('[aria-checked="true"]')?.textContent).toContain('Newest');
    fireEvent.click(within(sortBy).getByRole('radio', { name: /^For you/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Show posts' }));
    expect(await screen.findByText('Post f')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Newest' }));
    expect(await screen.findByText('Post a')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to Newest' })).toBeNull();
  });

  it('stops a young learner’s wall there, with the older posts one press away', async () => {
    testAuth.user = { ...signedIn, knownAdult: false };
    open({ first: NEWEST, items: [post('a'), post('b'), post('c')], olderFrom: 2 });
    const line = await screen.findByTestId('feed-caught-up');
    expect(within(line).getByText('That’s everything new. Time for a break.')).toBeTruthy();
    expect(screen.queryByText('Post c')).toBeNull();
    fireEvent.click(within(line).getByRole('button', { name: 'Show older posts' }));
    expect(await screen.findByText('Post c')).toBeTruthy();
    // The line stays where the new posts end, now with nothing to press.
    const lines = screen.getAllByTestId('feed-caught-up');
    expect(lines).toHaveLength(1);
    expect(within(lines[0]!).queryByRole('button')).toBeNull();
  });

  it('draws no line when nothing recent was ranked, or in another order', async () => {
    open({ items: [post('a'), post('b')], olderFrom: 0 });
    expect(await screen.findByText('Post b')).toBeTruthy();
    expect(screen.queryByTestId('feed-caught-up')).toBeNull();
  });
});


describe('a country’s rule on the wall', () => {
  const ALL = ['chat', 'letters', 'posts', 'games', 'friends'] as const;

  it('shows no posts where the wall is closed at this age, and asks for none', async () => {
    const social = { country: 'TR', subdivision: null, opensAt: 15, closes: [...ALL], parentOpens: false, feedEnds: false };
    testAuth.user = { ...signedIn, knownAdult: false, here: { country: 'TR', subdivision: null, signupAge: 13, childProfileUntil: 13, social } };
    const client = open({ first: NEWEST, items: [post('a')] });
    const wall = await screen.findByTestId('here-wall-posts');
    expect(within(wall).getByText('Where you are, this part of Hevalo opens at 15.')).toBeTruthy();
    expect(screen.queryByText('Post a')).toBeNull();
    expect(client.calls.some((c) => c.path.startsWith('/feed'))).toBe(false);
  });

  it('keeps the wall newest first with an end where the law asks for one, and offers no other order', async () => {
    const social = { country: 'AU', subdivision: null, opensAt: 16, closes: ['letters' as const], parentOpens: false, feedEnds: true };
    testAuth.user = { ...signedIn, knownAdult: false, here: { country: 'AU', subdivision: null, signupAge: 13, childProfileUntil: 13, social } };
    const client = open({ first: NEWEST, items: [post('a'), post('b')] });
    expect(await screen.findByText('Post b')).toBeTruthy();
    expect(client.calls.some((c) => c.path === FIRST)).toBe(false);
    // The wall ends where its days do, with nothing older behind a press.
    const line = screen.getByTestId('feed-caught-up');
    expect(within(line).queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    expect(screen.queryByRole('radiogroup', { name: 'Sort by' })).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'From' })).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeTruthy();
  });
});
