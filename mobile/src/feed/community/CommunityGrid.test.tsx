// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
vi.mock('../../theme/Pressable', () => import('../../testing/reach'));
const clearEdges = vi.hoisted(() => vi.fn());
vi.mock('../../theme/clearEdges', () => ({ clearEdges }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_PAPER, paperColors, type LetterPaper } from '@kurda/shared';
import { accountChanged } from '../../auth/accountReset';
import { en } from '../../i18n/catalogues/en';
import { navigation } from '../../play/testing/navigation';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { fail, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { forgetReach } from '../../testing/reach';
import { choosePetal, holdDown, petals } from '../../testing/wheel';
import { resetWheel } from '../../theme/Wheel';
import { watchNotices } from '../../testing/notices';
import { onSnack, type Snack } from '../../theme/snack';
import { PostArt, smallPost } from '../PostArt';
import { NO_ENGAGEMENT, type FeedItem } from '../types';
import { COMMUNITY, layOut, openHome, post, rest } from '../testing/home';
import { CommunityPostScreen } from './CommunityPostScreen';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...signedIn, id: 'me', knownAdult: true };
});
afterEach(() => {
  cleanup();
  resetWheel();
  forgetReach();
  // What one test turned down is not turned down in the next.
  act(() => accountChanged());
  testAuth.user = signedIn;
  localStorage.clear();
  vi.restoreAllMocks();
});

const by = (id: string, name: string, words = `Words ${id}`) => post(id, { excerpt: words, author: { id: `u-${name}`, username: name, displayName: name, avatarUrl: null } });
const POSTS = [by('c1', 'Berfin'), by('c2', 'Serhat'), by('c3', 'Berfin'), by('c4', 'Zelal')];
const card = (id: string) => screen.findByTestId(`community-card-${id}`);
const shown = () => screen.queryAllByTestId(/^community-card-/).map((el) => el.getAttribute('data-testid')!.slice('community-card-'.length));

/** Home with Community chosen in its header. */
async function openCommunity(routes: Parameters<typeof openHome>[1] = {}, pages = [...POSTS, rest('seen')]) {
  const client = openHome([post('a')], { [`GET ${COMMUNITY}`]: ok({ pages, next: null, kinds: ['cirok', 'wene'] }), ...routes });
  await screen.findByText('Words a');
  expect(client.calls.some((c) => c.path.includes('community'))).toBe(false);
  fireEvent.click(screen.getByRole('tab', { name: 'Community' }));
  await card(pages[0]!.type === 'post' ? pages[0]!.post.id : '');
  return client;
}
/** Holds a card down and chooses from the ring of what turns it down. */
async function turnDown(id: string, key: string): Promise<void> {
  await holdDown(await card(id));
  choosePetal('turned-down');
  choosePetal(key);
}

/** A colour as the browser reports it back. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

describe('Community', () => {
  it('is read when it is first chosen, and leaves the pages under it where they were', async () => {
    await openCommunity();
    expect(shown()).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(screen.getByRole('tab', { name: 'Community' }).getAttribute('aria-selected')).toBe('true');
    // The end is said, honestly.
    expect(screen.getByTestId('page-end')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: en['feed.sort.foryou'] }));
    expect(screen.getByRole('tab', { name: en['feed.sort.foryou'] }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Words a')).toBeTruthy();
    // Coming back asks for nothing again.
    fireEvent.click(screen.getByRole('tab', { name: 'Community' }));
    expect(shown()).toHaveLength(4);
  });

  it('shows on a card what there is behind it: more pictures, another side, a poll’s answers', async () => {
    const picture = (id: string) => ({ url: `https://cdn.test/${id}.webp`, alt: null, width: 3, height: 4 });
    const answers = ['Yek', 'Du', 'Sê', 'Çar'].map((text) => ({ text, votes: null }));
    const pages = [
      post('c1', { imageUrl: picture('1').url, images: [picture('1'), picture('2')] }),
      post('c2', { imageUrl: picture('1').url, images: [picture('1')], decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front: 'words' } } }),
      post('c3', { poll: { choices: answers, voters: 0, endsAt: '2099-01-01T00:00:00.000Z', ended: false, mine: null, canVote: true } }),
      post('c4'),
      post('c5', { poll: { choices: answers, voters: 0, endsAt: '2099-01-01T00:00:00.000Z', ended: false, mine: null, canVote: true }, decor: { paper: DEFAULT_PAPER, strokes: [], notes: [{ text: 'Ha!', x: 400, y: 200, size: 'm', color: 'sea', turn: 3 }] } }),
    ];
    await openCommunity({}, pages);
    const several = within(await card('c1'));
    expect(several.getByTestId('small-several')).toBeTruthy();
    const sides = within(await card('c2'));
    expect(sides.getByTestId('small-other').querySelector('img')?.getAttribute('src')).toBe(picture('1').url);
    expect(sides.queryByTestId('small-several')).toBeNull();
    const poll = within(await card('c3'));
    expect(poll.getByText('Yek')).toBeTruthy();
    expect(poll.getByText('Du')).toBeTruthy();
    // Three rows at most: the last says how many more there are.
    expect(poll.getByText('+2')).toBeTruthy();
    expect(poll.queryByText('Sê')).toBeNull();
    expect(within(await card('c4')).queryByTestId(/^small-/)).toBeNull();
    // A sheet that was drawn on has them too.
    expect(within(await card('c5')).getByTestId('small-answers').textContent).toBe('YekDu+2');
  });

  it('asks for the small copy of a picture where there is one, also of the other side', async () => {
    const both = { url: 'https://cdn.test/1.webp', small: 'https://cdn.test/1-small.webp', alt: null, width: 3, height: 4 };
    const words = { paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front: 'words' as const } };
    await openCommunity({}, [post('c1', { imageUrl: both.url, images: [both] }), post('c2', { imageUrl: both.url, images: [both], decor: words })]);
    for (const id of ['c1', 'c2']) expect((await card(id)).querySelector('img')?.getAttribute('src')).toBe(both.small);
  });

  it('marks a text of several pages, on the paper’s own colour where the paper is printed there', async () => {
    const written = (id: string, style: LetterPaper['style'], pages?: number) => post(id, { pages, decor: { paper: { ...DEFAULT_PAPER, style }, strokes: [], notes: [] } });
    await openCommunity({}, [written('c1', 'plain', 3), written('c2', 'kilim', 2), written('c3', 'plain')]);
    const ground = async (id: string) => getComputedStyle(within(await card(id)).getByTestId('small-several')).backgroundColor;
    expect(await ground('c1')).toBe('rgba(0, 0, 0, 0)');
    expect(await ground('c2')).toBe(rgb(paperColors({ ...DEFAULT_PAPER, style: 'kilim' }).sheet));
    expect(within(await card('c3')).queryByTestId('small-several')).toBeNull();
    expect((await card('c1')).getAttribute('aria-label')).toContain('3 pages');
  });

  it('keeps its cards and its pages while another screen is over it, laid out at nothing', async () => {
    await openCommunity();
    layOut('home', { width: 0, height: 0 });
    expect(shown()).toHaveLength(4);
    fireEvent.click(screen.getByRole('tab', { name: en['feed.sort.foryou'] }));
    expect(screen.getByText('Words a')).toBeTruthy();
  });

  it('leaves a question its line on the smallest tile, whatever is printed on the paper', async () => {
    const choices = ['Yek', 'Du', 'Sê', 'Çar'].map((text) => ({ text, votes: null }));
    const poll = { choices, voters: 0, endsAt: '2099-01-01T00:00:00.000Z', ended: false, mine: null, canVote: true };
    const asked = (id: string, style: LetterPaper['style']): FeedItem => {
      const page = post(id, { excerpt: 'Li ku?', poll, decor: { paper: { ...DEFAULT_PAPER, style }, strokes: [], notes: [] } });
      if (page.type !== 'post') throw new Error('a post was asked for');
      return page.post;
    };
    const item = { plain: asked('p1', 'plain'), kilim: asked('p2', 'kilim'), hinar: asked('p3', 'pomegranate') };
    const tile = (one: FeedItem) => <PostArt item={one} small={smallPost(one)} size={{ width: 106, height: 132 }} bed={32} />;
    const { rerender } = renderWithProviders(tile(item.plain));
    const answers = async () => (await screen.findByTestId('small-answers')).textContent;
    expect(await answers()).toBe('Yek+3');
    rerender(tile(item.kilim));
    expect(await answers()).toBe('4');
    rerender(tile(item.hinar));
    expect(await answers()).toBe('4');
    expect(screen.getByText('Li ku?')).toBeTruthy();
  });

  it('narrows to a kind there is, or to the newest first', async () => {
    const client = await openCommunity({
      'GET /home?scope=community&section=dimen&kind=wene': ok({ pages: [by('s1', 'Berfin')], next: null }),
      'GET /home?scope=community&section=all&sort=newest': ok({ pages: [by('n1', 'Zelal')], next: null }),
    });
    const list = within(screen.getByTestId('community-list'));
    expect(list.queryByText('Meme')).toBeNull();
    fireEvent.click(list.getByText('Photo'));
    expect(await card('s1')).toBeTruthy();
    expect(shown()).toEqual(['s1']);
    fireEvent.click(list.getByText('Newest'));
    expect(await card('n1')).toBeTruthy();
    expect(client.calls.filter((c) => c.path.startsWith('/home?scope=community'))).toHaveLength(3);
  });

  it('does not ask for the newest first from where another order stood', async () => {
    const client = await openCommunity({
      [`GET ${COMMUNITY}`]: ok({ pages: POSTS, next: 'there', kinds: ['cirok'] }),
      [`GET ${COMMUNITY}&cursor=there`]: ok({ pages: [by('c5', 'Baran')], next: 'further', kinds: [] }),
      'GET /home?scope=community&section=all&sort=newest': ok({ pages: [by('n1', 'Zelal')], next: null }),
    });
    fireEvent.click(within(screen.getByTestId('community-list')).getByText('Newest'));
    expect(await card('n1')).toBeTruthy();
    expect(client.calls.filter((c) => c.path.includes('sort=newest')).map((c) => c.path)).toEqual(['/home?scope=community&section=all&sort=newest']);
  });

  it('shows on a card that there is a voice, and one that is only a voice as its bars', async () => {
    const voice = { url: 'https://cdn.test/a.m4a', ms: 23_000, bars: '0123456789'.repeat(4) };
    await openCommunity({}, [post('c1', { voice }), post('c2', { excerpt: null, voice }), post('c3')]);
    expect(within(await card('c1')).getByTestId('small-voice')).toBeTruthy();
    expect(within(await card('c1')).queryByTestId('voice-mark')).toBeNull();
    expect(within(await card('c2')).getByTestId('voice-mark')).toBeTruthy();
    expect(within(await card('c3')).queryByTestId('small-voice')).toBeNull();
    // Said as well as drawn.
    expect((await card('c1')).getAttribute('aria-label')).toMatch(/\. Voice$/);
    expect((await card('c2')).getAttribute('aria-label')).toMatch(/^Voice — /);
  });

  it('narrows to a tag there are posts of, and writing has no chips but its tags', async () => {
    await openCommunity({
      [`GET ${COMMUNITY}`]: ok({ pages: POSTS, next: null, kinds: ['cirok', 'helbest', 'wene'], tags: ['newroz', 'poem'] }),
      'GET /home?scope=community&section=all&tag=poem': ok({ pages: [by('t1', 'Berfin')], next: null }),
    });
    const list = within(screen.getByTestId('community-list'));
    expect(list.getAllByRole('button').slice(0, 5).map((chip) => chip.textContent)).toEqual(['Everything', 'Newest', 'Photo', 'Newroz', 'Poems']);
    fireEvent.click(list.getByText('Poems'));
    expect(await card('t1')).toBeTruthy();
    expect(shown()).toEqual(['t1']);
  });

  it('opens a post on a page that goes on through the grid, and leaves again with the last of them gone', async () => {
    await openCommunity();
    fireEvent.click(await card('c2'));
    expect(navigation.navigate).toHaveBeenCalledWith('CommunityPost', { postKey: 'library:c2', grid: 'community' });
    const onExit = vi.fn();
    renderWithProviders(<CommunityPostScreen postKey="library:c2" from="community" onExit={onExit} />);
    await screen.findByTestId('community-post');
    layOut('community-post');
    const pages = screen.getByTestId('community-pages');
    // The posts have grounds of their own, which the system’s haze would lie over.
    expect(clearEdges).toHaveBeenCalledWith(expect.objectContaining({ getScrollableNode: expect.any(Function) as unknown }));
    await waitFor(() => expect(within(pages).getAllByTestId('post-page').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByTestId('community-back'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('takes a card away that the reader is not interested in, and says so at the foot with the way back', async () => {
    const snack = vi.fn();
    const stop = onSnack(snack);
    const client = await openCommunity({ 'POST /posts/library/c2/not-interested': ok({}) });
    await turnDown('c2', 'not');
    await waitFor(() => expect(shown()).toEqual(['c1', 'c3', 'c4']));
    await waitFor(() => expect(snack).toHaveBeenCalledTimes(1));
    const said = snack.mock.calls[0]![0] as Snack;
    expect(said).toMatchObject({ icon: 'check-circle-fill', text: en['feed.notInterestedDone'], action: { label: 'Undo' } });
    act(() => said.action!.onPress());
    expect(await card('c2')).toBeTruthy();
    expect(shown()).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(client.calls.filter((c) => c.path.endsWith('/not-interested')).map((c) => c.body)).toEqual([{ on: true }, { on: false }]);
    stop();
  });

  it('takes every card of somebody the reader wants less from, and puts them back on Undo', async () => {
    const snack = vi.fn();
    const stop = onSnack(snack);
    await openCommunity({ 'PUT /me/less-from/u-Berfin': ok({}), 'DELETE /me/less-from/u-Berfin': ok({}) });
    await turnDown('c1', 'less');
    await waitFor(() => expect(shown()).toEqual(['c2', 'c4']));
    await waitFor(() => expect(snack).toHaveBeenCalledTimes(1));
    const said = snack.mock.calls[0]![0] as Snack;
    expect(said.text).toBe(en['feed.lessFromDone'].replace('{name}', 'Berfin'));
    act(() => said.action!.onPress());
    await waitFor(() => expect(shown()).toHaveLength(4));
    stop();
  });

  it('says that nothing is left once every card was turned down', async () => {
    await openCommunity({ 'POST /posts/library/c1/not-interested': ok({}) }, [by('c1', 'Berfin')]);
    await turnDown('c1', 'not');
    expect(await screen.findByText(en['civak.empty'])).toBeTruthy();
  });

  it('brings a card back when it could not be kept', async () => {
    const said = watchNotices();
    await openCommunity({ 'POST /posts/library/c3/not-interested': fail({ kind: 'server', message: 'down' }) });
    await turnDown('c3', 'not');
    await waitFor(() => expect(said).toHaveBeenCalled());
    expect(shown()).toHaveLength(4);
  });

  it('asks why somebody reports a held card', async () => {
    await openCommunity();
    await turnDown('c4', 'report');
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalled());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: {
        target: { type: 'library_post', postId: 'c4' },
        blockable: { userId: 'u-Zelal', name: 'Zelal' },
        post: { targetType: 'library', id: 'c4', authorId: 'u-Zelal', authorName: 'Zelal' },
      },
    });
  });

  it('opens a held card’s round menu and not the card, with one’s own to edit and to take away', async () => {
    await openCommunity({}, [post('mine', { author: { id: 'me', username: 'me', displayName: null, avatarUrl: null } }), ...POSTS]);
    await holdDown(await card('mine'));
    expect(petals()).toEqual(['react', 'comment', 'share', 'edit', 'delete', 'more', 'save']);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
    await holdDown(await card('c1'));
    expect(petals()).toEqual(['react', 'comment', 'share', 'repost', 'gift', 'more', 'turned-down', 'save']);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('gives a reaction from the round menu, which the card shows', async () => {
    const client = await openCommunity({ 'PUT /posts/library/c1/reaction': ok({ reaction: '😂', reactionFace: null, checking: false, kept: null, engagement: { ...NO_ENGAGEMENT, reaction: '😂' } }) });
    await holdDown(await card('c1'));
    choosePetal('react');
    fireEvent.click(await screen.findByRole('radio', { name: 'React with 😂' }));
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/posts/library/c1/reaction').map((c) => c.body)).toEqual([{ emoji: '😂' }]));
  });

  it('talks about a held card over the grid', async () => {
    await openCommunity({ 'GET /posts/library/c1/comments': ok({ comments: [], next: null }) });
    await holdDown(await card('c1'));
    choosePetal('comment');
    expect(await screen.findByTestId('page-comments')).toBeTruthy();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('offers no order to somebody whose posts come newest first', async () => {
    testAuth.user = { ...signedIn, id: 'me', knownAdult: false };
    await openCommunity();
    expect(within(screen.getByTestId('community-list')).queryByText('Newest')).toBeNull();
  });

  it('says calmly when it cannot be read, and reads on Try again', async () => {
    let tries = 0;
    openHome([post('a')], { [`GET ${COMMUNITY}`]: () => (tries++ === 0 ? fail({ kind: 'network', message: 'offline' }) : ok({ pages: POSTS, next: null, kinds: [] })) });
    await screen.findByText('Words a');
    fireEvent.click(screen.getByRole('tab', { name: 'Community' }));
    fireEvent.click(await within(await screen.findByTestId('community')).findByRole('button', { name: 'Try again' }));
    expect(await card('c1')).toBeTruthy();
  });
});
