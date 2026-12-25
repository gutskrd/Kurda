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
vi.mock('expo-file-system/legacy', () => ({ FileSystemUploadType: { BINARY_CONTENT: 0 }, uploadAsync: async () => ({ status: 500, body: '' }) }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { NO_ENGAGEMENT } from '../feed/types';
import { navigation } from '../play/testing/navigation';
import { chooseWay, waysOpen } from '../testing/postSheet';
import { tapSticker } from '../testing/stickers';
import type { Comment, ImagePost } from './types';
import { MemeDetailScreen } from './MemeDetailScreen';

patchReactNativeWeb({ reduceMotion: true });

type Button = { text: string; style?: string; onPress?: () => void };
let alert: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda' };
  alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const at = new Date(Date.now() - 2 * 3_600_000).toISOString();
const PICTURE: ImagePost = {
  id: 'i1',
  authorId: 'me',
  authorRole: 'user',
  imageMediaId: 'm1',
  imageUrl: 'https://cdn.test/i1.webp',
  caption: 'Newroz',
  category: 'meme',
  language: null,
  viewCount: 0,
  reactionCount: 0,
  commentCount: 1,
  createdAt: at,
  updatedAt: at,
};
const comment = (id: string, over: Partial<Comment> = {}): Comment => ({
  id,
  postId: 'i1',
  authorId: 'me',
  authorRole: 'user',
  author: { id: 'me', username: 'rojda', avatarUrl: null },
  parentCommentId: null,
  depth: 0,
  body: `comment ${id}`,
  status: 'visible',
  replyCount: 0,
  createdAt: at,
  updatedAt: at,
  ...over,
});

function open(routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient({
    'GET /images/i1': ok(PICTURE),
    'GET /posts/image/i1/engagement': ok({ engagement: { ...NO_ENGAGEMENT, reacted: { count: 3, latest: [{ reaction: '👍', face: null, faceId: null }] } } }),
    'GET /images/i1/comments?sort=newest': ok({ comments: [comment('c1', { replyCount: 1 })] }),
    ...routes,
  });
  testAuth.client = client;
  const onExit = vi.fn();
  renderWithProviders(<MemeDetailScreen postId="i1" onExit={onExit} />);
  return { client, onExit };
}

describe('a picture’s comments', () => {
  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('are counted short over the thread at %i, and in full for a screen reader', async (n, shown, whole) => {
    open({ 'GET /images/i1': ok({ ...PICTURE, commentCount: n }) });
    const heading = await screen.findByText(`${shown} comments`);
    expect(heading.getAttribute('aria-label')).toBe(`${whole} comments`);
    expect(screen.getByRole('button', { name: `${whole} comments` })).toBeTruthy();
  });

  it('are where its comments pill goes on its own page, with the box ready to write in', async () => {
    open();
    const pill = await screen.findByRole('button', { name: '1 comment' });
    const box = screen.getByLabelText('Add a comment…');
    expect(document.activeElement).not.toBe(box);
    fireEvent.click(pill);
    expect(document.activeElement).toBe(box);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('show twenty at a time, the older ones a page further on Show more, until the first', async () => {
    const page = Array.from({ length: 20 }, (_, i) => comment(`c${i}`, { body: `comment ${i}` }));
    const { client } = open({
      'GET /images/i1/comments?sort=newest': ok({ comments: page }),
      'GET /images/i1/comments?offset=20&sort=newest': ok({ comments: [comment('c20', { body: 'the first comment' })] }),
    });
    await screen.findByText('comment 19');
    expect(screen.queryByText('the first comment')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show more comments' }));
    });
    expect(await screen.findByText('the first comment')).toBeTruthy();
    // A short page was the thread’s start: nothing more to ask for.
    expect(screen.queryByRole('button', { name: 'Show more comments' })).toBeNull();
    expect(client.calls.filter((c) => c.path.startsWith('/images/i1/comments'))).toHaveLength(2);
  });

  it('say who and when in words, and open their replies from the picture’s own thread', async () => {
    open({ 'GET /images/comments/c1/replies?limit=50': ok({ comments: [comment('r1', { parentCommentId: 'c1', depth: 1, body: 'a reply' })] }) });
    expect(await screen.findByRole('button', { name: 'rojda, open profile' })).toBeTruthy();
    // The picture's own time, beside what kind of post it is at its top, then the comment's.
    expect(screen.getByText(/ · 2h ago$/)).toBeTruthy();
    expect(screen.getAllByText('2h ago')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 reply' }));
    expect(await screen.findByText('a reply')).toBeTruthy();
  });

  it('delete your own through the picture’s path, and come back when that fails', async () => {
    const { client } = open({ 'DELETE /images/comments/c1': fail({ status: 500, kind: 'server' }) });
    await screen.findByText('comment c1');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const buttons = (alert.mock.calls[0] as [string, string, Button[]])[2];
    await act(async () => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(client.calls.find((c) => c.method === 'DELETE')?.path).toBe('/images/comments/c1');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    // It had a reply, so it was briefly a placeholder; now it is back.
    expect(screen.getByText('comment c1')).toBeTruthy();
  });
});

describe('a picture that cannot be read', () => {
  /* A deleted picture will not come back on a retry, so its old link leads back instead. */
  it('says a deleted picture is gone and offers the way back, not a retry', async () => {
    const { onExit } = open({ 'GET /images/i1': fail({ status: 404, kind: 'client', message: 'not found' }) });
    expect(await screen.findByText('That picture couldn’t be found.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    fireEvent.click(screen.getByText('Back'));
    expect(onExit).toHaveBeenCalled();
  });

  it('says why it could not be read otherwise, and tries again', async () => {
    let calls = 0;
    open({ 'GET /images/i1': () => (++calls === 1 ? fail({ status: 500, kind: 'server' }) : ok(PICTURE)) });
    expect(await screen.findByText('Something went wrong on our end. Please try again shortly.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('comment c1')).toBeTruthy();
  });
});

describe('your own picture', () => {
  it('is deleted from its menu with the website’s call — no Edit, since a caption is not edited here — and the page closes', async () => {
    const { client, onExit } = open({ 'DELETE /images/i1': ok({ ok: true }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Delete post']);
    chooseWay('Delete post');
    expect(alert.mock.calls[0]?.slice(0, 2)).toEqual(['Delete this post?', 'This can’t be undone.']);
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    act(() => (alert.mock.calls[0] as [string, string, Button[]])[2].find((b) => b.text === 'Delete')!.onPress!());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'DELETE')?.path).toBe('/images/i1');
  });
});

describe('a sticker as a comment', () => {
  it('is posted with one tap and shown as it is, and gives its place to Send once words are typed', async () => {
    const { client } = open({ 'POST /images/i1/comments': ok(comment('new', { body: null, sticker: 'hamo', author: undefined })) });
    await screen.findByText('comment c1');
    await tapSticker('comment-sticker', 'hamo');
    expect(await screen.findByTestId('sticker-hamo')).toBeTruthy();
    expect(client.calls.filter((c) => c.method === 'POST' && c.path === '/images/i1/comments').map((c) => c.body)).toEqual([{ sticker: 'hamo' }]);
    // With words in the box, Send stands there instead.
    fireEvent.change(screen.getByPlaceholderText('Add a comment…'), { target: { value: 'Spas' } });
    expect(screen.queryByTestId('comment-sticker')).toBeNull();
  });

  it('answers a comment as a reply to it', async () => {
    const { client } = open({
      'POST /images/i1/comments': ok(comment('new', { body: null, sticker: 'xezo', parentCommentId: 'c1', depth: 1 })),
      'GET /images/comments/c1/replies?limit=50': ok({ comments: [] }),
    });
    fireEvent.click(await screen.findByTestId('comment-reply-c1'));
    await tapSticker('comment-sticker', 'xezo');
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'POST' && c.path === '/images/i1/comments').map((c) => c.body)).toEqual([{ sticker: 'xezo', parentId: 'c1' }]));
  });
});
