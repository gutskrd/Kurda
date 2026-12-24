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
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { forgetReach, reachOf } from '../testing/reach';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { UnreadProvider } from '../messages/unread';
import { hideDeleting, onPostDeleted, postDeleted, unhideDeleting, type DeletedPost } from '../composer/postDeleted';
import { DEFAULT_PAPER, paperColors, writingFace } from '@kurda/shared';
import { DOUBLE_TAP_MS, FeedCard } from './FeedCard';
import { CivakScreen } from './CivakScreen';
import type { FeedItem } from './types';
import { watchNotices } from '../testing/notices';
import { watchDialogs } from '../testing/dialogs';
import { clipboardStub } from '../reports/testing/stubs';
import { unhideBlocked } from '../social/blocks';
import { onSnack, type Snack } from '../theme/snack';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...testAuth.user, id: 'me' };
});
afterEach(() => {
  cleanup();
  forgetReach();
  localStorage.clear();
  vi.restoreAllMocks();
});

const item = (over: Partial<FeedItem> = {}): FeedItem => ({
  key: 'library:p1',
  id: 'p1',
  targetType: 'library',
  kind: 'poem',
  title: 'Şev',
  excerpt: 'Şev e…',
  imageUrl: null,
  href: '/library/p1',
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'me', username: 'rojda', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 },
  ...over,
});

/** Hold the card down for longer than a tap, as a finger would. */
async function longPress(card: HTMLElement) {
  fireEvent.mouseDown(card, { button: 0, buttons: 1 });
  await act(() => new Promise((r) => setTimeout(r, 600)));
  fireEvent.mouseUp(card, { button: 0 });
}

describe('your own post on the wall', () => {
  it('opens the link, Edit, who may reply and Delete on a long press, without opening the post', async () => {
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item()} />);
    await longPress(screen.getByRole('button', { name: 'Poem: Şev' }));
    expect(dialogs.choices(0)).toEqual(['Copy link', 'Edit post', 'Who can reply and quote', 'Delete post', 'Cancel']);
    expect(navigation.navigate).not.toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
  });

  it('deletes a picture with the website’s call, once confirmed, and tells the lists', async () => {
    const heard: DeletedPost[] = [];
    const stop = onPostDeleted((p) => heard.push(p));
    const client = fakeClient({ 'DELETE /images/i1': ok({ ok: true }) });
    testAuth.client = client;
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item({ key: 'image:i1', id: 'i1', targetType: 'image', kind: 'meme', title: null })} />);
    await longPress(screen.getByRole('button', { name: /^Meme/ }));
    // A picture's caption is not edited on the phone.
    expect(dialogs.choices(0)).toEqual(['Copy link', 'Delete post', 'Cancel']);
    dialogs.press(0, 'Delete post');
    expect(dialogs.message(1)).toBe('This can’t be undone.');
    expect(client.calls).toEqual([]);
    dialogs.press(1, 'Delete');
    await waitFor(() => expect(heard).toEqual([{ targetType: 'image', id: 'i1' }]));
    expect(client.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['DELETE /images/i1']);
    stop();
  });

  it('offers nothing on somebody else’s', async () => {
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    await longPress(screen.getByRole('button', { name: 'Poem: Şev' }));
    expect(screen.queryByRole('button', { name: 'Delete post' })).toBeNull();
  });

  it('says calmly that a post is being checked, and cannot be passed on until it is', () => {
    renderWithProviders(
      <FeedCard item={item({ kind: 'gotin', title: null, excerpt: 'Newroz', images: [{ url: 'https://media.test/private/p.webp', alt: null, width: 800, height: 600 }], review: 'held' })} />,
    );
    expect(screen.getByText('Being checked')).toBeTruthy();
    expect(screen.getByText('Only you can see this until it’s checked. It usually takes a few hours.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share this post' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Repost' })).toBeNull();
    // Liking, commenting and saving your own stay where they were.
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('shows nothing of the kind once a post is cleared', () => {
    renderWithProviders(<FeedCard item={item()} />);
    expect(screen.queryByText('Being checked')).toBeNull();
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Repost' })).toBeTruthy();
  });
});

describe('a post in the chain', () => {
  it('says that it is somebody’s first, where another post says its kind', () => {
    renderWithProviders(<FeedCard item={item({ firstPost: true })} />);
    expect(screen.getByText(/^First post · /)).toBeTruthy();
  });

  it('says who, what and when on one line, the words before the picture, and keeps its numbers in the pills', () => {
    renderWithProviders(
      <FeedCard
        item={item({
          key: 'image:i1',
          id: 'i1',
          targetType: 'image',
          kind: 'meme',
          title: 'Newroz',
          excerpt: null,
          imageUrl: 'https://cdn.test/i1.webp',
          commentCount: 36,
          engagement: { liked: false, likes: 9224, reposted: false, reposts: 851, bookmarked: false, bookmarks: 4 },
        })}
      />,
    );
    expect(screen.getByRole('button', { name: 'rojda' })).toBeTruthy();
    // What kind of post and how long ago, beside the name.
    expect(screen.getByText(/^Meme · /)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Like (9,224)' })).toBeTruthy();
    expect(screen.getByText('9.2K')).toBeTruthy();
    expect(screen.getByRole('button', { name: '36 comments' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Repost (851)' })).toBeTruthy();
    // What is saved is nobody else's business, so the bookmark has no number.
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeTruthy();
    // The words first, then the picture, and no caption under it.
    const words = screen.getByText('Newroz');
    const picture = screen.getByRole('button', { name: 'Picture 1 of 1' });
    expect(words.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText('Newroz')).toHaveLength(1);
    // The comments pill is the way into them; there is no line of its own for that, nor for the time.
    expect(screen.queryByRole('link', { name: /^View/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '36 comments' }));
    expect(navigation.navigate).toHaveBeenCalledWith('MemeDetail', { postId: 'i1' });
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('shows %i in every pill as %s, one line each, and says the whole number', (n, shown, whole) => {
    renderWithProviders(
      <FeedCard
        item={item({
          author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null },
          commentCount: n,
          engagement: { liked: false, likes: n, reposted: false, reposts: n, bookmarked: false, bookmarks: n },
        })}
      />,
    );
    const counts = screen.getAllByText(shown);
    expect(counts).toHaveLength(3);
    for (const count of counts) expect(getComputedStyle(count).whiteSpace).toBe('nowrap');
    expect(screen.getByRole('button', { name: `Like (${whole})` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${whole} comments` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Repost (${whole})` })).toBeTruthy();
    // The share, gift and save beside them keep no number.
    expect(screen.getByRole('button', { name: 'Give a gift' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('lays each pill out from the right in Soranî, with the count in its own digits', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderWithProviders(<FeedCard item={item({ engagement: { liked: false, likes: 3400, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } })} />);
    const count = await screen.findByText('٣٫٤K');
    const pill = count.closest('[role="button"]') as HTMLElement;
    expect(getComputedStyle(pill).flexDirection).toBe('row-reverse');
    expect(pill.getAttribute('aria-label')).toMatch(/\(٣٬٤٠٠\)$/);
  });

  it('shows no number where there is none yet', () => {
    renderWithProviders(<FeedCard item={item()} />);
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Repost' })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('likes with the heart, and the number follows what the server says', async () => {
    const client = fakeClient({
      'POST /posts/library/p1/like': ok({ on: true, engagement: { liked: true, likes: 1, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } }),
    });
    testAuth.client = client;
    renderWithProviders(<FeedCard item={item()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    });
    expect(await screen.findByRole('button', { name: 'Unlike (1)' })).toBeTruthy();
    // The count ticks up in the pill.
    expect(screen.getByText('1')).toBeTruthy();
    expect(client.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /posts/library/p1/like']);
  });

  /* Like, repost and save each wait only on themselves: a pending like must not drop a tap on Save. */
  it('saves while a like is still on its way to the server, and keeps both when the answers come', async () => {
    const answers: Record<string, (r: unknown) => void> = {};
    const client = fakeClient({
      'POST /posts/library/p1/like': () => new Promise((resolve) => (answers.like = resolve)),
      'POST /posts/library/p1/bookmark': () => new Promise((resolve) => (answers.bookmark = resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // Both shown at once, and both asked for.
    expect(await screen.findByRole('button', { name: 'Unlike (1)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove from saved' })).toBeTruthy();
    expect(client.calls.map((c) => c.path)).toEqual(['/posts/library/p1/like', '/posts/library/p1/bookmark']);
    // The like's answer does not know about the save yet, so the save stays as tapped.
    await act(async () => answers.like!(ok({ on: true, engagement: { liked: true, likes: 1, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } })));
    expect(screen.getByRole('button', { name: 'Remove from saved' })).toBeTruthy();
    await act(async () => answers.bookmark!(ok({ on: true, engagement: { liked: true, likes: 1, reposted: false, reposts: 0, bookmarked: true, bookmarks: 1 } })));
    expect(screen.getByRole('button', { name: 'Unlike (1)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove from saved' })).toBeTruthy();
  });

  it('ends rapid taps on the last one, one request at a time, and sends the state rather than a toggle', async () => {
    const haptics = await import('../feedback/haptics');
    const felt = vi.spyOn(haptics, 'haptic').mockImplementation(() => undefined);
    const answers: ((r: unknown) => void)[] = [];
    const client = fakeClient({ 'POST /posts/library/p1/like': () => new Promise((resolve) => answers.push(resolve)) } as never);
    testAuth.client = client;
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    expect(await screen.findByRole('button', { name: 'Unlike (1)' })).toBeTruthy();
    // Taken back and liked again before the server has answered: each tap shows at once.
    fireEvent.click(screen.getByRole('button', { name: 'Unlike (1)' }));
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unlike (1)' }));
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    // Only the first went; the last wish waits for its answer. Taking a like back is not felt.
    expect(client.calls.map((c) => c.body)).toEqual([{ on: true }]);
    expect(felt).toHaveBeenCalledTimes(2);
    await act(async () => answers[0]!(ok({ on: true, engagement: { liked: true, likes: 1, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } })));
    expect(client.calls.map((c) => c.body)).toEqual([{ on: true }, { on: false }]);
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    await act(async () => answers[1]!(ok({ on: false, engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } })));
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(client.calls).toHaveLength(2);
  });

  it('puts a refused like back and says why', async () => {
    const said = watchNotices();
    let answer: (r: unknown) => void = () => undefined;
    testAuth.client = fakeClient({ 'POST /posts/library/p1/like': () => new Promise((resolve) => (answer = resolve)) } as never);
    renderWithProviders(<FeedCard item={item({ engagement: { liked: false, likes: 4, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like (4)' }));
    // Shown before the server answers.
    expect(await screen.findByRole('button', { name: 'Unlike (5)' })).toBeTruthy();
    expect(said).not.toHaveBeenCalled();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByRole('button', { name: 'Like (4)' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  it('puts back only what was refused, leaving another change alone', async () => {
    const answers: Record<string, (r: unknown) => void> = {};
    testAuth.client = fakeClient({
      'POST /posts/library/p1/like': () => new Promise((resolve) => (answers.like = resolve)),
      'POST /posts/library/p1/repost': () => new Promise((resolve) => (answers.repost = resolve)),
    } as never);
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    // A written post’s Repost opens its sheet of Repost and Quote first.
    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    fireEvent.click(within(await screen.findByTestId('repost-sheet')).getByRole('button', { name: 'Repost' }));
    expect(await screen.findByRole('button', { name: 'Undo repost (1)' })).toBeTruthy();
    await act(async () => answers.like!({ ok: false, error: { kind: 'server', message: 'no', status: 500 } }));
    // The like went back; the repost, still on its way, stands.
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo repost (1)' })).toBeTruthy();
  });

  it('opens a post one short moment after a single tap, and likes it on two', async () => {
    testAuth.client = fakeClient({
      'POST /posts/library/p1/like': ok({ on: true, engagement: { liked: true, likes: 1, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 } }),
    });
    renderWithProviders(<FeedCard item={item()} />);
    const words = screen.getByRole('button', { name: 'Poem: Şev' });
    fireEvent.click(words);
    expect(navigation.navigate).not.toHaveBeenCalled();
    await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
    navigation.navigate.mockReset();
    // Two taps inside the window are a like, and open nothing.
    fireEvent.click(words);
    fireEvent.click(words);
    expect(await screen.findByRole('button', { name: 'Unlike (1)' })).toBeTruthy();
    await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  /*
   * The head is a 32 pt picture, a line of text and the ⋯, 8 apart; the pills are 36 tall and 8 apart. Each
   * reaches a fingertip up and down and half the gap toward its neighbours.
   */
  it('answers a finger a little off the head’s picture, name and ⋯, and off every pill', () => {
    renderWithProviders(<FeedCard item={item({ commentCount: 3 })} />);
    expect(reachOf('rojda')).toEqual({ top: 8, bottom: 8, left: 4, right: 4 });
    expect(reachOf('post-author')).toEqual({ top: 15, bottom: 15, left: 0, right: 0 });
    expect(reachOf('Post options')).toEqual({ top: 8, bottom: 8, left: 4, right: 4 });
    for (const pill of ['Like', '3 comments', 'Repost', 'Share this post', 'Save']) {
      expect(reachOf(pill)).toEqual({ top: 6, bottom: 6, left: 4, right: 4 });
    }
  });

  it('makes the author’s name a link of its own, which opens their profile', () => {
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('link', { name: 'azad' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u-azad' });
  });

  it('opens the menu from the ⋯ on your own, and on somebody else’s with the link, the author, Report and Block', () => {
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(dialogs.choices(0)).toEqual(['Copy link', 'Edit post', 'Who can reply and quote', 'Delete post', 'Cancel']);
    cleanup();
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(dialogs.choices(1)).toEqual(['Copy link', 'Share…', 'View profile', 'Report', 'Block azad', 'Cancel']);
    dialogs.press(1, 'View profile');
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u-azad' });
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    dialogs.press(2, 'Report');
    expect(screen.getByText('What’s wrong?')).toBeTruthy();
  });

  it('copies the post’s website link and says so', () => {
    const said = watchNotices();
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    dialogs.press(0, 'Copy link');
    expect(clipboardStub.text).toBe('https://hevalo.app/library/p1');
    expect(said).toHaveBeenCalledWith('Link copied');
  });

  it('blocks the author once asked, and the post leaves the wall at once', async () => {
    const client = fakeClient({ 'POST /friends/u-baran/block': ok({ ok: true }) });
    testAuth.client = client;
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-baran', username: 'baran', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    dialogs.press(0, 'Block baran');
    expect(dialogs.title(1)).toBe('Block baran?');
    expect(dialogs.choices(1)).toEqual(['Cancel', 'Block']);
    expect(client.calls).toEqual([]);
    dialogs.press(1, 'Block');
    expect(screen.queryByText('Şev')).toBeNull();
    await waitFor(() => expect(client.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /friends/u-baran/block']));
    unhideBlocked('u-baran');
  });

  it('gives no link to a post still being checked, and no profile or Block for a gone account', () => {
    const dialogs = watchDialogs();
    renderWithProviders(
      <FeedCard item={item({ review: 'held', author: { id: 'u-gone', username: 'gone', displayName: null, avatarUrl: null, unavailable: true } })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(dialogs.choices(0)).toEqual(['Report', 'Cancel']);
  });
});

describe('the wall', () => {
  // An adult, whose wall opens on For you; a younger reader's newest-first wall is tested with the Home screen.
  let reader = testAuth.user;
  beforeEach(() => {
    reader = testAuth.user;
    testAuth.user = { ...reader, knownAdult: true };
  });
  afterEach(() => {
    testAuth.user = reader;
  });

  it('drops a deleted post at once, and every repost of it', async () => {
    testAuth.client = fakeClient({
      'GET /feed?section=all&sort=foryou&limit=8': ok({
        items: [item(), item({ key: 'repost:u2:library:p1' }), item({ key: 'library:p2', id: 'p2', title: 'Roj' })],
      }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /friends/requests': ok({ requests: [] }),
      'GET /me/notifications/unread-count': ok({ count: 0 }),
      'GET /me/social': ok({ unread: { gifts: 0 } }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
    });
    renderWithProviders(
      <UnreadProvider>
        <CivakScreen />
      </UnreadProvider>,
    );
    expect(await screen.findAllByRole('button', { name: 'Poem: Şev' })).toHaveLength(2);
    act(() => postDeleted({ targetType: 'library', id: 'p1' }));
    expect(screen.queryByRole('button', { name: 'Poem: Şev' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Poem: Roj' })).toBeTruthy();
  });

  it('leaves a post out while its delete is on its way, and brings it back in its place if refused', async () => {
    testAuth.client = fakeClient({
      'GET /feed?section=all&sort=foryou&limit=8': ok({ items: [item(), item({ key: 'library:p2', id: 'p2', title: 'Roj' })] }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /friends/requests': ok({ requests: [] }),
      'GET /me/notifications/unread-count': ok({ count: 0 }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
    });
    renderWithProviders(
      <UnreadProvider>
        <CivakScreen />
      </UnreadProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Poem: Şev' })).toBeTruthy();
    act(() => hideDeleting({ targetType: 'library', id: 'p1' }));
    expect(screen.queryByRole('button', { name: 'Poem: Şev' })).toBeNull();
    act(() => unhideDeleting({ targetType: 'library', id: 'p1' }));
    const cards = screen.getAllByRole('button', { name: /^Poem: / }).map((b) => b.getAttribute('aria-label'));
    expect(cards).toEqual(['Poem: Şev', 'Poem: Roj']);
  });

  it('takes a post off the wall on Not interested, and every post of someone muted, each with Undo', async () => {
    const azad = { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null };
    const client = fakeClient({
      'GET /feed?section=all&sort=foryou&limit=8': ok({
        items: [
          item({ author: azad }),
          item({ key: 'library:p2', id: 'p2', title: 'Roj', author: azad }),
          item({ key: 'library:p3', id: 'p3', title: 'Bahar', author: { ...azad, id: 'u-baran', username: 'baran' } }),
        ],
      }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /friends/requests': ok({ requests: [] }),
      'GET /me/notifications/unread-count': ok({ count: 0 }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
      'POST /posts/library/p3/not-interested': ok({ ok: true }),
      'PUT /me/mutes/u-azad': ok({ ok: true }),
      'DELETE /me/mutes/u-azad': ok({ ok: true }),
    });
    testAuth.client = client;
    const snacks: Snack[] = [];
    const stop = onSnack((snack) => snacks.push(snack));
    const dialogs = watchDialogs();
    renderWithProviders(
      <UnreadProvider>
        <CivakScreen />
      </UnreadProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Poem: Bahar' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Post options' })[2]!);
    expect(dialogs.choices(0)).toEqual(['Copy link', 'Share…', 'Not interested', 'View profile', 'Mute baran', 'Report', 'Block baran', 'Cancel']);
    dialogs.press(0, 'Not interested');
    expect(screen.queryByRole('button', { name: 'Poem: Bahar' })).toBeNull();
    await waitFor(() => expect(snacks.at(-1)?.text).toBe('Post hidden. You’ll see fewer like it.'));
    act(() => snacks.at(-1)!.action!.onPress());
    expect(await screen.findByRole('button', { name: 'Poem: Bahar' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Post options' })[0]!);
    dialogs.press(1, 'Mute azad');
    expect(screen.queryByRole('button', { name: 'Poem: Şev' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Poem: Roj' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Poem: Bahar' })).toBeTruthy();
    await waitFor(() => expect(snacks.at(-1)?.text).toBe('Muted azad. Their posts won’t show on your wall.'));
    act(() => snacks.at(-1)!.action!.onPress());
    expect(await screen.findByRole('button', { name: 'Poem: Roj' })).toBeTruthy();
    await waitFor(() =>
      expect(client.calls.filter((c) => c.method !== 'GET').map((c) => [`${c.method} ${c.path}`, c.body])).toEqual([
        ['POST /posts/library/p3/not-interested', { on: true }],
        ['POST /posts/library/p3/not-interested', { on: false }],
        ['PUT /me/mutes/u-azad', {}],
        ['DELETE /me/mutes/u-azad', undefined],
      ]),
    );
    stop();
  });

  it('puts a muted person’s posts back and says why when the server refuses', async () => {
    const azad = { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null };
    testAuth.client = fakeClient({
      'GET /feed?section=all&sort=foryou&limit=8': ok({ items: [item({ author: azad })] }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /friends/requests': ok({ requests: [] }),
      'GET /me/notifications/unread-count': ok({ count: 0 }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
      'PUT /me/mutes/u-azad': fail({ status: 409, code: 'LIMIT_REACHED', details: { limit: 'mutes', max: 5000 } }),
    });
    const said = watchNotices();
    const dialogs = watchDialogs();
    renderWithProviders(
      <UnreadProvider>
        <CivakScreen />
      </UnreadProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    dialogs.press(0, 'Mute azad');
    expect(await screen.findByRole('button', { name: 'Poem: Şev' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith(expect.stringMatching(/^You’ve muted 5000 accounts, the most you can\./));
  });

  it('shows the empty wall, without the sort chip, while its only post is being deleted', async () => {
    testAuth.client = fakeClient({
      'GET /feed?section=all&sort=foryou&limit=8': ok({ items: [item()] }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /friends/requests': ok({ requests: [] }),
      'GET /me/notifications/unread-count': ok({ count: 0 }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
    });
    renderWithProviders(
      <UnreadProvider>
        <CivakScreen />
      </UnreadProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Poem: Şev' })).toBeTruthy();
    act(() => hideDeleting({ targetType: 'library', id: 'p1' }));
    expect(screen.getByText('Welcome to Hevalo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sort and filter' })).toBeNull();
    act(() => unhideDeleting({ targetType: 'library', id: 'p1' }));
    expect(screen.getByRole('button', { name: 'Poem: Şev' })).toBeTruthy();
  });
});

describe('a post written on paper', () => {
  const decor = {
    paper: { style: 'grid' as const, tone: 'rose' as const, ink: 'plum' as const, font: 'typewriter' as const },
    strokes: [{ tool: 'pen' as const, color: 'plum' as const, width: 6, points: [100, 300, 400, 320] }],
    notes: [],
  };

  it('reads as it always did on plain paper, or with none from an older API', () => {
    renderWithProviders(<FeedCard item={item({ decor: { paper: DEFAULT_PAPER, strokes: [], notes: [] } })} />);
    expect(screen.getByText('Şev e…')).toBeTruthy();
    expect(screen.queryByTestId('post-paper')).toBeNull();
    expect(screen.queryByTestId('post-strip')).toBeNull();
  });

  it('reads on its sheet, in its face, with its drawing', () => {
    renderWithProviders(<FeedCard item={item({ decor })} />);
    const sheet = screen.getByTestId('post-paper');
    expect(sheet.getAttribute('aria-label')).toBe('Paper: Rose, Squared. Font: Typewriter. There’s a drawing on it.');
    expect(faceOf(screen.getByTestId('post-paper-words'))).toContain(writingFace('typewriter', 'Şev e…')!.family);
    expect(screen.getByTestId('letter-paper-strokes').querySelectorAll('path').length).toBeGreaterThan(0);
    // The title stays over the sheet, in the same face.
    expect(faceOf(screen.getByText('Şev'))).toContain(writingFace('typewriter', 'Şev')!.family);
  });

  it('puts the words of a post with pictures on a strip of its paper, in its face', () => {
    const pictured = item({ title: null, excerpt: 'Li gund', images: [{ url: 'https://cdn.test/a.webp', alt: null, width: 800, height: 600 }], decor: { ...decor, strokes: [] } });
    renderWithProviders(<FeedCard item={pictured} />);
    expect(screen.queryByTestId('post-paper')).toBeNull();
    expect(getComputedStyle(screen.getByTestId('post-strip')).backgroundColor).toBe(rgb(paperColors(decor.paper).sheet));
    expect(faceOf(screen.getByTestId('post-strip-words'))).toContain(writingFace('typewriter', 'Li gund')!.family);
  });
});

/** The face a piece of writing is set in. */
const faceOf = (el: HTMLElement): string => el.style.fontFamily;

/** A colour as the browser reports it back. */
function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
