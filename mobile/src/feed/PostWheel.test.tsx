// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../roj/FaceCameraOver', () => ({ FaceCameraOver: ({ mark }: { mark: string }) => <p>{`camera ${mark}`}</p> }));
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { ROJ_REACTIONS, type RojFace, type RojMark, type RojReaction } from '@kurda/shared';
import { AccountGateProvider } from '../auth/AccountGate';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { resetFaces } from '../roj/faces';
import { watchNotices } from '../testing/notices';
import { rowOpen, waysOpen } from '../testing/postSheet';
import { choosePetal, holdDown, petals, withWheel } from '../testing/wheel';
import { resetWheel } from '../theme/Wheel';
import { onSnack, type Snack } from '../theme/snack';
import { FeedCard } from './FeedCard';
import { NO_ENGAGEMENT, type FeedItem, type PostEngagement } from './types';
import { written } from './testing/written';

patchReactNativeWeb({ reduceMotion: true });
const FULL = { ...testAuth.user, id: 'me', guest: false };
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = FULL;
});
afterEach(() => {
  cleanup();
  resetWheel();
  resetFaces();
  testAuth.user = FULL;
  localStorage.clear();
  vi.restoreAllMocks();
});

const AZAD = { id: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const HEARTS = '😍';
const kept = (reaction: RojReaction): RojFace => ({ id: `f-${reaction}`, reaction, picture: `https://pics.test/${ROJ_REACTIONS.indexOf(reaction)}.webp`, checking: false });
const now = (reaction: RojMark | null, over: Partial<PostEngagement> = {}): PostEngagement => ({ ...NO_ENGAGEMENT, reaction, ...over });
const friend = (n: number) => ({ userId: `f${n}`, username: `heval${n}`, displayName: `Heval ${n}`, avatarUrl: null });
const friends = (count: number) => ({ 'GET /friends?limit=500': ok({ total: count, friends: Array.from({ length: count }, (_, i) => friend(i + 1)) }) });

/** A post held down until its round menu is open. Each test has a post of its own, since what is turned down stays away. */
async function held(id: string, over: Partial<FeedItem> = {}, routes: Record<string, unknown> = {}, onWall = true) {
  const client = fakeClient({
    'GET /roj/faces': ok({ faces: [kept(HEARTS)] }),
    [`PUT /posts/library/${id}/reaction`]: (body: { emoji: RojMark | null }) => ok({ reaction: body.emoji, reactionFace: null, checking: false, kept: null, engagement: now(body.emoji) }),
    ...routes,
  } as never);
  testAuth.client = client;
  renderWithProviders(<AccountGateProvider>{withWheel(<FeedCard onWall={onWall} item={written(id, { author: AZAD, ...over })} />)}</AccountGateProvider>);
  await act(async () => undefined);
  // Words on the typewriter's paper are drawn in codes of their own, and read by their label.
  await holdDown(screen.queryByText(`Words ${id}`) ?? screen.getByLabelText(`Words ${id}`));
  return client;
}
const sent = (client: ReturnType<typeof fakeClient>, method: string) => client.calls.filter((call) => call.method === method).map((call) => [call.path, call.body]);

describe('the round menu of a post', () => {
  it('offers what the post’s buttons and its ⋯ do, each in its own place', async () => {
    await held('w1');
    expect(petals()).toEqual(['react', 'comment', 'share', 'save', 'gift', 'repost', 'turned-down', 'more']);
    choosePetal('turned-down');
    expect(petals()).toEqual(['mute', 'report', 'less', 'not']);
    // The same four are in the ⋯, for whoever cannot hold a finger still.
    choosePetal('middle');
    choosePetal('more');
    expect(waysOpen()).toEqual(expect.arrayContaining(['Not interested', 'Less from Azad', 'Report']));
    expect(rowOpen()).toContain('Copy link');
  });

  it('keeps every petal where it was once a post is saved and passed on', async () => {
    await held('w2', { engagement: now(null, { bookmarked: true, reposted: true, reposts: 3 }) });
    expect(petals()).toEqual(['react', 'comment', 'share', 'save', 'gift', 'repost', 'turned-down', 'more']);
    expect(screen.getByTestId('wheel-save').getAttribute('aria-label')).toBe('Remove from saved');
    expect(screen.getByTestId('wheel-repost').getAttribute('aria-label')).toBe('Undo repost');
  });

  it('has Report itself where a wall’s post has the ring that turns it down', async () => {
    await held('w11', {}, {}, false);
    expect(petals()).toEqual(['react', 'comment', 'share', 'save', 'gift', 'repost', 'report', 'more']);
  });

  it('opens the ring of faces in its place, and gives the one chosen', async () => {
    const client = await held('w3');
    choosePetal('react');
    const faces = screen.getAllByRole('radio');
    expect(faces).toHaveLength(ROJ_REACTIONS.length + 1);
    expect(faces[0]!.getAttribute('aria-label')).toBe('React with 😍');
    choosePetal(`face-${ROJ_REACTIONS.indexOf(HEARTS)}`);
    await waitFor(() => expect(sent(client, 'PUT')).toEqual([['/posts/library/w3/reaction', { emoji: HEARTS }]]));
    expect(screen.getByTestId('post-react').getAttribute('aria-label')).toBe('Your reaction 😍');
  });

  it('takes the reaction there is off again', async () => {
    const client = await held('w4', { engagement: now(HEARTS) });
    choosePetal('react');
    expect(screen.getByRole('radio', { checked: true }).getAttribute('aria-label')).toBe('React with 😍');
    choosePetal(`face-${ROJ_REACTIONS.indexOf(HEARTS)}`);
    await waitFor(() => expect(sent(client, 'PUT')).toEqual([['/posts/library/w4/reaction', { emoji: null }]]));
  });

  it('opens the camera for a face not made yet, and sends nothing', async () => {
    const client = await held('w5');
    choosePetal('react');
    choosePetal(`face-${ROJ_REACTIONS.indexOf('👍')}`);
    expect(await screen.findByText('camera 👍')).toBeTruthy();
    expect(sent(client, 'PUT')).toEqual([]);
  });

  it('sends the post to one of the seven written with lately, and says so', async () => {
    const snack = vi.fn();
    const stop = onSnack(snack);
    const client = await held('w6', {}, { ...friends(9), 'POST /chat/f2/messages': ok({}) });
    choosePetal('share');
    await screen.findByTestId('wheel-to-f1');
    expect(petals()).toEqual([...[1, 2, 3, 4, 5, 6, 7].map((n) => `to-f${n}`), 'everybody']);
    choosePetal('to-f2');
    await waitFor(() => expect(snack).toHaveBeenCalledTimes(1));
    expect((snack.mock.calls[0]![0] as Snack).text).toBe('Sent to Heval 2.');
    const [[path, body]] = sent(client, 'POST') as [[string, { body: string }]];
    expect(path).toBe('/chat/f2/messages');
    expect(body.body).toContain('/library/w6');
    stop();
  });

  it('says why when it could not be sent', async () => {
    const said = watchNotices();
    await held('w7', {}, { ...friends(1), 'POST /chat/f1/messages': fail({ kind: 'network', message: 'offline' }) });
    choosePetal('share');
    await screen.findByTestId('wheel-to-f1');
    choosePetal('to-f1');
    await waitFor(() => expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.'));
  });

  it('leads on to everybody else, also when the friends could not be read', async () => {
    await held('w8', {}, { 'GET /friends?limit=500': fail({ status: 500, kind: 'server', message: 'down' }) });
    choosePetal('share');
    await waitFor(() => expect(petals()).toEqual(['everybody']));
    choosePetal('everybody');
    expect(await screen.findByRole('heading', { name: 'Share with friends' })).toBeTruthy();
  });

  it('opens the share sheet at once for somebody with no one to send to', async () => {
    await held('w9', {}, friends(0));
    choosePetal('share');
    await waitFor(() => expect(petals()).toContain('comment'));
    choosePetal('share');
    expect(await screen.findByTestId('post-share')).toBeTruthy();
  });

  it('offers a guest an account from any petal that needs one, without a second ring', async () => {
    testAuth.user = { ...FULL, guest: true };
    await held('w10');
    choosePetal('react');
    expect(screen.getByRole('heading', { name: 'Create an account to react to posts' })).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
