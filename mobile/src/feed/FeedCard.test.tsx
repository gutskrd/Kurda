// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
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
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { onPostDeleted, type DeletedPost } from '../composer/postDeleted';
import { DEFAULT_PAPER, paperColors, paperOfPost, writingFace } from '@kurda/shared';
import { DOUBLE_TAP_MS, FeedCard } from './FeedCard';
import { NO_ENGAGEMENT, type FeedItem } from './types';
import { watchDialogs } from '../testing/dialogs';
import { chooseWay, waysOpen } from '../testing/postSheet';
import { choosePetal, holdDown, petals, withWheel } from '../testing/wheel';
import { resetWheel } from '../theme/Wheel';
import { clipboardStub } from '../reports/testing/stubs';
import { unhideBlocked } from '../social/blocks';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...testAuth.user, id: 'me' };
});
afterEach(() => {
  cleanup();
  resetWheel();
  forgetReach();
  localStorage.clear();
  vi.restoreAllMocks();
});

const reacted = (count: number) => ({ ...NO_ENGAGEMENT, reacted: { count, latest: [{ reaction: '👍' as const, face: null, faceId: null }] } });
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
  engagement: NO_ENGAGEMENT,
  ...over,
});

/** What the server was asked to change; a page of posts also reads the reader’s own faces. */
const changes = (client: ReturnType<typeof fakeClient>): string[] => client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);

describe('your own post on the wall', () => {
  it('has Edit, who may reply and Delete in its round menu, which does not open the post', async () => {
    renderWithProviders(withWheel(<FeedCard item={item()} />));
    await holdDown(screen.getByRole('button', { name: 'Post: Şev' }));
    expect(petals()).toEqual(['react', 'comment', 'share', 'save', 'edit', 'replies', 'delete', 'more']);
    choosePetal('more');
    expect(waysOpen()).toEqual(['Edit post', 'Who can reply', 'Delete post']);
    expect(navigation.navigate).not.toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
  });

  it('deletes a picture with the website’s call, once confirmed, and tells the lists', async () => {
    const heard: DeletedPost[] = [];
    const stop = onPostDeleted((p) => heard.push(p));
    const client = fakeClient({ 'DELETE /images/i1': ok({ ok: true }) });
    testAuth.client = client;
    const dialogs = watchDialogs();
    renderWithProviders(withWheel(<FeedCard item={item({ key: 'image:i1', id: 'i1', targetType: 'image', kind: 'meme', title: null })} />));
    await holdDown(screen.getByRole('button', { name: /^Meme/ }));
    // A picture's caption is not edited on the phone.
    expect(petals()).not.toContain('edit');
    choosePetal('delete');
    expect(dialogs.message(0)).toBe('This can’t be undone.');
    expect(changes(client)).toEqual([]);
    dialogs.press(0, 'Delete');
    await waitFor(() => expect(heard).toEqual([{ targetType: 'image', id: 'i1' }]));
    expect(changes(client)).toEqual(['DELETE /images/i1']);
    stop();
  });

  it('offers none of it on somebody else’s', async () => {
    renderWithProviders(withWheel(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />));
    await holdDown(screen.getByRole('button', { name: 'Post: Şev' }));
    expect(petals()).not.toEqual(expect.arrayContaining(['delete']));
  });

  it('says calmly that a post is being checked, and cannot be passed on until it is', () => {
    renderWithProviders(
      <FeedCard item={item({ kind: 'gotin', title: null, excerpt: 'Newroz', images: [{ url: 'https://media.test/private/p.webp', alt: null, width: 800, height: 600 }], review: 'held' })} />,
    );
    expect(screen.getByText('Being checked')).toBeTruthy();
    expect(screen.getByText('Only you can see this until it’s checked. It usually takes a few hours.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share this post' })).toBeNull();
    // Reacting to your own and commenting on it stay where they were.
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByTestId('post-comment')).toBeTruthy();
  });

  it('shows nothing of the kind once a post is cleared', () => {
    renderWithProviders(<FeedCard item={item()} />);
    expect(screen.queryByText('Being checked')).toBeNull();
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeTruthy();
  });
});

describe('a post in the chain', () => {
  it('shows what stands on the first of its pages, and leaves the photo and the poll of the later ones to them', () => {
    const poll = { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 0, endsAt: new Date(Date.now() + 3_600_000).toISOString(), ended: false, mine: null, canVote: true };
    const sheet = { strokes: [], notes: [] };
    const images = [{ url: 'https://cdn.test/1.webp', alt: 'Pira Delal', width: 800, height: 600 }];
    const mixed = { title: null, excerpt: 'Yek', pages: 3, images, imageUrl: images[0]!.url, poll };
    renderWithProviders(<FeedCard item={item({ ...mixed, decor: { paper: DEFAULT_PAPER, ...sheet, pages: [{ ...sheet, picture: 0 }, { ...sheet, poll: true }] } })} />);
    expect(screen.getByText('Yek')).toBeTruthy();
    expect(screen.queryByLabelText(/Pira Delal/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vote for Çay' })).toBeNull();
    cleanup();
    renderWithProviders(<FeedCard item={item({ ...mixed, decor: { paper: DEFAULT_PAPER, ...sheet, picture: 0, pages: [{ ...sheet, poll: true }, sheet] } })} />);
    expect(screen.getByLabelText(/Pira Delal/)).toBeTruthy();
  });

  it('says that it is somebody’s first', () => {
    renderWithProviders(<FeedCard item={item({ firstPost: true })} />);
    expect(screen.getByText(/^First post · /)).toBeTruthy();
  });

  it('says who and when on one line, the words before the picture, and keeps its numbers in the pills', () => {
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
          engagement: reacted(9224),
        })}
      />,
    );
    expect(screen.getByRole('button', { name: 'rojda' })).toBeTruthy();
    // Beside the name stands only when: the post itself shows what it is, and its tags what it is about.
    expect(screen.getByText(/^(\w+ ago|\d+ \w+|\w+ \d+)/)).toBeTruthy();
    expect(screen.queryByText(/Meme/)).toBeNull();
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reactions (9,224)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '36 comments' })).toBeTruthy();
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
  ])('shows %i comments as %s on one line, and says the whole number', (n, shown, whole) => {
    renderWithProviders(
      <FeedCard
        item={item({
          author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null },
          commentCount: n,
        })}
      />,
    );
    expect(getComputedStyle(screen.getByText(shown)).whiteSpace).toBe('nowrap');
    expect(screen.getByRole('button', { name: `${whole} comments` })).toBeTruthy();
    // The reaction, share and gift beside it keep no number.
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give a gift' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeTruthy();
  });

  it('lays each pill out from the right in Soranî, with the count in its own digits', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderWithProviders(<FeedCard item={item({ commentCount: 3400 })} />);
    const count = await screen.findByText('٣٫٤K');
    const pill = count.closest('[role="button"]') as HTMLElement;
    expect(getComputedStyle(pill).flexDirection).toBe('row-reverse');
    expect(pill.getAttribute('aria-label')).toContain('٣٬٤٠٠');
  });

  it('shows no number where there is none yet', () => {
    renderWithProviders(<FeedCard item={item()} />);
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.queryByTestId('post-reacted')).toBeNull();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('opens a post one short moment after a single tap, and not at all on two', async () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<FeedCard item={item()} />);
    const words = screen.getByRole('button', { name: 'Post: Şev' });
    fireEvent.click(words);
    expect(navigation.navigate).not.toHaveBeenCalled();
    await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
    navigation.navigate.mockReset();
    // Two taps inside the window are a reaction (PostReactions.test.tsx).
    fireEvent.click(words);
    fireEvent.click(words);
    await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('shows the poll and the quoted post under the words', () => {
    const poll = { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 0, endsAt: '2099-01-01T00:00:00Z', ended: false, mine: null, canVote: true };
    renderWithProviders(<FeedCard item={item({ poll, quoted: { gone: true, id: 'q1' } })} />);
    expect(screen.getByRole('button', { name: 'Vote for Çay' })).toBeTruthy();
    expect(screen.getByTestId('quote-card').textContent).toBe('This post is unavailable.');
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
    for (const pill of ['post-react', 'post-comment', 'post-save', 'post-share']) {
      expect(reachOf(pill)).toEqual({ top: 6, bottom: 6, left: 4, right: 4 });
    }
  });

  it('makes the author’s name a link of its own, which opens their profile', () => {
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('link', { name: 'azad' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u-azad' });
  });

  it('sets the Hevalo+ seal after a member’s name', () => {
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null, member: true } })} />);
    expect(screen.getByLabelText('Hevalo+ member').previousElementSibling?.textContent).toBe('azad');
  });

  it('opens the same sheet from the ⋯, with Report and Block on somebody else’s', () => {
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Edit post', 'Who can reply', 'Delete post']);
    cleanup();
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Report', 'Block azad']);
    chooseWay('Report');
    expect(navigation.navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: expect.objectContaining({ blockable: { userId: 'u-azad', name: 'azad' }, post: expect.objectContaining({ authorId: 'u-azad' }) }),
    });
  });

  it('copies the post’s website link, and says so on the button', async () => {
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(clipboardStub.text).toBe('https://hevalo.app/library/p1');
  });

  it('blocks the author once asked, and the post leaves the wall at once', async () => {
    const client = fakeClient({ 'POST /friends/u-baran/block': ok({ ok: true }) });
    testAuth.client = client;
    const dialogs = watchDialogs();
    renderWithProviders(<FeedCard item={item({ author: { id: 'u-baran', username: 'baran', displayName: null, avatarUrl: null } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    chooseWay('Block baran');
    expect(dialogs.title(0)).toBe('Block baran?');
    expect(dialogs.choices(0)).toEqual(['Cancel', 'Block']);
    expect(changes(client)).toEqual([]);
    dialogs.press(0, 'Block');
    expect(screen.queryByText('Şev')).toBeNull();
    await waitFor(() => expect(changes(client)).toEqual(['POST /friends/u-baran/block']));
    unhideBlocked('u-baran');
  });

  it('gives no link to a post still being checked, and no Block for a gone account', () => {
    renderWithProviders(
      <FeedCard item={item({ review: 'held', author: { id: 'u-gone', username: 'gone', displayName: null, avatarUrl: null, unavailable: true } })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Report']);
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
  });
});

describe('a post written on paper', () => {
  const decor = {
    paper: { style: 'grid' as const, tone: 'rose' as const, ink: 'plum' as const, font: 'typewriter' as const },
    strokes: [{ tool: 'pen' as const, color: 'plum' as const, width: 6, points: [100, 300, 400, 320] }],
    notes: [],
  };

  it('is on a ready-made paper where its writer chose none, its title on the sheet with it', () => {
    renderWithProviders(<FeedCard item={item({ decor: null })} />);
    const sheet = screen.getByTestId('post-paper');
    expect(within(sheet).getByTestId('post-paper-words').textContent).toBe('Şev e…');
    expect(within(sheet).getByText('Şev')).toBeTruthy();
    expect(getComputedStyle(sheet).backgroundColor).toBe(rgb(paperColors(paperOfPost({ id: item({}).id })).sheet));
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
