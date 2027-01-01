// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ComposerPost } from '../composer/api';
import { hideDeleting, postDeleted, unhideDeleting } from '../composer/postDeleted';
import { postShared } from '../composer/postSaved';
import { TODAY_PATH, todayView } from '../daily/testing/today';
import { navigation, refocus } from '../play/testing/navigation';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, ok, testAuth } from '../reports/testing/auth';
import { chooseWay, waysOpen } from '../testing/postSheet';
import { choosePetal, openMore } from '../testing/wheel';
import { watchNotices } from '../testing/notices';
import { onSnack, type Snack } from '../theme/snack';
import { en } from '../i18n/catalogues/en';
import { FIRST, FOLLOWING, learn, nextAfter, openHome, post, rest, SIZE, todayIs, turnTo } from './testing/home';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  // an adult unless a test says otherwise, whose Home is set in order for them
  testAuth.user = { ...signedIn, id: 'me', knownAdult: true };
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const gets = (client: ReturnType<typeof openHome>, path: string) => client.calls.filter((c) => c.method === 'GET' && c.path === path).length;
/** Opens the sort and filter sheet, as a tap on the chosen side's name does. */
async function openFilter(): Promise<void> {
  await screen.findByRole('tab', { selected: true });
  fireEvent.click(screen.getByRole('tab', { selected: true }));
}
/** Chooses `radio` in the sort and filter sheet and shows the posts. */
async function narrowTo(radio: string | RegExp): Promise<void> {
  await openFilter();
  fireEvent.click(screen.getByRole('radio', { name: radio }));
  showPosts();
}
/** The sheet's own button: the arrow under today is named the same. */
const showPosts = () => fireEvent.click(within(screen.getByTestId('feed-filter-sheet')).getByRole('button', { name: 'Show posts' }));

describe('Home', () => {
  it('stands on what the reader just shared, in front of the others, until the posts are read again', async () => {
    openHome([post('a'), post('b')]);
    expect(await screen.findByText('Words a')).toBeTruthy();
    const list = screen.getByTestId('civak-list') as HTMLElement & { scrollTo: (to: { y: number }) => void };
    const scroll = vi.spyOn(list, 'scrollTo').mockImplementation(() => undefined);
    const mine: ComposerPost = { id: 'mine', authorId: 'me', type: 'gotin', title: null, body: 'Silav ji min', status: 'published', media: [], meme: false, sourceCredit: null, updatedAt: '2026-12-24T10:00:00Z' };
    act(() => postShared(mine));
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ y: 800 }));
    turnTo(1);
    const pages = screen.getAllByTestId('post-page');
    // Laid on a typewriter's paper, whose words are drawn in ink and said by their label.
    expect(within(pages[0]!).getByLabelText('Silav ji min')).toBeTruthy();
    expect(pages[1]!.textContent).toContain('Words a');
    act(() => postDeleted({ targetType: 'library', id: 'mine' }));
    expect(screen.queryByLabelText('Silav ji min')).toBeNull();
  });

  it('opens on today, with the posts one tap or one swipe further', async () => {
    openHome([post('a')], { [TODAY_PATH]: ok(todayView()), 'GET /me/quests': ok({ date: '2026-11-18', monthDone: 0, waiting: [], quests: [] }) });
    const today = screen.getByTestId('today-page');
    // Nothing learned yet, ever: the day is only the first lesson's card.
    const card = await within(today).findByTestId('first-lesson');
    fireEvent.click(within(card).getByRole('button', { name: 'Start lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    expect(await screen.findByText('Words a')).toBeTruthy();
    const list = screen.getByTestId('civak-list') as HTMLElement & { scrollTo: (to: { y: number }) => void };
    const scroll = vi.spyOn(list, 'scrollTo').mockImplementation(() => undefined);
    fireEvent.click(screen.getByTestId('today-page-posts'));
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ y: 800 }));
  });

  it('shows that a page is on its way while the day itself is still being read, never an empty page', async () => {
    const never = (): Promise<never> => new Promise(() => undefined);
    openHome([post('a')], { [TODAY_PATH]: never });
    const today = screen.getByTestId('today-page');
    expect(within(today).getByTestId('page-skeleton')).toBeTruthy();
    expect(within(today).queryByTestId('today-page-posts')).toBeNull();
  });

  it('says that new posts wait at the head of the post under today, clear of the friends’ days', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    openHome([post('a')], { [`GET ${FIRST}`]: () => ok({ pages: reads++ === 0 ? [post('a')] : [post('n'), post('a')], next: null }) }, { top: 220 });
    expect(await within(screen.getByTestId('today-page')).findByText('Words a')).toBeTruthy();
    const at = (): number => Number.parseFloat(getComputedStyle(screen.getByTestId('home-new-posts')).top);
    const over = at();
    act(() => void vi.setSystemTime(Date.now() + 11 * 60_000));
    act(() => refocus());
    expect(await screen.findByTestId('new-posts')).toBeTruthy();
    act(() => turnTo(1));
    expect(over - at()).toBe(220);
  });

  it('sets the first post under today where there is room, and the next one a swipe further', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const client = openHome([post('a'), post('b')], {}, { top: 220 });
    const today = screen.getByTestId('today-page');
    expect(await within(today).findByText('Words a')).toBeTruthy();
    expect(within(today).queryByTestId('today-page-posts')).toBeNull();
    // It has stood on the screen, so it counts as seen.
    act(() => void vi.advanceTimersByTime(1200));
    act(() => turnTo(1));
    const next = screen.getAllByTestId('post-page').filter((page) => !today.contains(page));
    expect(next.map((page) => page.textContent)).toEqual([expect.stringContaining('Words b')]);
    act(() => refocus());
    expect(client.calls.find((c) => c.path === '/home/seen')?.body).toEqual({ posts: ['library:a'] });
  });

  it('opens on one post and builds the next one right after, so that nobody waits for a page they do not see', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openHome(['a', 'b', 'c', 'd'].map((id) => post(id)), {}, { top: 220, wait: 450 });
    expect(await screen.findByText('Words a')).toBeTruthy();
    expect(screen.queryByText('Words b')).toBeNull();
    act(() => void vi.advanceTimersByTime(600));
    expect(screen.getByText('Words b')).toBeTruthy();
  });

  it('builds the pages further on once a turn is over, never while the finger moves', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openHome(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => post(id)), {}, { wait: 450 });
    expect(await screen.findByText('Words a')).toBeTruthy();
    act(() => turnTo(1));
    act(() => void vi.advanceTimersByTime(3000));
    const built = (): string[] => screen.getAllByTestId('post-page').map((page) => /Words (.)/.exec(page.textContent ?? '')?.[1] ?? '');
    const before = built();
    expect(before).toContain('c');
    // As a finger and the page's own glide do it, slowing down towards the end.
    const list = screen.getByTestId('civak-list');
    for (const part of [0.3, 0.6, 0.8, 0.92, 1]) {
      act(() => void vi.advanceTimersByTime(60));
      list.scrollTop = SIZE.height * (1 + part);
      fireEvent.scroll(list);
    }
    expect(built()).toEqual(before);
    act(() => void vi.advanceTimersByTime(600));
    expect(built().length).toBeGreaterThan(before.length);
  });

  it('keeps the pages where they are for somebody further on, whatever today becomes meanwhile', async () => {
    openHome([post('a'), post('b')], {}, { top: 220 });
    const today = screen.getByTestId('today-page');
    await within(today).findByText('Words a');
    act(() => turnTo(1));
    todayIs(700);
    expect(within(today).getByText('Words a')).toBeTruthy();
    act(() => turnTo(0));
    await waitFor(() => expect(within(today).queryByText('Words a')).toBeNull());
    expect(within(today).getByTestId('today-page-posts')).toBeTruthy();
  });

  it('stands on what was just shared under today too', async () => {
    openHome([post('a'), post('b')], {}, { top: 220 });
    const today = screen.getByTestId('today-page');
    await within(today).findByText('Words a');
    const list = screen.getByTestId('civak-list') as HTMLElement & { scrollTo: (to: { y: number }) => void };
    const scroll = vi.spyOn(list, 'scrollTo').mockImplementation(() => undefined);
    act(() => postShared({ id: 'mine', authorId: 'me', type: 'gotin', title: null, body: 'Silav ji min', status: 'published', media: [], meme: false, sourceCredit: null, updatedAt: '2026-12-24T10:00:00Z' }));
    expect(within(today).getByLabelText('Silav ji min')).toBeTruthy();
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ y: 0 }));
  });

  it('keeps today below its header, and draws a line there once something is above it', async () => {
    openHome([post('a')]);
    const scroll = screen.getByTestId('today-page-scroll');
    expect(parseFloat(getComputedStyle(scroll).marginTop)).toBeGreaterThan(0);
    expect(screen.queryByTestId('today-page-line')).toBeNull();
    scroll.scrollTop = 40;
    fireEvent.scroll(scroll);
    expect(await screen.findByTestId('today-page-line')).toBeTruthy();
  });

  it('opens the page where everything new begins from the “+”, and search from its corner', () => {
    openHome([post('a')]);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
    fireEvent.click(screen.getByTestId('home-plus'));
    expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { post: true });
  });

  it('names Community, Following and For You in that order, opens on the last, and says so when nobody followed has anything new', async () => {
    const client = openHome([post('a')], { [`GET ${FOLLOWING}`]: ok({ pages: [rest('seen')], next: null }) });
    expect(await screen.findByText('Words a')).toBeTruthy();
    expect(screen.getByRole('tab', { name: en['feed.sort.foryou'] }).getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByTestId('home-header')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([en['page.community'], en['page.following'], en['feed.sort.foryou']]);
    fireEvent.click(screen.getByRole('tab', { name: en['page.following'] }));
    expect(await screen.findByText(en['page.following.empty'])).toBeTruthy();
    expect(screen.queryByText('Words a')).toBeNull();
    expect(gets(client, FOLLOWING)).toBe(1);
  });

  it('hides the header on the way on, and brings it back on the way back', async () => {
    openHome(['a', 'b', 'c', 'd'].map((id) => post(id)));
    await screen.findByText('Words a');
    const hidden = () => screen.getByTestId('home-header').style.opacity === '0';
    expect(hidden()).toBe(false);
    act(() => turnTo(1));
    act(() => turnTo(2));
    expect(hidden()).toBe(true);
    act(() => turnTo(1));
    expect(hidden()).toBe(false);
  });

  it('keeps the header over the first post of the side just chosen in it, until the way on', async () => {
    openHome([post('a')], { [`GET ${FOLLOWING}`]: ok({ pages: ['f', 'g', 'h'].map((id) => post(id)), next: null }) });
    await screen.findByText('Words a');
    const list = screen.getByTestId('civak-list') as HTMLElement & { scrollTo: (to: { y: number }) => void };
    vi.spyOn(list, 'scrollTo').mockImplementation(({ y }) => {
      list.scrollTop = y;
      // Word of a scroll comes after it, as on a phone.
      setTimeout(() => void fireEvent.scroll(list));
    });
    const hidden = () => screen.getByTestId('home-header').style.opacity === '0';
    fireEvent.click(screen.getByRole('tab', { name: en['page.following'] }));
    expect(await screen.findByText('Words f')).toBeTruthy();
    // A list tells of a scroll at most every 16 ms.
    await act(async () => void (await new Promise((later) => setTimeout(later, 40))));
    expect(list.scrollTop).toBe(SIZE.height);
    expect(hidden()).toBe(false);
    act(() => turnTo(2));
    expect(hidden()).toBe(true);
  });

  it('opens on the half of the wall a link or the menu asks for, once', async () => {
    const shown = vi.fn();
    const path = '/home?scope=all&section=gotin';
    const client = openHome([], { [`GET ${path}`]: ok({ pages: [post('s1')], next: null }) }, { props: { section: 'gotin', onFilterShown: shown } });
    expect(await screen.findByLabelText('Words s1')).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('home-narrowed').textContent).toContain('Writing');
    expect(gets(client, path)).toBe(1);
  });

  it('narrows to one kind only on Show posts, names it in the header, and goes back to everything from there', async () => {
    const path = '/home?scope=all&section=dimen&kind=mim';
    const client = openHome([post('a')], { [`GET ${path}`]: ok({ pages: [post('m1')], next: null }) });
    await openFilter();
    fireEvent.click(screen.getByRole('radio', { name: 'Meme' }));
    // A choice is a draft until it is shown: nothing is asked for yet.
    expect(gets(client, path)).toBe(0);
    showPosts();
    expect(await screen.findByText('Words m1')).toBeTruthy();
    // Its name opens the choices again, and the cross goes back to everything.
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter: Pictures · Meme' }));
    expect(screen.getByRole('radio', { name: 'Meme' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(screen.getByTestId('feed-filter-sheet')).getByRole('button', { name: 'Close' }));
    fireEvent.click(within(screen.getByTestId('home-header')).getByRole('button', { name: 'Show everything' }));
    expect(await screen.findByText('Words a')).toBeTruthy();
    expect(screen.getByRole('tab', { name: en['feed.sort.foryou'] })).toBeTruthy();
  });

  it('sorts by the most popular this week, and names the order in the header', async () => {
    openHome([post('a')], { 'GET /home?scope=all&section=all&sort=popular&period=week': ok({ pages: [post('b')], next: null }) });
    await openFilter();
    // A range is only offered for an order that ranks.
    expect(screen.queryByRole('radiogroup', { name: 'From' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Most popular, Reactions and comments' }));
    fireEvent.click(screen.getByRole('radio', { name: 'This week' }));
    showPosts();
    expect(await screen.findByText('Words b')).toBeTruthy();
    expect(screen.getByTestId('home-narrowed').textContent).toBe('Most popular · This week');
  });

  it('leaves Home as it was when the sheet is closed another way, and Reset puts the choices back', async () => {
    const client = openHome([post('a')]);
    await openFilter();
    const disabled = () => screen.getByRole('button', { name: 'Reset' }).getAttribute('aria-disabled') === 'true';
    expect(disabled()).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Oldest' }));
    expect(disabled()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    const order = () => screen.getByRole('radiogroup', { name: 'Sort by' }).querySelector('[aria-checked="true"]')?.textContent;
    expect(order()).toContain(en['feed.sort.foryou']);
    fireEvent.click(screen.getByRole('radio', { name: 'Oldest' }));
    fireEvent.click(within(screen.getByTestId('feed-filter-sheet')).getByRole('button', { name: 'Close' }));
    expect(client.calls.some((c) => c.path.includes('sort=oldest'))).toBe(false);
    await openFilter();
    await waitFor(() => expect(order()).toContain(en['feed.sort.foryou']));
  });

  it('says calmly when the posts cannot be read, and reads them on Try again', async () => {
    let tries = 0;
    openHome(null, { [`GET ${FIRST}`]: () => (tries++ === 0 ? fail({ kind: 'network', message: 'offline' }) : ok({ pages: [post('a')], next: null })) });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Words a')).toBeTruthy();
  });

  it('offers a way back to everything when nothing of a kind is there', async () => {
    openHome([post('a')], { 'GET /home?scope=all&section=dimen&kind=mim': ok({ pages: [], next: null }) });
    await narrowTo('Meme');
    expect(await screen.findByText('Nothing found')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('civak-list')).getByRole('button', { name: 'Show everything' }));
    expect(await screen.findByText('Words a')).toBeTruthy();
  });
});

describe('Home’s pages', () => {
  it('sets a page from Hevalo between the posts: a proverb opens its own page, a riddle answers behind a tap', async () => {
    const proverb = learn({ type: 'proverb', slug: 'p1', dialect: 'kmr', text: 'Av bi av dibe', translations: { en: { translation: 'Water becomes water', meaning: 'Small things add up' } } });
    const riddle = learn({ type: 'riddle', slug: 'r1', dialect: 'kmr', question: 'Ew çi ye?', answer: 'Hingiv', translations: { en: { question: 'What is it?', answer: 'Honey' } } });
    const client = openHome([proverb, riddle], { 'POST /riddles/r1/reveal': ok({ answer: {} }) });
    expect(await screen.findByText('Water becomes water')).toBeTruthy();
    fireEvent.click(screen.getByTestId('learn-page-open'));
    expect(navigation.navigate).toHaveBeenCalledWith('Proverb', { slug: 'p1' });
    act(() => turnTo(2));
    expect(await screen.findByText('What is it?')).toBeTruthy();
    expect(screen.queryByText('Honey')).toBeNull();
    fireEvent.click(screen.getByTestId('learn-page-answer'));
    expect(screen.getByText('Hingiv')).toBeTruthy();
    expect(screen.getByText('Honey')).toBeTruthy();
    // Asked for here as on its own page, so it can no longer be guessed for XP there.
    expect(client.calls.some((c) => c.method === 'POST' && c.path === '/riddles/r1/reveal')).toBe(true);
  });

  it('ends with a rest, where a grown-up who has not learned today is offered the lesson', async () => {
    openHome([post('a'), rest('seen')], { [TODAY_PATH]: ok(todayView({ streak: { daysLearned: 3 } })) });
    await screen.findByText('Words a');
    act(() => turnTo(1));
    const end = await screen.findByTestId('rest-page-seen');
    expect(within(end).getByText('You’re all caught up')).toBeTruthy();
    fireEvent.click(await within(end).findByTestId('rest-page-lesson'));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('only wishes a younger reader a break there, with nothing to press', async () => {
    testAuth.user = { ...signedIn, knownAdult: false };
    openHome([post('a'), rest('seen')], { [TODAY_PATH]: ok(todayView({ streak: { daysLearned: 3 } })) });
    await screen.findByText('Words a');
    act(() => turnTo(1));
    const end = await screen.findByTestId('rest-page-seen');
    expect(within(end).getByText('You’re all caught up')).toBeTruthy();
    expect(within(end).queryByRole('button')).toBeNull();
  });

  it('tells which posts stood still on the screen, once each, as Home is left', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const client = openHome([post('a'), post('b'), post('c')]);
    await screen.findByText('Words a');
    act(() => turnTo(1));
    act(() => void vi.advanceTimersByTime(1200));
    // Only passed on the way to the third.
    act(() => turnTo(2));
    act(() => void vi.advanceTimersByTime(200));
    act(() => turnTo(3));
    act(() => void vi.advanceTimersByTime(1200));
    act(() => turnTo(1));
    act(() => void vi.advanceTimersByTime(1200));
    const told = () => client.calls.filter((c) => c.path === '/home/seen').map((c) => c.body);
    expect(told()).toEqual([]);
    act(() => refocus());
    expect(told()).toEqual([{ posts: ['library:a', 'library:c'] }]);
  });

  it('asks for no more than it opens with until somebody reads on', async () => {
    const client = openHome(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => post(id)),
      { [`GET ${nextAfter('n1')}`]: ok({ pages: [post('g')], next: null }) },
      { next: 'n1' },
    );
    expect(await screen.findByText('Words a')).toBeTruthy();
    // Today stands above the first post.
    act(() => turnTo(1));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(gets(client, nextAfter('n1'))).toBe(0);
    act(() => turnTo(2));
    await waitFor(() => expect(gets(client, nextAfter('n1'))).toBe(1));
  });

  it('asks for the next pages before the last is reached, and never shows a post twice', async () => {
    const client = openHome(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => post(id)),
      { [`GET ${nextAfter('n1')}`]: ok({ pages: [post('f'), post('g'), rest('seen')], next: null }) },
      { next: 'n1' },
    );
    await screen.findByText('Words a');
    act(() => turnTo(2));
    await waitFor(() => expect(gets(client, nextAfter('n1'))).toBe(1));
    act(() => turnTo(6));
    act(() => turnTo(7));
    expect(await screen.findByText('Words g')).toBeTruthy();
    expect(screen.getAllByText('Words f')).toHaveLength(1);
  });

  it('says when the next pages did not come, and brings them on Try again', async () => {
    let tries = 0;
    const client = openHome([post('a'), post('b')], { [`GET ${nextAfter('n1')}`]: () => (tries++ === 0 ? fail({ kind: 'network', message: 'offline' }) : ok({ pages: [post('c')], next: null })) }, { next: 'n1' });
    await screen.findByText('Words a');
    act(() => turnTo(2));
    // A page of its own after the last one, clear of the tab bar.
    const foot = await screen.findByTestId('civak-foot');
    expect(foot.style.height).toBe(`${SIZE.height}px`);
    expect(within(foot).getByText('You’re offline')).toBeTruthy();
    // Not asked for again by itself as the pages settle.
    act(() => turnTo(1));
    act(() => turnTo(3));
    expect(gets(client, nextAfter('n1'))).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    // What comes takes its place, under the reader's eyes.
    expect(await screen.findByText('Words c')).toBeTruthy();
    expect(gets(client, nextAfter('n1'))).toBe(2);
    expect(screen.queryByTestId('civak-foot')).toBeNull();
  });

  it('goes on with what is new when the server no longer knows where these pages stood', async () => {
    let first = 0;
    openHome(null, {
      [`GET ${FIRST}`]: () => ok(first++ === 0 ? { pages: [post('a'), post('b')], next: 'old' } : { pages: [post('b'), post('c')], next: null }),
      [`GET ${nextAfter('old')}`]: fail({ status: 400, code: 'BAD_CURSOR' }),
    });
    await screen.findByText('Words a');
    act(() => turnTo(2));
    await waitFor(() => expect(first).toBe(2));
    act(() => turnTo(3));
    expect(await screen.findByText('Words c')).toBeTruthy();
    expect(screen.queryByTestId('civak-foot')).toBeNull();
  });

  it('keeps its pages when it is come back to, and offers newer ones after a while', async () => {
    let reads = 0;
    openHome(null, { [`GET ${FIRST}`]: () => ok({ pages: [reads++ === 0 ? post('a') : post('n')], next: null }) });
    expect(await screen.findByText('Words a')).toBeTruthy();
    act(() => refocus());
    expect(reads).toBe(1);
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 11 * 60_000);
    act(() => refocus());
    // Not slipped in under the reader: a pill says they are there.
    fireEvent.click(await screen.findByRole('button', { name: 'New posts' }));
    expect(await screen.findByText('Words n')).toBeTruthy();
    expect(screen.queryByText('Words a')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New posts' })).toBeNull());
  });
});

describe('a post that leaves Home', () => {
  const azad = { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null };

  it('goes at once when it is deleted, and waits out of sight while the delete is on its way', async () => {
    openHome([post('a'), post('b')]);
    expect(await screen.findByText('Words a')).toBeTruthy();
    act(() => hideDeleting({ targetType: 'library', id: 'a' }));
    expect(screen.queryByText('Words a')).toBeNull();
    act(() => unhideDeleting({ targetType: 'library', id: 'a' }));
    expect(screen.getByText('Words a')).toBeTruthy();
    act(() => postDeleted({ targetType: 'library', id: 'a' }));
    expect(screen.queryByText('Words a')).toBeNull();
    expect(screen.getByText('Words b')).toBeTruthy();
  });

  it('that mentions you lets you take your name out of it, first of all it offers', async () => {
    const client = openHome([post('a', { author: azad, excerpt: 'Bi @me re', mentions: [{ name: 'me', userId: testAuth.user.id }] })], { [`PUT /mentions/post/a`]: ok({ ok: true }) });
    await screen.findByTestId('page-menu');
    await openMore();
    choosePetal('more');
    expect(waysOpen()).toEqual(['Remove my mention', 'Not interested', 'Less from azad', 'Report', 'Mute azad', 'Block azad']);
    chooseWay('Remove my mention');
    await waitFor(() => expect(client.calls.some((c) => c.path === '/mentions/post/a')).toBe(true));
    expect(screen.queryByRole('link', { name: '@me' })).toBeNull();
  });

  it('goes on Not interested, and with its author on Less from and on Mute, each with Undo', async () => {
    const client = openHome([post('a', { author: azad })], {
      'POST /posts/library/a/not-interested': ok({ ok: true }),
      'PUT /me/less-from/u-azad': ok({ ok: true }),
      'DELETE /me/less-from/u-azad': ok({ ok: true }),
      'PUT /me/mutes/u-azad': ok({ ok: true }),
      'DELETE /me/mutes/u-azad': ok({ ok: true }),
    });
    const snacks: Snack[] = [];
    const stop = onSnack((snack) => snacks.push(snack));
    await screen.findByText('Words a');
    const goesAndComesBack = async (way: string, says: string) => {
      await openMore();
      choosePetal('more');
      expect(waysOpen()).toEqual(['Not interested', 'Less from azad', 'Report', 'Mute azad', 'Block azad']);
      chooseWay(way);
      expect(screen.queryByText('Words a')).toBeNull();
      await waitFor(() => expect(snacks.at(-1)?.text).toBe(says));
      act(() => snacks.at(-1)!.action!.onPress());
      expect(await screen.findByText('Words a')).toBeTruthy();
    };
    await goesAndComesBack('Not interested', 'You’ll see fewer like this.');
    await goesAndComesBack('Less from azad', 'You’ll see less from azad.');
    await goesAndComesBack('Mute azad', 'Muted azad. Their posts won’t show on your wall.');
    await waitFor(() =>
      expect(client.calls.filter((c) => c.method !== 'GET').map((c) => [`${c.method} ${c.path}`, c.body])).toEqual([
        ['POST /posts/library/a/not-interested', { on: true }],
        ['POST /posts/library/a/not-interested', { on: false }],
        ['PUT /me/less-from/u-azad', {}],
        ['DELETE /me/less-from/u-azad', undefined],
        ['PUT /me/mutes/u-azad', {}],
        ['DELETE /me/mutes/u-azad', undefined],
      ]),
    );
    stop();
  });

  it('reads on when every post was put away, and says all is read at the end rather than welcoming a newcomer', async () => {
    openHome(
      [post('away1')],
      {
        'POST /posts/library/away1/not-interested': ok({ ok: true }),
        'POST /posts/library/away2/not-interested': ok({ ok: true }),
        [`GET ${nextAfter('c1')}`]: ok({ pages: [post('away2')], next: null }),
      },
      { next: 'c1' },
    );
    const putAway = async (words: string): Promise<void> => {
      await screen.findByText(words);
      await openMore();
      choosePetal('more');
      chooseWay('Not interested');
      await waitFor(() => expect(screen.queryByText(words)).toBeNull());
    };
    await putAway('Words away1');
    await putAway('Words away2');
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
    expect(screen.queryByText(en['civak.empty.welcome'])).toBeNull();
  });

  it('comes back with the reason when the server refuses the mute', async () => {
    openHome([post('a', { author: azad })], { 'PUT /me/mutes/u-azad': fail({ status: 409, code: 'LIMIT_REACHED', details: { limit: 'mutes', max: 5000 } }) });
    const said = watchNotices();
    await screen.findByText('Words a');
    await openMore();
    choosePetal('more');
    chooseWay('Mute azad');
    expect(await screen.findByText('Words a')).toBeTruthy();
    await waitFor(() => expect(said).toHaveBeenCalledWith(expect.stringMatching(/^You’ve muted 5000 accounts, the most you can\./)));
  });
});

describe('a younger reader, and a country’s rule', () => {
  const ALL = ['chat', 'letters', 'posts', 'games', 'friends'] as const;

  it('names the newest first for anyone not known to be an adult, and never offers For you', async () => {
    testAuth.user = { ...signedIn, knownAdult: false };
    const client = openHome([post('a')]);
    expect(await screen.findByText('Words a')).toBeTruthy();
    expect(gets(client, FIRST)).toBe(1);
    expect(screen.getByRole('tab', { name: 'Newest' })).toBeTruthy();
    await openFilter();
    const sortBy = screen.getByRole('radiogroup', { name: 'Sort by' });
    expect(sortBy.querySelector('[aria-checked="true"]')?.textContent).toContain('Newest');
    expect(within(sortBy).queryByRole('radio', { name: /^For you/ })).toBeNull();
  });

  it('shows no posts where the wall is closed at this age, and asks for none', async () => {
    const social = { country: 'TR', subdivision: null, opensAt: 15, closes: [...ALL], parentOpens: false, feedEnds: false };
    testAuth.user = { ...signedIn, knownAdult: false, here: { country: 'TR', subdivision: null, signupAge: 13, childProfileUntil: 13, social } };
    const client = openHome([post('a')]);
    const wall = await screen.findByTestId('here-wall-posts');
    expect(within(wall).getByText('Where you are, this part of Hevalo opens at 15.')).toBeTruthy();
    expect(screen.queryByText('Words a')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(client.calls.some((c) => c.path.startsWith('/home'))).toBe(false);
  });

  it('keeps to the newest where the law asks for an end, and offers no other order', async () => {
    const social = { country: 'AU', subdivision: null, opensAt: 16, closes: ['letters' as const], parentOpens: false, feedEnds: true };
    testAuth.user = { ...signedIn, knownAdult: false, here: { country: 'AU', subdivision: null, signupAge: 13, childProfileUntil: 13, social } };
    openHome([post('a'), rest('seen')]);
    await screen.findByText('Words a');
    await openFilter();
    expect(screen.queryByRole('radiogroup', { name: 'Sort by' })).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeTruthy();
  });
});
