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
vi.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: async () => ({ granted: true }),
  getRecordingPermissionsAsync: async () => ({ granted: true }),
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
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { rememberRoadDialect, resetCourseDialect } from '../learn/courseDialect';
import { deviceStore } from '../keyboard/deviceStore';
import type { LibraryComment, LibraryPost } from './types';
import { LibraryPostScreen } from './LibraryPostScreen';

patchReactNativeWeb({ reduceMotion: true });

const now = new Date().toISOString();
const dilan = { id: 'u-dilan', username: 'dilan', avatarUrl: null };

const POST: LibraryPost = {
  id: 'p1',
  authorId: dilan.id,
  authorRole: 'user',
  author: dilan,
  type: 'story',
  title: null,
  body: 'Silav!',
  audioMediaId: null,
  audioUrl: null,
  language: 'ku',
  status: 'published',
  firstPost: true,
  viewCount: 3,
  commentCount: 0,
  createdAt: now,
  updatedAt: now,
  publishedAt: now,
  media: [],
} as LibraryPost;

const comment = (over: Partial<LibraryComment> = {}): LibraryComment => ({
  id: 'c1',
  postId: 'p1',
  authorId: 'u-azad',
  authorRole: 'user',
  author: { id: 'u-azad', username: 'azad', avatarUrl: null },
  parentCommentId: null,
  depth: 0,
  body: 'Silav',
  audioMediaId: null,
  audioUrl: null,
  status: 'visible',
  replyCount: 0,
  createdAt: now,
  updatedAt: now,
  ...over,
});

const SEND = 'POST /library/posts/p1/comments';

function open(post: Partial<LibraryPost> = {}, comments: LibraryComment[] = []) {
  const client = fakeClient({
    'GET /library/posts/p1': ok({ ...POST, ...post }),
    'GET /library/posts/p1/comments?sort=newest': ok({ comments }),
    [SEND]: ok(comment({ id: 'mine', authorId: 'me', author: { id: 'me', username: 'rojda', avatarUrl: null } })),
  });
  testAuth.client = client;
  renderWithProviders(<LibraryPostScreen postId="p1" onExit={() => undefined} />);
  return client;
}
const sent = (client: ReturnType<typeof open>) => client.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/comments')).map((c) => (c.body as { body?: string }).body);

let alert: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  resetCourseDialect();
  await Promise.all([deviceStore.remove('hevalo.course-dialect.v1'), deviceStore.remove('hevalo.road-dialect.v1')]);
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda', profilePhotoUrl: null };
  alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  alert.mockRestore();
});

describe('a newcomer’s first post', () => {
  it('is greeted with one tap, and then no longer asks', async () => {
    const client = open();
    expect(await screen.findByText(/dilan’s first post\. Say hello!/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bi xêr hatî! Welcome!' }));
    await waitFor(() => expect(sent(client)).toEqual(['Bi xêr hatî!']));
    await waitFor(() => expect(screen.queryByTestId('first-post')).toBeNull());
  });

  it('offers the words in the Kurdish the reader is learning', async () => {
    rememberRoadDialect('ckb');
    const client = open();
    fireEvent.click(await screen.findByTestId('first-post-hands'));
    await waitFor(() => expect(sent(client)).toEqual(['دەستت خۆش بێت!']));
  });

  it('asks nothing of someone who has already answered, or once three have', async () => {
    open({ commentCount: 1 }, [comment({ authorId: 'me' })]);
    await screen.findByPlaceholderText('Add a comment…');
    await screen.findByText('Silav');
    expect(screen.queryByTestId('first-post')).toBeNull();
    cleanup();
    open({ commentCount: 3 }, [comment()]);
    await screen.findByText('Silav');
    expect(screen.queryByTestId('first-post')).toBeNull();
  });

  it('stands where an empty thread would, and over the comments once there are some', async () => {
    open();
    await screen.findByTestId('first-post');
    expect(screen.queryByText('0 comments')).toBeNull();
    cleanup();
    open({ commentCount: 2 }, [comment(), comment({ id: 'c2', body: 'Roj baş' })]);
    await screen.findByTestId('first-post');
    expect(screen.getByText('2 comments')).toBeTruthy();
    expect(screen.getByText('Roj baş')).toBeTruthy();
  });

  it('asks nothing where its author has closed replies', async () => {
    open({ canReply: false, replyRule: 'friends' });
    await screen.findByTestId('replies-closed');
    expect(screen.queryByTestId('first-post')).toBeNull();
  });

  it('is an ordinary post when the server does not mark it', async () => {
    open({ firstPost: undefined });
    await screen.findByPlaceholderText('Add a comment…');
    expect(screen.queryByTestId('first-post')).toBeNull();
  });
});

describe('a comment that asks for proof', () => {
  const hurtful = 'You are not a real Kurd';
  const buttons = () => alert.mock.calls[0]![2] as { text: string; onPress: () => void }[];
  const write = async () => {
    const client = open();
    fireEvent.change(await screen.findByPlaceholderText('Add a comment…'), { target: { value: hurtful } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0]![0]).toBe('Nobody here has to prove they are Kurdish.');
    return client;
  };

  it('stays in the field to be changed', async () => {
    const client = await write();
    buttons()[0]!.onPress();
    await Promise.resolve();
    expect(sent(client)).toEqual([]);
    expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe(hurtful);
  });

  it('is sent when its writer says so', async () => {
    const client = await write();
    buttons()[1]!.onPress();
    await waitFor(() => expect(sent(client)).toEqual([hurtful]));
  });
});
