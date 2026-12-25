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
// The camera is a screen of its own (roj/RojFaces.test.tsx); here only what a post does with it.
vi.mock('./PostCamera', () => ({
  PostCamera: ({ answering, mark, writer }: { answering: { give: (to: null, mark: string, how: object) => void }; mark: string; writer: string | null }) => (
    <button onClick={() => answering.give(null, mark, { plain: true })}>{`camera ${mark} ${writer ?? 'friends only'}`}</button>
  ),
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ROJ_REACTIONS, type RojFace, type RojMark, type RojReaction, type RojSeenBy } from '@kurda/shared';
import { AccountGateProvider } from '../auth/AccountGate';
import { navigation } from '../play/testing/navigation';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { resetFaces } from '../roj/faces';
import { watchNotices } from '../testing/notices';
import { onSnack, type Snack } from '../theme/snack';
import { DOUBLE_TAP_MS, FeedCard } from './FeedCard';
import { onEngaged } from './engaged';
import { NO_ENGAGEMENT, type FeedItem, type PostEngagement } from './types';

patchReactNativeWeb({ reduceMotion: true });
const FULL = { ...testAuth.user, id: 'me' };
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = FULL;
});
afterEach(() => {
  cleanup();
  resetFaces();
  testAuth.user = FULL;
  vi.restoreAllMocks();
});

const AZAD = { id: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const item = (id = 'p1', over: Partial<FeedItem> = {}): FeedItem => ({
  key: `library:${id}`,
  id,
  targetType: 'library',
  kind: 'gotin',
  title: null,
  excerpt: `Silav ${id}`,
  imageUrl: null,
  href: `/library/${id}`,
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: AZAD,
  commentCount: 0,
  engagement: NO_ENGAGEMENT,
  ...over,
});
const HEARTS = '😍';
const THUMB = '👍';
const kept = (reaction: RojReaction): RojFace => ({ id: `f-${reaction}`, reaction, picture: `https://pics.test/${ROJ_REACTIONS.indexOf(reaction)}.webp`, checking: false });
const now = (reaction: RojMark | null, over: Partial<PostEngagement> = {}): PostEngagement => ({ ...NO_ENGAGEMENT, reaction, ...over });
/** The server's answer to a reaction. */
const put = (engagement: PostEngagement) => ok({ reaction: engagement.reaction, reactionFace: engagement.reactionFace, checking: false, kept: null, engagement });

function client(routes: Record<string, unknown> = {}, faces: RojFace[] = []) {
  const made = fakeClient({
    'GET /roj/faces': ok({ faces }),
    'PUT /posts/library/p1/reaction': (body: { emoji: RojMark | null }) => put(now(body.emoji)),
    ...routes,
  } as never);
  testAuth.client = made;
  return made;
}
const sent = (c: ReturnType<typeof client>) => c.calls.filter((call) => call.method === 'PUT').map((call) => call.body);
/** The faces are read before anything is tapped. */
const settled = () => act(async () => undefined);
const react = () => screen.getByTestId('post-react');
const row = () => screen.queryByTestId('roj-react-row');
const mark = (reaction: RojReaction) => screen.getByTestId(`roj-react-${ROJ_REACTIONS.indexOf(reaction)}`);

describe('reacting to a post', () => {
  it('waits behind the smile, then goes with one tap: at once in the button, and with the kept face', async () => {
    const c = client({}, [kept(HEARTS)]);
    renderWithProviders(<FeedCard item={item()} />);
    await settled();
    expect(row()).toBeNull();
    expect(react().getAttribute('aria-label')).toBe('React');
    fireEvent.click(react());
    fireEvent.click(mark(HEARTS));
    expect(react().getAttribute('aria-label')).toBe('Your reaction 😍');
    await waitFor(() => expect(sent(c)).toEqual([{ emoji: HEARTS }]));
    await waitFor(() => expect(row()).toBeNull());
  });

  it('is taken off again by a tap on the chosen one', async () => {
    const c = client({}, [kept(HEARTS)]);
    renderWithProviders(<FeedCard item={item('p1', { engagement: now(HEARTS) })} />);
    await settled();
    fireEvent.click(react());
    expect(mark(HEARTS).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(mark(HEARTS));
    expect(react().getAttribute('aria-label')).toBe('React');
    await waitFor(() => expect(sent(c)).toEqual([{ emoji: null }]));
  });

  it('takes the picture first where there is none, saying who will see it', async () => {
    const c = client();
    renderWithProviders(<FeedCard item={item()} />);
    await settled();
    fireEvent.click(react());
    fireEvent.click(mark(THUMB));
    fireEvent.click(await screen.findByText('camera 👍 Azad'));
    await waitFor(() => expect(sent(c)).toEqual([{ emoji: THUMB, plain: true }]));
    expect(react().getAttribute('aria-label')).toBe('Your reaction 👍');
  });

  it('names nobody but one’s friends on a post of one’s own', async () => {
    client();
    renderWithProviders(<FeedCard item={item('p1', { author: { ...AZAD, id: 'me' } })} />);
    await settled();
    fireEvent.click(react());
    fireEvent.click(mark('😃'));
    expect(await screen.findByText('camera 😃 friends only')).toBeTruthy();
  });

  it('goes back to what stood there when it is refused, and says why', async () => {
    const said = watchNotices();
    client({ 'PUT /posts/library/p1/reaction': { ok: false, error: { kind: 'network', message: 'network request failed' } } }, [kept(THUMB)]);
    renderWithProviders(<FeedCard item={item('p1', { engagement: now(HEARTS) })} />);
    await settled();
    fireEvent.click(react());
    fireEvent.click(mark(THUMB));
    expect(react().getAttribute('aria-label')).toBe('Your reaction 👍');
    await waitFor(() => expect(react().getAttribute('aria-label')).toBe('Your reaction 😍'));
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  it('gives 😍 on two taps, once, and never takes anything back', async () => {
    const c = client({}, [kept(HEARTS)]);
    renderWithProviders(<FeedCard item={item()} />);
    await settled();
    const words = screen.getByText('Silav p1');
    const twice = async () => {
      fireEvent.click(words);
      fireEvent.click(words);
      await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    };
    await twice();
    expect(react().getAttribute('aria-label')).toBe('Your reaction 😍');
    await twice();
    expect(sent(c)).toEqual([{ emoji: HEARTS }]);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('has one row out at a time, and a tap on any post only puts it away', async () => {
    client();
    renderWithProviders(
      <>
        <FeedCard item={item('p1')} />
        <FeedCard item={item('p2')} />
      </>,
    );
    await settled();
    const [first, second] = screen.getAllByTestId('post-react');
    fireEvent.click(first!);
    fireEvent.click(second!);
    await waitFor(() => expect(screen.getAllByTestId('roj-react-row')).toHaveLength(1));
    fireEvent.click(screen.getByText('Silav p1'));
    await act(() => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 30)));
    await waitFor(() => expect(row()).toBeNull());
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('tells every list showing the post', async () => {
    const heard: [string, PostEngagement][] = [];
    const stop = onEngaged((key, engagement) => heard.push([key, engagement]));
    const others = { count: 2, latest: [{ reaction: THUMB as RojMark, face: null, faceId: null }] };
    client({ 'PUT /posts/library/p1/reaction': put(now(HEARTS, { reacted: others })) }, [kept(HEARTS)]);
    renderWithProviders(
      <>
        <FeedCard item={item('p1')} />
        <FeedCard item={item('p1', { excerpt: 'again' })} />
      </>,
    );
    await settled();
    fireEvent.click(screen.getAllByTestId('post-react')[0]!);
    fireEvent.click(mark(HEARTS));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Your reaction 😍' })).toHaveLength(2));
    expect(screen.getAllByRole('button', { name: 'Reactions (2)' })).toHaveLength(2);
    expect(heard).toEqual([['library:p1', now(HEARTS, { reacted: others })]]);
    stop();
  });

  it('offers somebody without an account to make one, and brings in no faces', () => {
    testAuth.user = { ...FULL, guest: true };
    client();
    renderWithProviders(
      <AccountGateProvider>
        <FeedCard item={item()} />
      </AccountGateProvider>,
    );
    fireEvent.click(react());
    expect(screen.getByRole('heading', { name: 'Create an account to react to posts' })).toBeTruthy();
    expect(row()).toBeNull();
  });
});

describe('who reacted', () => {
  const seen = (id: string, name: string, reaction: RojMark, face: string | null): RojSeenBy => ({
    user: { id, username: name.toLowerCase(), displayName: name, avatarUrl: null },
    seenAt: new Date(Date.now() - 60_000).toISOString(),
    reacted: { reaction, face, faceId: face && `face-${id}` },
  });
  const others = { count: 5, latest: [{ reaction: THUMB as RojMark, face: 'https://pics.test/z.webp', faceId: 'face-z' }] };
  const reactors = ok({ people: [seen('z', 'Zelal', THUMB, 'https://pics.test/z.webp'), seen('n', 'Narîn', HEARTS, null)], marks: [{ reaction: THUMB, count: 3 }, { reaction: HEARTS, count: 2 }] });
  const open = async (over: Partial<FeedItem> = {}, routes: Record<string, unknown> = {}) => {
    const c = client({ 'GET /posts/library/p1/reactions': reactors, ...routes });
    renderWithProviders(<FeedCard item={item('p1', { engagement: now(null, { reacted: others }), ...over })} />);
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Reactions (5)' }));
    return { c, sheet: within(await screen.findByTestId('post-reactors')) };
  };

  it('counts each reaction for everybody, and names the people this reader may know of', async () => {
    const { sheet } = await open();
    expect(await sheet.findByLabelText('👍 3')).toBeTruthy();
    expect(sheet.getByLabelText('😍 2')).toBeTruthy();
    expect(sheet.getByText('Zelal')).toBeTruthy();
    fireEvent.click(sheet.getByText('Narîn'));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'n' });
  });

  it('opens a face large, to report it, and to take it off a post of one’s own', async () => {
    const { c, sheet } = await open(
      { author: { ...AZAD, id: 'me' } },
      { 'DELETE /posts/library/p1/reactions/z': ok(null), 'GET /posts/library/p1/engagement': ok({ engagement: now(null, { reacted: { ...others, count: 4 } }) }) },
    );
    fireEvent.click(await sheet.findByRole('button', { name: /Zelal.*👍|👍.*Zelal/ }));
    const large = within(await screen.findByTestId('roj-faces'));
    expect(large.getByRole('button', { name: 'Report' })).toBeTruthy();
    fireEvent.click(large.getByRole('button', { name: 'Take it off here' }));
    await waitFor(() => expect(c.calls.some((call) => call.method === 'DELETE' && call.path === '/posts/library/p1/reactions/z')).toBe(true));
    expect(await screen.findByRole('button', { name: 'Reactions (4)' })).toBeTruthy();
  });
});

describe('saving a post', () => {
  it('is a button beside the others, filled once it is saved, and lets it go again', async () => {
    const c = client({ 'POST /posts/library/p1/bookmark': (body: { on: boolean }) => ok({ on: body.on, engagement: now(null, { bookmarked: body.on }) }) });
    renderWithProviders(<FeedCard item={item()} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Remove from saved' })));
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(c.calls.filter((call) => call.method === 'POST').map((call) => call.body)).toEqual([{ on: true }, { on: false }]);
  });
});

describe('passing a post on to friends', () => {
  const said: Snack[] = [];
  let quiet: (() => void) | undefined;
  beforeEach(() => {
    said.length = 0;
    quiet = onSnack((snack) => void said.push(snack));
  });
  afterEach(() => quiet?.());
  const reposting = { 'POST /posts/library/p1/repost': (body: { on: boolean }) => ok({ on: body.on, engagement: now(null, { reposts: body.on ? 3 : 2, reposted: body.on }) }) };
  const sent = (c: ReturnType<typeof client>) => c.calls.filter((call) => call.method === 'POST').map((call) => call.body);

  it('is done by one tap, counted at once, and said with the way back', async () => {
    const c = client(reposting);
    renderWithProviders(<FeedCard item={item('p1', { engagement: now(null, { reposts: 2 }) })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Repost (2)' }));
    expect(screen.getByRole('button', { name: 'Undo repost (3)' })).toBeTruthy();
    await waitFor(() => expect(said.map((s) => s.text)).toEqual(['Your friends will see this too.']));
    expect(said[0]!.action?.label).toBe('Undo');
    await act(async () => said[0]!.action!.onPress());
    expect(screen.getByRole('button', { name: 'Repost (2)' })).toBeTruthy();
    expect(sent(c)).toEqual([{ on: true }, { on: false }]);
    expect(said.at(-1)!.text).toBe('Repost undone');
  });

  it('is not for one’s own post, one still being checked, or one whose writer is gone', () => {
    client();
    for (const over of [{ author: { ...AZAD, id: 'me' } }, { review: 'held' as const }, { author: { ...AZAD, unavailable: true as const } }]) {
      renderWithProviders(<FeedCard item={item('p1', over)} />);
      expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
      expect(screen.queryByTestId('post-repost')).toBeNull();
      cleanup();
    }
  });

  it('asks a guest for an account and sends nothing', () => {
    testAuth.user = { ...FULL, guest: true };
    const c = client();
    renderWithProviders(
      <AccountGateProvider>
        <FeedCard item={item()} />
      </AccountGateProvider>,
    );
    fireEvent.click(screen.getByTestId('post-repost'));
    expect(screen.getByText('Create an account to repost')).toBeTruthy();
    expect(sent(c)).toEqual([]);
  });
});
