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
// The voice recorder and player render, but nothing here records or plays; a test can have the microphone refused.
const microphone = vi.hoisted(() => ({ granted: true }));
vi.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: async () => ({ granted: microphone.granted, canAskAgain: false }),
  getRecordingPermissionsAsync: async () => ({ granted: microphone.granted, canAskAgain: false }),
  setAudioModeAsync: async () => undefined,
  useAudioRecorder: () => ({ prepareToRecordAsync: async () => undefined, record: () => undefined, stop: async () => undefined, uri: null }),
  useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0 }),
  useAudioPlayer: () => ({ play: () => undefined, pause: () => undefined, seekTo: async () => undefined }),
  useAudioPlayerStatus: () => ({ playing: false, currentTime: 0, duration: 0 }),
}));
vi.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  uploadAsync: async () => ({ status: 500, body: '' }),
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { resetWaitingComments, waitingUnder } from '../comments/waiting';
import { NO_ENGAGEMENT, type PostEngagement } from '../feed/types';
import { navigation } from '../play/testing/navigation';
import type { ApiResult } from '../api/types';
import { onPostDeleted, type DeletedPost } from '../composer/postDeleted';
import type { LibraryComment, LibraryPost } from './types';
import { DEFAULT_PAPER, PAGE_BREAK, paperColors, paperOfPost, writingFace } from '@kurda/shared';
import { LibraryPostScreen } from './LibraryPostScreen';
import * as VoicePlayer from './VoicePlayer';
import { watchNotices } from '../testing/notices';
import { watchDialogs } from '../testing/dialogs';
import { chooseWay, waysOpen } from '../testing/postSheet';
import { unhideBlocked } from '../social/blocks';

vi.mock('./VoicePlayer', async (original) => ({ ...(await original<typeof VoicePlayer>()), commentVoice: vi.fn(() => null) }));

/** Hold something down for longer than a tap, as a finger would. */
async function hold(target: HTMLElement) {
  fireEvent.mouseDown(target, { button: 0, buttons: 1 });
  await act(() => new Promise((r) => setTimeout(r, 600)));
  fireEvent.mouseUp(target, { button: 0 });
}

patchReactNativeWeb({ reduceMotion: true });

type Button = { text: string; style?: string; onPress?: () => void };
let alert: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  navigation.navigate.mockReset();
  microphone.granted = true;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda', profilePhotoUrl: null };
  alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  goOnline();
  resetWaitingComments();
  localStorage.clear();
  vi.restoreAllMocks();
});

const MIN = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const POST: LibraryPost = {
  id: 'p1',
  authorId: 'me',
  authorRole: 'user',
  type: 'story',
  title: 'Rovî û Gur',
  body: 'Carekê hebû…',
  audioMediaId: null,
  audioUrl: null,
  language: 'ku',
  status: 'published',
  viewCount: 3,
  commentCount: 3,
  createdAt: ago(60 * MIN),
  updatedAt: ago(60 * MIN),
  publishedAt: ago(60 * MIN),
  media: [],
};

const azad = { id: 'u-azad', username: 'azad', avatarUrl: 'https://cdn.test/azad.webp' };
const me = { id: 'me', username: 'rojda', avatarUrl: null };

const comment = (id: string, over: Partial<LibraryComment> = {}): LibraryComment => ({
  id,
  postId: 'p1',
  authorId: azad.id,
  authorRole: 'user',
  author: azad,
  parentCommentId: null,
  depth: 0,
  body: `comment ${id}`,
  audioMediaId: null,
  audioUrl: null,
  status: 'visible',
  replyCount: 0,
  createdAt: ago(5 * MIN),
  updatedAt: ago(5 * MIN),
  ...over,
});

const THREAD = 'GET /library/posts/p1/comments?sort=newest';
const REPLIES = 'GET /library/comments/c1/replies?limit=50';

function open(routes: Parameters<typeof fakeClient>[0] = {}, comments: LibraryComment[] = [], page?: number) {
  const client = fakeClient({ 'GET /library/posts/p1': ok(POST), [THREAD]: ok({ comments }), ...routes });
  testAuth.client = client;
  const onExit = vi.fn();
  renderWithProviders(<LibraryPostScreen postId="p1" page={page} onExit={onExit} />);
  return { client, onExit };
}

/** A reply the test holds back, to look at the thread while it is on its way. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/** The buttons of the one alert shown, and its title and message. */
function shownAlert(): { title: string; message: string; buttons: Button[] } {
  expect(alert).toHaveBeenCalledTimes(1);
  const [title, message, buttons] = alert.mock.calls[0] as [string, string, Button[] | undefined];
  return { title, message, buttons: buttons ?? [] };
}

const type = (text: string) => fireEvent.change(screen.getByPlaceholderText('Add a comment…'), { target: { value: text } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

describe('the post’s author', () => {
  it('says who wrote the post and when, under its title, and opens their profile', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, authorId: azad.id, author: azad }) }, []);
    const by = await screen.findByTestId('library-post-author');
    expect(by.getAttribute('aria-label')).toBe('azad, open profile');
    expect(by.textContent).toContain('azad');
    expect(by.textContent).toContain('1h ago');
    fireEvent.click(by);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u-azad' });
  });
});

describe('writing a comment', () => {
  it('draws none of the comments above it again', async () => {
    const spoken = (id: string) => comment(id, { body: null, audioMediaId: `a-${id}`, audioUrl: `https://cdn.test/${id}.m4a` });
    open({}, [spoken('c1'), spoken('c2')]);
    await waitFor(() => expect(VoicePlayer.commentVoice).toHaveBeenCalledTimes(2));
    vi.mocked(VoicePlayer.commentVoice).mockClear();
    for (const words of ['S', 'Si', 'Silav']) type(words);
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLInputElement).value).toBe('Silav');
    expect(VoicePlayer.commentVoice).not.toHaveBeenCalled();
  });
});

describe('the post’s tags', () => {
  it('stand under it, and a post that asks people to meet says how to do so safely', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, tags: ['meetup', 'music'] }) }, []);
    const tags = await screen.findByTestId('post-tags');
    expect(tags.textContent).toBe('Meet-upMusic');
    expect(screen.getByTestId('meet-note').textContent).toBe('Meet in public and tell someone.');
    cleanup();
    open({ 'GET /library/posts/p1': ok({ ...POST, tags: ['music'] }) }, []);
    expect((await screen.findByTestId('post-tags')).textContent).toBe('Music');
    expect(screen.queryByTestId('meet-note')).toBeNull();
  });
});

/* The website's page has the wall's row under the post and says how often it was read; so does the phone's. */
describe('the post’s own row', () => {
  const ENGAGEMENT = 'GET /posts/library/p1/engagement';
  const reacted = (count: number): PostEngagement => ({ ...NO_ENGAGEMENT, reacted: { count, latest: [{ reaction: '👍', face: null, faceId: null }] } });

  it('says how often it was read, and shows its reactions and comments as the wall does', async () => {
    open({ [ENGAGEMENT]: ok({ engagement: reacted(4) }) });
    expect(await screen.findByText('3 reads')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Reactions (4)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '3 comments' })).toBeTruthy();
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('writes %i reads and comments as %s, and says them whole', async (n, shown, whole) => {
    open({ 'GET /library/posts/p1': ok({ ...POST, viewCount: n, commentCount: n }), [ENGAGEMENT]: ok({ engagement: reacted(n) }) });
    const reads = await screen.findByText(`${shown} reads`);
    expect(reads.getAttribute('aria-label')).toBe(`${whole} reads`);
    expect(getComputedStyle(reads).whiteSpace).toBe('nowrap');
    expect(screen.getByText(`${shown} comments`).getAttribute('aria-label')).toBe(`${whole} comments`);
    expect(await screen.findByRole('button', { name: `Reactions (${whole})` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${whole} comments` })).toBeTruthy();
    expect(screen.getByText(shown)).toBeTruthy();
  });

  it('shows a reaction at once, before the server answers, and everybody else’s after', async () => {
    const reply = deferred<ApiResult<unknown>>();
    const { client } = open({ [ENGAGEMENT]: ok({ engagement: reacted(4) }), 'PUT /posts/library/p1/reaction': () => reply.promise });
    fireEvent.click(await screen.findByRole('button', { name: 'React' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'React with 👍' }));
    expect(await screen.findByRole('button', { name: 'Your reaction 👍' })).toBeTruthy();
    await waitFor(() => expect(client.calls.find((c) => c.path === '/posts/library/p1/reaction')?.body).toEqual({ emoji: '👍' }));
    await act(async () => reply.resolve(ok({ reaction: '👍', reactionFace: null, checking: false, kept: null, engagement: { ...reacted(5), reaction: '👍' } })));
    expect(await screen.findByRole('button', { name: 'Reactions (5)' })).toBeTruthy();
  });

  it('puts the faces away with a tap anywhere else on the page', async () => {
    open({ [ENGAGEMENT]: ok({ engagement: reacted(4) }) });
    expect(screen.queryByTestId('faces-shut')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'React' }));
    expect(screen.getByTestId('roj-react-row')).toBeTruthy();
    fireEvent.click(screen.getByTestId('faces-shut'));
    await waitFor(() => expect(screen.queryByTestId('roj-react-row')).toBeNull());
    expect(screen.queryByTestId('faces-shut')).toBeNull();
  });

  it('tells its author that it is being checked, and offers no way to pass it on yet', async () => {
    open({
      'GET /library/posts/p1': ok({ ...POST, media: [{ mediaKey: 'images/p.webp', url: 'https://media.test/private/p.webp', altText: null, width: 800, height: 600 }], review: 'held' }),
      [ENGAGEMENT]: ok({ engagement: reacted(4) }),
    });
    expect(await screen.findByText('Being checked')).toBeTruthy();
    expect(screen.getByText('Only you can see this until it’s checked. It usually takes a few hours.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share this post' })).toBeNull();
  });

  it('still shows the post, with no counts, when its numbers could not be read', async () => {
    open();
    expect(await screen.findByText('Rovî û Gur')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.queryByTestId('post-reacted')).toBeNull();
  });

  it('sends the post to a friend in chat from Share, saying who it went to', async () => {
    const { client } = open({
      [ENGAGEMENT]: ok({ engagement: reacted(4) }),
      'GET /friends?limit=500': ok({ total: 1, friends: [{ userId: 'u-azad', username: 'azad', displayName: null, avatarUrl: null, online: false, lastSeenAt: null }] }),
      'POST /chat/u-azad/messages': ok({ id: 'm1' }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Share this post' }));
    expect(screen.getByRole('button', { name: 'Other apps' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Message azad' }));
    // Marked Sent where it was sent from, and not sent twice.
    const sent = await screen.findByRole('button', { name: 'Sent to azad.' });
    expect(within(sent).getByTestId('share-sent').textContent).toContain('Sent');
    fireEvent.click(sent);
    expect(client.calls.filter((c) => c.path === '/chat/u-azad/messages')).toHaveLength(1);
    expect(client.calls.find((c) => c.path === '/chat/u-azad/messages')?.body).toEqual({ body: 'Rovî û Gur\nhttps://hevalo.app/app/library/p1' });
  });

  it('sends to several friends one after another, and tells two of one name apart by their handles', async () => {
    const { client } = open({
      [ENGAGEMENT]: ok({ engagement: reacted(4) }),
      'GET /friends?limit=500': ok({
        total: 3,
        friends: [
          { userId: 'u-azad', username: 'azad', displayName: 'Azad Şêx', avatarUrl: null, online: false, lastSeenAt: null },
          { userId: 'u-azad2', username: 'azad2', displayName: 'Azad Şêx', avatarUrl: null, online: false, lastSeenAt: null },
          { userId: 'u-roj', username: 'roj', displayName: null, avatarUrl: null, online: false, lastSeenAt: null },
        ],
      }),
      'POST /chat/u-azad/messages': ok({ id: 'm1' }),
      'POST /chat/u-roj/messages': ok({ id: 'm2' }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Share this post' }));
    const azad = await screen.findByTestId('post-send-u-azad');
    expect(azad.textContent).toContain('@azad');
    expect(screen.getByTestId('post-send-u-roj').textContent).not.toContain('@');
    fireEvent.click(azad);
    expect(await screen.findByRole('button', { name: 'Sent to Azad Şêx.' })).toBeTruthy();
    // The sheet stays for the next one.
    fireEvent.click(screen.getByRole('button', { name: 'Message roj' }));
    expect(await screen.findByRole('button', { name: 'Sent to roj.' })).toBeTruthy();
    expect(client.calls.filter((c) => c.path.startsWith('/chat/') && c.method === 'POST')).toHaveLength(2);
  });

  it('brings the friends back with why, when the message did not go', async () => {
    open({
      [ENGAGEMENT]: ok({ engagement: reacted(4) }),
      'GET /friends?limit=500': ok({ total: 1, friends: [{ userId: 'u-azad', username: 'azad', displayName: null, avatarUrl: null, online: false, lastSeenAt: null }] }),
      'POST /chat/u-azad/messages': fail({ status: 403, code: 'NOT_FRIENDS', message: 'Not friends' }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Share this post' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Message azad' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('share-sent')).toBeNull();
    expect(screen.getByRole('button', { name: 'Message azad' })).toBeTruthy();
  });
});

describe('a comment’s author', () => {
  it('shows who wrote it, with their picture and how long ago in words, and opens their profile', async () => {
    open({}, [comment('c1')]);
    const name = await screen.findByRole('button', { name: 'azad, open profile' });
    expect(name.textContent).toBe('azad');
    // Their own picture beside the name, not a monogram. The picture is hidden from screen readers, which get the
    // name; react-native-web draws it as a box and then the browser's image inside, both under that name.
    const photos = screen.getAllByRole('img', { name: 'azad’s avatar', hidden: true });
    expect(photos.map((p) => p.textContent)).toEqual(photos.map(() => ''));
    expect(photos.some((p) => p.getAttribute('src') === azad.avatarUrl)).toBe(true);
    expect(screen.queryByText('U-')).toBeNull();
    expect(screen.getByText('5m ago')).toBeTruthy();
    fireEvent.click(name);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u-azad' });
  });

  it('names your own comment after you, though the server answers a new one without an author', async () => {
    const { client } = open({
      'POST /library/posts/p1/comments': ok(comment('new', { author: undefined, authorId: 'me', body: 'Spas!', createdAt: new Date().toISOString() })),
    });
    await screen.findByText('No comments yet');
    type('Spas!');
    send();
    await waitFor(() => expect(screen.getByRole('button', { name: 'rojda, open profile' })).toBeTruthy());
    await waitFor(() => expect(screen.getByText('just now')).toBeTruthy());
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ body: 'Spas!' });
  });
});

describe('posting a comment', () => {
  it('shows it at once, and counts it, before the server has answered', async () => {
    const reply = deferred<ApiResult<LibraryComment>>();
    open({ 'POST /library/posts/p1/comments': () => reply.promise }, [comment('c1')]);
    await screen.findByText('comment c1');
    expect(screen.getByText('3 comments')).toBeTruthy();
    type('Pir xweş e');
    send();
    expect(await screen.findByText('Pir xweş e')).toBeTruthy();
    expect(screen.getByText('Posting…')).toBeTruthy();
    expect(screen.getByText('4 comments')).toBeTruthy();
    const row = screen.getByText('Pir xweş e');
    await act(async () => reply.resolve(ok(comment('c9', { authorId: 'me', author: me, body: 'Pir xweş e', createdAt: new Date().toISOString() }))));
    await waitFor(() => expect(screen.queryByText('Posting…')).toBeNull());
    // The server's copy takes the same row, which is never drawn afresh.
    expect(screen.getByText('Pir xweş e')).toBe(row);
  });

  it('takes it back off and says why when the server refuses it, keeping what was written', async () => {
    open({ 'POST /library/posts/p1/comments': fail({ status: 422, message: 'refused' }) }, [comment('c1')]);
    await screen.findByText('comment c1');
    type('Ev dê neçe');
    send();
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(shownAlert().title).toBe('Couldn’t post your comment');
    expect(screen.queryByText('Ev dê neçe', { ignore: 'textarea' })).toBeNull();
    expect(screen.getByText('3 comments')).toBeTruthy();
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('Ev dê neçe');
  });

  it('is written and sent as ever when the microphone is refused for a voice note', async () => {
    microphone.granted = false;
    const { client } = open({
      'POST /library/posts/p1/comments': ok(comment('new', { author: undefined, authorId: 'me', body: 'Spas!', createdAt: new Date().toISOString() })),
    });
    await screen.findByText('No comments yet');
    fireEvent.click(screen.getByRole('button', { name: 'Record a voice note' }));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    // Where things stand and what can be done instead; nobody is told to allow anything.
    const said = shownAlert();
    expect(said.title).toBe('Microphone needed');
    expect(said.message).toBe('The microphone is off for Hevalo. You can turn it on in your phone’s settings, or write a comment instead.');

    // Nothing is left recording or busy, and the words go as they always did.
    expect(screen.getByRole('button', { name: 'Record a voice note' }).getAttribute('aria-disabled')).not.toBe('true');
    type('Spas!');
    send();
    await waitFor(() => expect(screen.getByRole('button', { name: 'rojda, open profile' })).toBeTruthy());
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ body: 'Spas!' });
  });
});

describe('replies', () => {
  it('opens a branch of replies on demand', async () => {
    const { client } = open({ [REPLIES]: ok({ comments: [comment('r1', { parentCommentId: 'c1', depth: 1, body: 'first reply' }), comment('r2', { parentCommentId: 'c1', depth: 1, body: 'second reply' })] }) }, [
      comment('c1', { replyCount: 2 }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Show 2 replies' }));
    expect(await screen.findByText('first reply')).toBeTruthy();
    expect(screen.getByText('second reply')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show 2 replies' })).toBeNull();
    expect(client.calls.filter((c) => c.path === '/library/comments/c1/replies?limit=50')).toHaveLength(1);
  });

  it('says why a branch did not open, and leaves its button to try again', async () => {
    const said = watchNotices();
    open({ [REPLIES]: fail({ kind: 'network', message: 'offline' }) }, [comment('c1', { replyCount: 2 })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Show 2 replies' }));
    await waitFor(() => expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.'));
    expect(screen.getByRole('button', { name: 'Show 2 replies' })).toBeTruthy();
  });

  it('replies to a comment: says to whom, can be called off, and sends the reply under it', async () => {
    const { client } = open(
      {
        [REPLIES]: ok({ comments: [comment('r1', { parentCommentId: 'c1', depth: 1, body: 'an older reply' })] }),
        'POST /library/posts/p1/comments': (body) =>
          ok(comment('r2', { parentCommentId: 'c1', depth: 1, authorId: 'me', author: undefined, body: (body as { body: string }).body })),
      },
      [comment('c1', { replyCount: 1 })],
    );
    await screen.findByText('comment c1');

    // ✕ goes back to commenting on the post.
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    expect(screen.getByText('Replying to @azad')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel reply' }));
    expect(screen.queryByText('Replying to @azad')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    type('Erê, rast e');
    send();
    // The branch opens with the reply in it, among the ones already there.
    expect(await screen.findByText('Erê, rast e')).toBeTruthy();
    expect(await screen.findByText('an older reply')).toBeTruthy();
    expect(screen.queryByText('Replying to @azad')).toBeNull();
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ body: 'Erê, rast e', parentId: 'c1' });
    await waitFor(() => expect(screen.queryByText('Posting…')).toBeNull());
    expect(screen.getByText('4 comments')).toBeTruthy();
  });

  it('goes back to replying to the same person when the reply is refused', async () => {
    open({ 'POST /library/posts/p1/comments': fail({ status: 422, message: 'refused' }) }, [comment('c1')]);
    await screen.findByText('comment c1');
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    type('Erê');
    send();
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(screen.getByText('Replying to @azad')).toBeTruthy();
    expect(screen.queryByText('Erê', { ignore: 'textarea' })).toBeNull();
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('Erê');
  });
});

/* As on the website: a comment the server was not reached for stays where it was written, for Try again or Cancel. */
describe('a comment that did not go', () => {
  it('stays in the thread as not sent, counted, and goes on Try again', async () => {
    let tries = 0;
    const { client } = open(
      {
        'POST /library/posts/p1/comments': () =>
          tries++ === 0
            ? fail({ kind: 'network', status: 0, message: 'offline' })
            : ok(comment('c9', { authorId: 'me', author: me, body: 'Pir xweş e', createdAt: new Date().toISOString() })),
      },
      [comment('c1')],
    );
    await screen.findByText('comment c1');
    type('Pir xweş e');
    send();
    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(screen.getByText('Pir xweş e', { ignore: 'textarea' })).toBeTruthy();
    expect(screen.getByText('4 comments')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Not sent')).toBeNull());
    expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(2);
    expect(screen.getByText('4 comments')).toBeTruthy();
  });

  it('goes out by itself once there is a connection again, where there was none', async () => {
    let reached = false;
    const { client } = open(
      {
        'POST /library/posts/p1/comments': () =>
          reached
            ? ok(comment('c9', { authorId: 'me', author: me, body: 'Pir xweş e', createdAt: new Date().toISOString() }))
            : fail({ kind: 'network', status: 0, message: 'offline' }),
      },
      [comment('c1')],
    );
    await screen.findByText('comment c1');
    act(goOffline);
    type('Pir xweş e');
    send();
    expect(await screen.findByText('Goes out once you’re online')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    reached = true;
    act(goOnline);
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(2), { timeout: 3000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
    expect(screen.getByText('Pir xweş e', { ignore: 'textarea' })).toBeTruthy();
  });

  it('still waits on the next visit where the page was left without a connection, and goes out from there', async () => {
    let reached = false;
    const routes = {
      'POST /library/posts/p1/comments': () =>
        reached
          ? ok(comment('c9', { authorId: 'me', author: me, body: 'Pir xweş e', createdAt: new Date().toISOString() }))
          : fail({ kind: 'network', status: 0, message: 'offline' }),
    };
    open(routes, [comment('c1')]);
    await screen.findByText('comment c1');
    act(goOffline);
    type('Pir xweş e');
    send();
    await screen.findByText('Goes out once you’re online');
    cleanup();
    const { client } = open(routes, [comment('c1')]);
    expect(await screen.findByText('Goes out once you’re online')).toBeTruthy();
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('');
    reached = true;
    act(goOnline);
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ body: 'Pir xweş e' }]), { timeout: 3000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
    expect(await waitingUnder('me', 'library', 'p1')).toEqual([]);
  });

  it('is back in the box on the next visit where the page was left before it went, as are words only begun', async () => {
    const box = () => screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement;
    const routes = { 'POST /library/posts/p1/comments': fail({ kind: 'network', status: 0, message: 'offline' }) };
    open(routes, [comment('c1')]);
    await screen.findByText('comment c1');
    type('Pir xweş e');
    send();
    await screen.findByText('Not sent');
    type('Û paşê');
    cleanup();
    open(routes, [comment('c1')]);
    await screen.findByText('comment c1');
    expect(box().value).toBe('Pir xweş e\nÛ paşê');
    expect(screen.queryByText('Not sent')).toBeNull();
    type('');
    cleanup();
    open(routes, [comment('c1')]);
    await screen.findByText('comment c1');
    expect(box().value).toBe('');
  });

  it('leaves on Cancel, uncounted, its words back in the composer', async () => {
    open({ 'POST /library/posts/p1/comments': fail({ kind: 'network', status: 0, message: 'offline' }) }, [comment('c1')]);
    await screen.findByText('comment c1');
    type('Pir xweş e');
    send();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Not sent')).toBeNull();
    expect(screen.getByText('3 comments')).toBeTruthy();
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('Pir xweş e');
  });
});

describe('deleting your own comment', () => {
  const mine = comment('c2', { authorId: 'me', author: me, body: 'my words' });

  it('is offered on yours and not on anybody else’s, which can be reported instead', async () => {
    open({}, [comment('c1'), mine]);
    await screen.findByText('my words');
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1);
    // Report is not a word on the line: holding somebody else's comment offers it.
    const dialogs = watchDialogs();
    await hold(screen.getByText('comment c1'));
    expect(dialogs.choices(0)).toEqual(['Copy', 'Report this comment', 'Cancel']);
  });

  it('asks first, in the destructive style, then takes it away at once', async () => {
    const answer = deferred<ApiResult<unknown>>();
    const { client } = open({ 'DELETE /library/comments/c2': () => answer.promise }, [comment('c1'), mine]);
    await screen.findByText('my words');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const { title, message, buttons } = shownAlert();
    expect(title).toBe('Delete this comment?');
    expect(message).toBe('This can’t be undone.');
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    // Nothing is sent until it is confirmed.
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);

    await act(async () => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(screen.queryByText('my words')).toBeNull();
    expect(screen.getByText('2 comments')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'DELETE')?.path).toBe('/library/comments/c2');
    await act(async () => answer.resolve(ok(comment('c2', { status: 'removed', body: null }))));
    expect(screen.queryByText('my words')).toBeNull();
  });

  it('puts it back where it was, and says so, when the server refuses', async () => {
    open({ 'DELETE /library/comments/c2': fail({ status: 500, kind: 'server' }) }, [comment('c1'), mine, comment('c3')]);
    await screen.findByText('my words');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => shownAlert().buttons.find((b) => b.style === 'destructive')?.onPress?.());
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    expect(alert.mock.calls[1]?.[0]).toBe('Couldn’t delete the comment');
    const bodies = screen.getAllByText(/^(comment c1|my words|comment c3)$/).map((e) => e.textContent);
    expect(bodies).toEqual(['comment c1', 'my words', 'comment c3']);
    expect(screen.getByText('3 comments')).toBeTruthy();
  });
});

describe('a post that cannot be read', () => {
  /* A deleted post will not come back on a retry, so its old link leads back instead. */
  it('says a deleted post is gone and offers the way back, not a retry', async () => {
    const { onExit } = open({ 'GET /library/posts/p1': fail({ status: 404, kind: 'client', message: 'not found' }) });
    expect(await screen.findByText('That post couldn’t be found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    fireEvent.click(screen.getByText('Back'));
    expect(onExit).toHaveBeenCalled();
  });

  it('says why it could not be read otherwise, and tries again', async () => {
    let calls = 0;
    open({ 'GET /library/posts/p1': () => (++calls === 1 ? fail({ status: 500, kind: 'server' }) : ok(POST)) });
    expect(await screen.findByText('Something went wrong on our end. Please try again shortly.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Rovî û Gur')).toBeTruthy();
  });
});

describe('a post made together', () => {
  const zelal = { id: 'u2', username: 'zelal', displayName: 'Zelal', avatarUrl: null };

  it('is edited by nobody, its author either', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, author: me, makers: [zelal] }) });
    expect(await screen.findByText('rojda and Zelal')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Who can reply', 'Delete post']);
  });

  it('lets one who helped take their own part out, once they have said yes', async () => {
    const dialogs = watchDialogs();
    const theirs = { ...POST, authorId: 'u2', author: zelal };
    let out = false;
    const { client } = open({
      'GET /library/posts/p1': () => ok(out ? theirs : { ...theirs, makers: [me] }),
      'DELETE /library/posts/p1/part': () => {
        out = true;
        return ok({});
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    chooseWay('Take my part out');
    expect(dialogs.title(0)).toBe('Take your part out?');
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    dialogs.press(0, 'Remove');
    await waitFor(() => expect(screen.queryByText('Zelal and rojda')).toBeNull());
    expect(screen.getByText('Zelal')).toBeTruthy();
  });
});

describe('deleting your own post', () => {
  it('is in the post’s menu with Edit, says it can’t be undone, and goes back once it is gone', async () => {
    const heard: DeletedPost[] = [];
    const stop = onPostDeleted((p) => heard.push(p));
    const dialogs = watchDialogs();
    const { client, onExit } = open({ 'DELETE /library/posts/p1': ok({ ...POST, status: 'removed' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Edit post', 'Who can reply', 'Delete post']);
    chooseWay('Delete post');
    expect(dialogs.title(0)).toBe('Delete this post?');
    expect(dialogs.message(0)).toBe('This can’t be undone.');
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);

    dialogs.press(0, 'Delete');
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'DELETE')?.path).toBe('/library/posts/p1');
    expect(heard).toEqual([{ targetType: 'library', id: 'p1' }]);
    stop();
  });

  it('goes at once, once confirmed, and says why when the server refused, the lists keeping it', async () => {
    const said = watchNotices();
    const heard: DeletedPost[] = [];
    const stop = onPostDeleted((p) => heard.push(p));
    let answer: (r: unknown) => void = () => undefined;
    const dialogs = watchDialogs();
    const { onExit } = open({ 'DELETE /library/posts/p1': () => new Promise((resolve) => (answer = resolve)) } as never);
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    chooseWay('Delete post');
    dialogs.press(0, 'Delete');
    // Gone before the server has answered.
    expect(onExit).toHaveBeenCalledTimes(1);
    await act(async () => answer(fail({ status: 500, kind: 'server', message: 'boom' })));
    expect(said).toHaveBeenCalledWith('Something went wrong on our end. Please try again shortly.');
    // The lists were never told it was gone.
    expect(heard).toEqual([]);
    stop();
  });

  it('leads from a friend’s post to the chat with them, the post along', async () => {
    const id = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';
    open({ 'GET /library/posts/p1': ok({ ...POST, id, authorId: 'u-azad', author: azad, mayWrite: true }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Message azad', 'Report', 'Block azad']);
    chooseWay('Message azad');
    expect(navigation.navigate).toHaveBeenLastCalledWith('Chat', { userId: 'u-azad', username: '', displayName: 'azad', aboutPost: { type: 'library', id } });
  });

  it('offers Report and Block on somebody else’s post, and closes once they are blocked', async () => {
    const dialogs = watchDialogs();
    const { client, onExit } = open({ 'GET /library/posts/p1': ok({ ...POST, authorId: 'u-azad', author: azad }), 'POST /friends/u-azad/block': ok({ ok: true }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Report', 'Block azad']);
    chooseWay('Report');
    expect(navigation.navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: {
        target: { type: 'library_post', postId: 'p1' },
        blockable: { userId: 'u-azad', name: 'azad' },
        post: { targetType: 'library', id: 'p1', authorId: 'u-azad', authorName: 'azad' },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    chooseWay('Block azad');
    dialogs.press(0, 'Block');
    expect(onExit).toHaveBeenCalled();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/friends/u-azad/block')).toBe(true));
    unhideBlocked('u-azad');
  });

  it('offers no Block on the Hevalo team’s own post', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, authorId: 'u-team', authorRole: 'admin' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    expect(waysOpen()).toEqual(['Report']);
  });
});

describe('a post with two sides', () => {
  const media = [{ mediaKey: 'images/b.webp', url: 'https://cdn.test/b.webp', altText: null, width: 800, height: 600, state: 'clear' as const }];
  const decor = { paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front: 'words' as const } };

  it('shows both in one card whoever reads can turn, a tap on the picture showing it full screen', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, media, decor }) });
    const card = await screen.findByTestId('post-sides');
    // The words are large first, as they were written, and are not said again under the card.
    expect(within(card).getAllByText('Carekê hebû…').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('post-strip')).toBeNull();
    expect(screen.queryByTestId('post-sides-open')?.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(card).getByTestId('post-swap'));
    fireEvent.click(screen.getByTestId('post-sides-open'));
    expect(screen.getByTestId('picture-viewer-close')).toBeTruthy();
  });

  it('says the words whole under the card when they are too long for it', async () => {
    const body = 'Li gundekî biçûk zarokek hebû û wî ji çîrokan hez dikir. '.repeat(30).trim();
    open({ 'GET /library/posts/p1': ok({ ...POST, body, media, decor }) });
    const card = await screen.findByTestId('post-sides');
    expect(screen.getAllByText(body).filter((el) => !card.contains(el))).toHaveLength(1);
  });

  it('is an ordinary post once it has no picture', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, decor }) });
    expect(await screen.findByText('Carekê hebû…')).toBeTruthy();
    expect(screen.queryByTestId('post-sides')).toBeNull();
  });
});

describe('a post written on paper', () => {
  const paper = { style: 'lined' as const, tone: 'sage' as const, ink: 'forest' as const, font: 'hand' as const };

  it('is on a ready-made paper where its writer chose none', async () => {
    open({ 'GET /library/posts/p1': ok({ ...POST, decor: null }) });
    const sheet = await screen.findByTestId('post-paper');
    expect(screen.getByTestId('post-paper-words').textContent).toBe('Carekê hebû…');
    expect(getComputedStyle(sheet).backgroundColor).toBe(rgb(paperColors(paperOfPost({ id: POST.id })).sheet));
  });

  it('reads whole on its sheet, in its face, with its notes', async () => {
    const note = { text: 'Bi hezkirin', x: 500, y: 600, size: 'm' as const, color: 'rosehip' as const, turn: -4 };
    open({ 'GET /library/posts/p1': ok({ ...POST, decor: { paper, strokes: [], notes: [note] } }) });
    const sheet = await screen.findByTestId('post-paper');
    expect(sheet.getAttribute('aria-label')).toBe('Paper: Sage green, Lined. Font: Handwriting. There’s a note on it.');
    expect(screen.getByTestId('post-paper-words').textContent).toBe('Carekê hebû…');
    expect(screen.getByTestId('post-paper-words').style.fontFamily).toContain(writingFace('hand', 'Carekê hebû…')!.family);
    expect(screen.getByText('Bi hezkirin')).toBeTruthy();
  });

  it('carries the stickers stuck on its pictures, its author seeing them past a picture taken down', async () => {
    const heart = { kind: 'heart' as const, x: 500, y: 375, size: 200, turn: 8 };
    const media = [
      { mediaKey: 'images/a.webp', url: null, altText: null, width: null, height: null, state: 'removed' as const },
      { mediaKey: 'images/b.webp', url: 'https://cdn.test/b.webp', altText: null, width: 800, height: 600, state: 'clear' as const },
    ];
    // On a phone 390 points wide, so the slideshow knows its size.
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 390 });
    window.dispatchEvent(new Event('resize'));
    try {
      open({ 'GET /library/posts/p1': ok({ ...POST, media, decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ ...heart, on: 1 }, { ...heart, on: 0 }] } }) });
      const layer = await screen.findByTestId('post-picture-1-stickers');
      expect(layer.querySelectorAll('img[src*="/stickers/"]')).toHaveLength(1);
      // The gap where a picture was taken down carries nothing.
      expect(screen.queryByTestId('post-picture-0-stickers')).toBeNull();
      // Stickers on its pictures put no sheet of paper under its words.
      expect(screen.queryByTestId('post-paper')).toBeNull();
    } finally {
      Reflect.deleteProperty(document.documentElement, 'clientWidth');
    }
  });

  it('reads with the stickers on its sheet', async () => {
    const tea = { kind: 'tea' as const, x: 300, y: 400, size: 170, turn: -6 };
    open({ 'GET /library/posts/p1': ok({ ...POST, decor: { paper, strokes: [], notes: [], stickers: [tea] } }) });
    const layer = await screen.findByTestId('post-paper-stickers');
    expect(layer.querySelectorAll('img[src*="/stickers/"]')).toHaveLength(1);
  });

  it('lays a text of several pages side by side, each on its own sheet', async () => {
    const tea = { kind: 'tea' as const, x: 300, y: 400, size: 170, turn: -6 };
    open({ 'GET /library/posts/p1': ok({ ...POST, title: 'Çîrok', body: `Yek${PAGE_BREAK}Du`, decor: { paper, strokes: [], notes: [], pages: [{ strokes: [], notes: [], stickers: [tea] }] } }) });
    const dots = await screen.findByTestId('post-paper-dots');
    expect(dots.getAttribute('aria-label')).toBe('Page 1 of 2');
    expect(dots.children).toHaveLength(2);
    expect(['post-paper-0-words', 'post-paper-1-words'].map((id) => screen.getByTestId(id).textContent)).toEqual(['Yek', 'Du']);
    expect(screen.getByTestId('post-paper-1-stickers')).toBeTruthy();
    expect(screen.queryByTestId('post-paper-0-stickers')).toBeNull();
    expect(screen.getAllByText('Çîrok')).toHaveLength(1);
  });

  it('opens on the page that was being read on Home, and on its last where that page is gone', async () => {
    const post = { 'GET /library/posts/p1': ok({ ...POST, body: `Yek${PAGE_BREAK}Du${PAGE_BREAK}Sê`, decor: { paper, strokes: [], notes: [], pages: [] } }) };
    open(post, [], 1);
    expect((await screen.findByTestId('post-paper-dots')).getAttribute('aria-label')).toBe('Page 2 of 3');
    cleanup();
    open(post, [], 9);
    expect((await screen.findByTestId('post-paper-dots')).getAttribute('aria-label')).toBe('Page 3 of 3');
  });

  it('puts the words of a post with pictures on a strip of its paper colour, in its face', async () => {
    const media = [{ mediaKey: 'images/p.webp', url: 'https://cdn.test/p.webp', altText: null, width: 800, height: 600 }];
    open({ 'GET /library/posts/p1': ok({ ...POST, media, decor: { paper, strokes: [], notes: [] } }) });
    const strip = await screen.findByTestId('post-strip');
    expect(getComputedStyle(strip).backgroundColor).toBe(rgb(paperColors(paper).sheet));
    expect(screen.getByTestId('post-strip-words').style.fontFamily).toContain(writingFace('hand', 'Carekê hebû…')!.family);
    expect(screen.queryByTestId('post-paper')).toBeNull();
  });
});

describe('who may reply', () => {
  const theirs = (over: Partial<LibraryPost> = {}): LibraryPost => ({ ...POST, authorId: azad.id, author: azad, ...over });

  it.each([
    ['friends', 'Only the author’s friends can reply'],
    ['author', 'Only the author can reply'],
  ] as const)('puts a locked line in place of the reply bar when the rule is %s and leaves the reader out', async (rule, said) => {
    open({ 'GET /library/posts/p1': ok(theirs({ replyRule: rule, canReply: false })) }, [comment('c1')]);
    const closed = await screen.findByTestId('replies-closed');
    expect(closed.textContent).toBe(said);
    expect(screen.queryByPlaceholderText('Add a comment…')).toBeNull();
    // What is there to read stays.
    expect(screen.getByText('comment c1')).toBeTruthy();
  });

  it('says there are no comments yet where the reader may not reply either', async () => {
    open({ 'GET /library/posts/p1': ok(theirs({ replyRule: 'author', canReply: false })) });
    await screen.findByTestId('replies-closed');
    expect(await screen.findByText('No comments yet')).toBeTruthy();
  });

  it('keeps the reply bar for a reader the rule lets in', async () => {
    open({ 'GET /library/posts/p1': ok(theirs({ replyRule: 'friends', canReply: true })) });
    expect(await screen.findByPlaceholderText('Add a comment…')).toBeTruthy();
    expect(screen.queryByTestId('replies-closed')).toBeNull();
  });

  it('says so in a word when replies closed since the page was read, and gives the bar way to the locked line', async () => {
    const said = watchNotices();
    open({ 'GET /library/posts/p1': ok(theirs({ replyRule: 'friends', canReply: true })), 'POST /library/posts/p1/comments': fail({ status: 403, code: 'REPLIES_CLOSED' }) });
    await screen.findByText('No comments yet');
    type('Silav');
    send();
    await waitFor(() => expect(said).toHaveBeenCalledWith('Only the author’s friends can reply'));
    expect(screen.getByTestId('replies-closed').textContent).toBe('Only the author’s friends can reply');
    // Said once, in the word, rather than again in a dialog.
    expect(alert).not.toHaveBeenCalled();
  });

  it('lets the author change it from the post’s menu, saved at once', async () => {
    const { client } = open({ 'GET /library/posts/p1': ok({ ...POST, replyRule: 'anyone', canReply: true }), 'PATCH /library/posts/p1': ok({ ...POST, replyRule: 'author' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Post options' }));
    chooseWay('Who can reply');
    const sheet = within(await screen.findByTestId('reply-rule-sheet'));
    expect(sheet.getByText('You can always reply to your own post.')).toBeTruthy();
    fireEvent.click(sheet.getByRole('radio', { name: 'Only you' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PATCH')).toMatchObject({ path: '/library/posts/p1', body: { replyRule: 'author' } }));
    // The author may always answer their own post, so the bar stays.
    expect(screen.getByPlaceholderText('Add a comment…')).toBeTruthy();
  });
});

describe('a post’s poll and quote', () => {
  it('shows the poll and the post it quotes under its words', async () => {
    const poll = { choices: [{ text: 'Çay', votes: 3 }, { text: 'Qehwe', votes: 1 }], voters: 4, endsAt: '2099-01-01T00:00:00Z', ended: false, mine: null, canVote: false };
    const quoted = { gone: false as const, id: 'q1', author: azad, kind: 'gotin' as const, title: null, excerpt: 'Dar bi rehan e.', image: null, pictures: 0, poll: false, at: ago(MIN) };
    open({ 'GET /library/posts/p1': ok({ ...POST, poll, quoted: { ...quoted, author: { ...azad, displayName: null } } }) });
    expect(await screen.findByTestId('post-poll')).toBeTruthy();
    expect(screen.getAllByTestId('post-poll-result').map((r) => r.getAttribute('aria-label'))).toEqual(['Çay, 75 percent', 'Qehwe, 25 percent']);
    fireEvent.click(screen.getByRole('link', { name: 'Quoted post by azad: Dar bi rehan e.' }));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'q1' });
  });
});

/** A colour as the browser reports it back. */
function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
