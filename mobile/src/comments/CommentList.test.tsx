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
vi.mock('expo-clipboard', () => import('../reports/testing/stubs'));
vi.mock('../theme/actionSheet', () => ({ showActions: vi.fn() }));
import { StyleSheet, type ViewStyle } from 'react-native';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { navigation } from '../play/testing/navigation';
import { forgetReach, pressablePropsOf, reachOf } from '../testing/reach';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { showActions } from '../theme/actionSheet';
import { CommentList } from './CommentList';
import type { ThreadComment, ThreadState } from './thread';
import type { CommentThread } from './useCommentThread';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me' };
});
afterEach(() => {
  testAuth.client = fakeClient();
  cleanup();
  forgetReach();
  localStorage.clear();
  vi.restoreAllMocks();
});

/*
 * The gaps a thread is laid out with, which reaches share: Reply to Report, picture to text, one comment to the
 * next, and the text column's 2 between lines.
 */
const ACTIONS_GAP = 16;
const FACE_GAP = 8;
const COMMENT_TOP = 12;
const LINE_GAP = 2;

interface Slop {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const comment = (over: Partial<ThreadComment> = {}): ThreadComment => ({
  id: 'c1',
  postId: 'p1',
  authorId: 'u2',
  authorRole: 'member',
  author: { id: 'u2', username: 'rojda', avatarUrl: null },
  parentCommentId: null,
  depth: 0,
  body: 'Pir xweş e',
  status: 'visible',
  replyCount: 0,
  createdAt: '2026-10-19T10:00:00Z',
  ...over,
});

function thread(state: ThreadState, failed: string | null = null): CommentThread {
  return {
    surface: 'library',
    state,
    failed,
    loadingReplies: [],
    older: 'end',
    loadOlder: vi.fn(async () => undefined),
    replyingTo: null,
    inputRef: { current: null },
    load: vi.fn(async () => undefined),
    showReplies: vi.fn(async () => undefined),
    reply: vi.fn(),
    cancelReply: vi.fn(),
    confirmDelete: vi.fn(),
    send: vi.fn(async () => true),
    retry: vi.fn(),
    discard: vi.fn(),
    unsentNow: () => 0,
  };
}

function show(state: ThreadState): void {
  renderWithProviders(<CommentList thread={thread(state)} onReport={vi.fn()} />);
}

const slop = (name: string): Slop => ({ top: 0, bottom: 0, left: 0, right: 0, ...(reachOf(name) as Partial<Slop>) });

/** The style a pressable is drawn with at rest, flattened. */
function drawn(name: string): ViewStyle {
  const { style } = pressablePropsOf(name);
  return StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style) ?? {};
}

describe('a comment’s controls', () => {
  it('each reach a fingertip’s 44 at least, with the heart at the far end of the line', () => {
    show({ top: [comment({ replyCount: 2 })], replies: {} });
    const reply = slop('comment-reply-c1');
    expect(reply).toEqual({ top: 12, bottom: 8, left: FACE_GAP / 2, right: 8 });
    expect(slop('comment-like-c1')).toEqual({ top: 12, bottom: 8, left: 8, right: 8 });
    // A 16pt line drawn 4 taller above and below, then reached to 44.
    expect(drawn('comment-reply-c1').paddingVertical).toBe(4);
    expect(16 + 2 * 4 + reply.top + reply.bottom).toBe(44);
    // Report is no longer a word on the line: holding the comment offers it.
    expect(() => reachOf('comment-report-c1')).toThrow();
  });

  it('keeps “Show replies” clear of Reply above it', () => {
    show({ top: [comment({ replyCount: 2 })], replies: {} });
    const more = slop('comment-more-c1');
    expect(more).toEqual({ top: 8, bottom: 8, left: 0, right: 0 });
    const apart = LINE_GAP + Number(drawn('comment-more-c1').marginTop);
    expect(slop('comment-reply-c1').bottom + more.top).toBeLessThanOrEqual(apart);
    // Drawn 24 tall (its line and 4 above and below), reached to 40.
    expect(16 + 2 * Number(drawn('comment-more-c1').paddingVertical) + more.top + more.bottom).toBe(40);
  });

  it('shares the gap between the picture and the words, and reaches no further up than the line above leaves it', () => {
    show({ top: [comment()], replies: {} });
    const face = slop('comment-face-c1');
    const name = slop('rojda, open profile');
    // A 32pt picture, a fingertip up and down and away from the words; half the gap toward them.
    expect(face).toEqual({ top: 8, bottom: 8, left: 8, right: FACE_GAP / 2 });
    expect(name).toEqual({ top: 4, bottom: 12, left: 4, right: 4 });
    expect(face.right + name.left).toBe(FACE_GAP);
    expect(slop('comment-reply-c1').left + face.right).toBe(FACE_GAP);
  });

  it('starts the next comment, and a reply, where the last line’s reach ends', () => {
    show({
      top: [comment({ replyCount: 1 }), comment({ id: 'c2', author: { id: 'u3', username: 'azad', avatarUrl: null }, authorId: 'u3' })],
      replies: { c1: [comment({ id: 'r1', parentCommentId: 'c1', depth: 1 })] },
    });
    // The reply's picture sits under the line of Reply and Report it answers.
    expect(slop('comment-face-r1')).toEqual({ top: 4, bottom: 12, left: 12, right: FACE_GAP / 2 });
    expect(slop('comment-reply-c1').bottom + slop('comment-face-r1').top).toBe(COMMENT_TOP);
    // The next comment's name, under the reply's last line.
    expect(slop('comment-reply-r1').bottom + slop('azad, open profile').top).toBe(COMMENT_TOP);
    // A reply's open branch has no “Show replies” of its own.
    expect(() => reachOf('comment-more-c1')).toThrow();
  });

  it('names a commenter by the name they chose, and opens their profile under it', () => {
    show({ top: [comment({ author: { id: 'u2', username: 'rojda', displayName: 'Rojda Amed', avatarUrl: null } })], replies: {} });
    expect(screen.getByRole('button', { name: 'Rojda Amed, open profile' }).textContent).toBe('Rojda Amed');
    expect(screen.queryByLabelText('Hevalo+ member')).toBeNull();
  });

  it('sets the Hevalo+ seal after a member’s name', () => {
    show({ top: [comment({ author: { id: 'u2', username: 'rojda', avatarUrl: null, member: true } })], replies: {} });
    expect(screen.getByLabelText('Hevalo+ member').previousElementSibling?.textContent).toBe('rojda');
  });

  it('puts your own Delete beside Reply, meeting it in the middle of the gap between them', () => {
    show({ top: [comment({ authorId: 'me', author: { id: 'me', username: 'rojda', avatarUrl: null } })], replies: {} });
    expect(slop('comment-delete-c1')).toEqual({ top: 12, bottom: 8, left: 8, right: 8 });
    expect(slop('comment-reply-c1').right + slop('comment-delete-c1').left).toBe(ACTIONS_GAP);
  });

  it('mirrors the picture’s side and Reply’s in Soranî, where a comment starts on the right', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    show({ top: [comment()], replies: {} });
    await waitFor(() => expect(slop('comment-face-c1')).toEqual({ top: 8, bottom: 8, left: FACE_GAP / 2, right: 8 }));
    expect(slop('comment-reply-c1')).toEqual({ top: 12, bottom: 8, left: 8, right: FACE_GAP / 2 });
  });
});

describe('a comment’s replies', () => {
  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('offers %i replies as %s, and says how many in full', (n, shown, whole) => {
    show({ top: [comment({ replyCount: n })], replies: {} });
    expect(screen.getByText(`Show ${shown} replies`)).toBeTruthy();
    expect(screen.getByRole('button', { name: `Show ${whole} replies` })).toBeTruthy();
  });
});

describe('a thread that could not be read', () => {
  it('says why and offers to try again, rather than loading for ever', () => {
    const t = thread({ top: null, replies: {} }, 'Can’t reach Hevalo right now.');
    renderWithProviders(<CommentList thread={t} onReport={vi.fn()} />);
    expect(screen.getByText('Can’t reach Hevalo right now.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(t.load).toHaveBeenCalled();
  });
});

describe('a comment’s heart', () => {
  it('fills at once, sends the state wanted, and keeps the server’s count', async () => {
    const client = fakeClient({
      'POST /comments/library/c1/like': (body) => ok({ on: (body as { on: boolean }).on, likes: (body as { on: boolean }).on ? 4 : 3, liked: (body as { on: boolean }).on }),
    });
    testAuth.client = client;
    show({ top: [comment({ likes: 3, liked: false })], replies: {} });

    fireEvent.click(screen.getByRole('button', { name: 'Like (3)' }));
    expect(screen.getByRole('button', { name: 'Unlike (4)' })).toBeTruthy();
    await waitFor(() => expect(client.calls).toEqual([{ method: 'POST', path: '/comments/library/c1/like', body: { on: true } }]));

    fireEvent.click(screen.getByRole('button', { name: 'Unlike (4)' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Like (3)' })).toBeTruthy());
    await waitFor(() => expect(client.calls[1]?.body).toEqual({ on: false }));
  });
});

describe('holding a comment', () => {
  it('offers its words to copy and Report on someone else’s, and the same to a screen reader', () => {
    const onReport = vi.fn();
    renderWithProviders(<CommentList thread={thread({ top: [comment()], replies: {} })} onReport={onReport} />);
    pressablePropsOf('comment-words-c1').onLongPress?.({} as never);
    const offered = vi.mocked(showActions).mock.calls.at(-1)![0];
    expect(offered.actions.map((a) => a.label)).toEqual(['Copy', 'Report this comment']);
    offered.actions[1]!.onPress();
    expect(onReport).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
    expect(pressablePropsOf('comment-words-c1').accessibilityActions?.map((a) => a.name)).toEqual(['copy', 'report']);
  });

  it('offers Delete in place of Report on your own, and nothing on a removed one', () => {
    const mine = thread({ top: [comment({ authorId: 'me', author: { id: 'me', username: 'rojda', avatarUrl: null } }), comment({ id: 'c2', status: 'removed', body: null })], replies: {} });
    renderWithProviders(<CommentList thread={mine} onReport={vi.fn()} />);
    pressablePropsOf('comment-words-c1').onLongPress?.({} as never);
    const offered = vi.mocked(showActions).mock.calls.at(-1)![0];
    expect(offered.actions.map((a) => a.label)).toEqual(['Copy', 'Delete']);
    offered.actions[1]!.onPress();
    expect(mine.confirmDelete).toHaveBeenCalled();
    expect(pressablePropsOf('comment-words-c2').onLongPress).toBeUndefined();
  });
});

describe('a comment that mentions people', () => {
  const said = comment({ body: '@rojda û @berfin, werin', mentions: [{ name: 'rojda', userId: 'me' }, { name: 'berfin', userId: 'u5' }] });

  it('opens each from their name, and offers them to a screen reader beside what holding the comment does', () => {
    show({ top: [said], replies: {} });
    expect(screen.getAllByRole('link').map((name) => name.textContent)).toEqual(['@rojda', '@berfin']);
    fireEvent.click(screen.getByRole('link', { name: '@berfin' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u5' });
    expect(pressablePropsOf('comment-words-c1').accessibilityActions?.map((a) => a.name)).toEqual(['copy', 'mention', 'report', 'person me', 'person u5']);
  });

  it('lets whoever is mentioned take their own name out of it, and nobody else', async () => {
    const client = fakeClient({ 'PUT /mentions/comment/c1': ok({ ok: true }) });
    testAuth.client = client;
    show({ top: [said, comment({ id: 'c2', body: '@berfin', mentions: [{ name: 'berfin', userId: 'u5' }] })], replies: {} });
    (pressablePropsOf('comment-words-c2').onLongPress as () => void)();
    expect(vi.mocked(showActions).mock.lastCall?.[0].actions.map((a) => a.label)).toEqual(['Copy', 'Report this comment']);
    (pressablePropsOf('comment-words-c1').onLongPress as () => void)();
    const offered = vi.mocked(showActions).mock.lastCall![0].actions;
    expect(offered.map((a) => a.label)).toEqual(['Copy', 'Remove my mention', 'Report this comment']);
    act(() => offered[1]!.onPress());
    expect(client.calls).toEqual([{ method: 'PUT', path: '/mentions/comment/c1', body: { shown: false } }]);
    await waitFor(() => expect(screen.getAllByRole('link').map((name) => name.textContent)).toEqual(['@berfin', '@berfin']));
  });
});

describe('a sticker as a comment', () => {
  it('stands large with no words, and holding it offers to keep it, never to copy it', () => {
    show({ top: [comment({ body: null, sticker: 'logo' })], replies: {} });
    expect(screen.getByRole('img', { name: 'Sticker: Hevalo looks at you' })).toBeTruthy();
    (pressablePropsOf('comment-words-c1').onLongPress as () => void)();
    expect(vi.mocked(showActions).mock.lastCall?.[0].actions.map((a) => a.label)).toEqual(['Add to favourites', 'Report this comment']);
  });

  it('is gone with its comment once that was removed', () => {
    show({ top: [comment({ body: null, sticker: 'logo', status: 'removed', replyCount: 1 })], replies: {} });
    expect(screen.queryByTestId('sticker-logo')).toBeNull();
  });
});
