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
vi.mock('./RojFaceCamera', () => ({ RojFaceCamera: () => null }));
vi.mock('../composer/upload', () => ({ uploadPicture: vi.fn() }));
// The time each one has, handed to the test: it runs out when the test says so, and only while it is running.
const clock = vi.hoisted(() => ({ running: false, runOut: (): void => undefined }));
vi.mock('./clock', async () => {
  const { Animated } = await import('react-native');
  const value = new Animated.Value(0);
  return {
    useRojClock: (_key: string, _ms: number, running: boolean, onEnd: () => void) => {
      clock.running = running;
      clock.runOut = () => running && onEnd();
      return value;
    },
  };
});
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
import { act, cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { NO_LAYERS, gardenGlimpse, newGarden, type RojCard, type RojItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { drag, screenSize } from '../testing/finger';
import { watchDialogs } from '../testing/dialogs';
import { phoneProps } from '../testing/phoneProps';
import { tapSticker } from '../testing/stickers';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { setPostSound } from '../feed/voice/postSound';
import { setFilms } from '../feedback/filmPref';
import { videos } from './film/testing/video';
import { RojScreen } from './RojScreen';
import { resetRoj } from './store';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  // With one on, the time waits for whoever is listening.
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  navigation.navigate.mockReset();
  resetRoj();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const HOUR = 3_600_000;
// One moment for all of them: whoever shared last comes first, so a clock read for each would decide the order.
const NOW = Date.now();
const item = (id: string, over: Partial<RojItem> = {}): RojItem => ({
  id,
  kind: 'words',
  picture: null,
  face: null,
  ground: 'meadow',
  card: null,
  layers: NO_LAYERS,
  createdAt: new Date(NOW - HOUR).toISOString(),
  expiresAt: new Date(NOW + 23 * HOUR).toISOString(),
  seen: false,
  reaction: null,
  ...over,
});
const day = (id: string, username: string, items: RojItem[]) => ({ user: { id, username, displayName: null, avatarUrl: null }, items });

const ROJDA = day('u2', 'rojda', [item('a', { seen: true }), item('b'), item('c')]);
const BAWER = day('u3', 'bawer', [item('d')]);

function open(props: Partial<React.ComponentProps<typeof RojScreen>>, routes: Record<string, unknown> = {}) {
  const onExit = vi.fn();
  const client = fakeClient({
    'GET /roj': ok({ own: [item('m1', { seenBy: 3 }), item('m2', { seenBy: 1 })], friends: [ROJDA, BAWER] }),
    'POST /roj/seen': ok(null),
    'GET /roj/faces': ok({ faces: [] }),
    ...routes,
  } as never);
  testAuth.client = client;
  renderWithProviders(<RojScreen onExit={onExit} {...props} />);
  return { client, onExit };
}

/** What the picture on the screen is read out as: whose, and which of how many. */
const said = async (): Promise<string> => (await screen.findByTestId('roj-stage')).getAttribute('aria-label') ?? '';
/** The time runs out, once it has started: the picture stands still first. */
const forward = async (): Promise<void> => {
  await waitFor(() => expect(clock.running).toBe(true));
  act(() => clock.runOut());
};

describe('a day opened from a face', () => {
  it('starts at the first one not seen yet, says so to the server, and goes on to the next friend', async () => {
    const { client, onExit } = open({ userId: 'u2' });
    expect(await said()).toMatch(/rojda.*2.*3/);
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/roj/seen').map((c) => c.body)).toEqual([{ ids: ['b'] }]));
    await forward();
    expect(await said()).toMatch(/rojda.*3.*3/);
    await forward();
    expect(await said()).toMatch(/bawer/);
    await forward();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('is found again where it was left, by whoever turns back to it', async () => {
    open({ userId: 'u2' });
    expect(await said()).toMatch(/rojda.*2.*3/);
    await forward();
    await forward();
    expect(await said()).toMatch(/bawer/);
    // A tap near where reading starts goes back; the screen of a test has no width of its own.
    const tap = createEvent.click(screen.getByTestId('roj-stage'));
    Object.defineProperty(tap, 'locationX', { value: -1 });
    fireEvent(screen.getByTestId('roj-stage'), tap);
    expect(await said()).toMatch(/rojda.*3.*3/);
  });

  it('goes on after a finger pulled sideways where there is nobody more', async () => {
    open({ userId: 'u2' });
    await waitFor(() => expect(clock.running).toBe(true));
    const { onScrollBeginDrag, onScrollEndDrag } = phoneProps(await screen.findByTestId('roj-stage'), 'onScrollEndDrag') as Record<string, (e: object) => void>;
    const at = { nativeEvent: { contentOffset: { x: 0, y: 0 } } };
    act(() => onScrollBeginDrag!(at));
    expect(clock.running).toBe(false);
    // Nothing moved, so no word of a page coming to rest follows.
    act(() => onScrollEndDrag!(at));
    expect(clock.running).toBe(true);
    expect(await said()).toMatch(/rojda.*2.*3/);
  });

  it('keeps the page a tap has just left: a phone tells it a moment later that the finger is gone', async () => {
    open({ userId: 'u2' });
    const page = await screen.findByTestId('roj-stage');
    await forward();
    fireEvent.click(page);
    expect(await said()).toMatch(/bawer/);
    expect(page.isConnected).toBe(true);
    expect(screen.getByTestId('roj-stage')).not.toBe(page);
  });

  it('has each person’s name on their own page, so it comes in with their picture', async () => {
    open({ userId: 'u2' });
    await said();
    // The next one’s is there before the turn, and only the one looked at answers a finger.
    const answers = (): string | null => screen.getByTestId('roj-person').textContent;
    expect(screen.getByText('bawer')).toBeTruthy();
    expect(answers()).toContain('rojda');
    await forward();
    await forward();
    expect(screen.getByText('rojda')).toBeTruthy();
    expect(answers()).toContain('bawer');
    expect(screen.getAllByTestId('roj-close')).toHaveLength(1);
  });

  it('opens your own day at the first, with who saw it', async () => {
    open({});
    expect(await said()).toMatch(/1.*2/);
    expect(screen.getByTestId('roj-seen-by').getAttribute('aria-label')).toMatch(/3$/);
    // Asking whether to delete it holds the time.
    expect(clock.running).toBe(true);
    fireEvent.click(screen.getByTestId('roj-delete'));
    await waitFor(() => expect(clock.running).toBe(false));
  });

  it('shows the newest three who answered, and how many more there are over the last', async () => {
    const latest = ['a', 'b', 'c'].map((key) => ({ reaction: '👍' as const, face: `https://cdn.test/${key}.jpg`, faceId: key }));
    open({}, { 'GET /roj': ok({ own: [item('m1', { seenBy: 9, reacted: { count: 3, latest } })], friends: [] }) });
    await said();
    expect(screen.getByTestId('roj-reacted').textContent).toBe('');
    cleanup();
    resetRoj();
    open({}, { 'GET /roj': ok({ own: [item('m1', { seenBy: 400, reacted: { count: 296, latest } })], friends: [] }) });
    await said();
    expect(screen.getByTestId('roj-reacted').children).toHaveLength(3);
    expect(screen.getByTestId('roj-reacted').textContent).toBe('\u2066+293\u2069');
  });

  it('has nothing to open at the foot of a day nobody answered, where the server tells no count', async () => {
    open({}, { 'GET /roj': ok({ own: [item('m1', { reacted: { count: 0, latest: [] } })], friends: [] }) });
    await said();
    expect(screen.queryByTestId('roj-seen-by')).toBeNull();
  });
});

describe('a Roj with two sides', () => {
  const PAGE = { text: 'Roj baş, hevalno!', ground: 'dawn', font: 'clean' } as const;
  const two = (over: Partial<RojItem> = {}) => item('p', { kind: 'photo', picture: 'https://cdn.test/p.jpg', ground: null, layers: { ...NO_LAYERS, page: PAGE }, ...over });
  const show = async (shown: RojItem) => {
    open({ userId: 'u2' }, { 'GET /roj': ok({ own: [], friends: [day('u2', 'rojda', [shown]), BAWER] }) });
    return said();
  };
  const small = () => screen.getByTestId('roj-swap');
  const over = () => within(screen.getByTestId('roj-stage')).getByTestId('roj-over').style.opacity;

  it('names both sides and reads the words, and a tap on the small one trades them for whoever looks', async () => {
    expect(await show(two())).toBe('rojda: a photo and words. Roj baş, hevalno!. 1 of 1');
    expect(small().getAttribute('aria-label')).toBe('Swap the photo and the words');
    expect(over()).toBe('1');
    fireEvent.click(small());
    expect(over()).toBe('0');
    fireEvent.click(small());
    expect(over()).toBe('1');
    // It was a tap on the small one, not on the day.
    expect(await said()).toMatch(/rojda/);
  });

  it('opens on the words where their maker put them first, and does not wait for the photo in the corner', async () => {
    await show(two({ layers: { ...NO_LAYERS, page: { ...PAGE, first: true } } }));
    expect(over()).toBe('0');
    await waitFor(() => expect(clock.running).toBe(true));
    await forward();
    expect(await said()).toMatch(/bawer/);
  });

  it('shows the words alone when the photo is gone', async () => {
    await show(two({ picture: null }));
    expect(screen.queryByTestId('roj-swap')).toBeNull();
    await waitFor(() => expect(clock.running).toBe(true));
  });

  it('lets a finger take the small one to another corner while the time waits, and tells nobody', async () => {
    const back = screenSize();
    await show(two({ layers: { ...NO_LAYERS, page: { ...PAGE, first: true } } }));
    await waitFor(() => expect(clock.running).toBe(true));
    const stands = () => small().parentElement!.style.transform;
    const from = stands();
    const lift = await drag(small(), [200, 380], { lift: false });
    expect(clock.running).toBe(false);
    act(lift);
    await waitFor(() => expect(clock.running).toBe(true));
    expect(stands()).not.toBe(from);
    // Neither the day nor its sides were traded by letting go.
    expect(over()).toBe('0');
    expect(await said()).toMatch(/rojda/);
    back();
  });

  it('trades a Rûbirû’s two pictures as well', async () => {
    await show(two({ kind: 'rubiru', face: 'https://cdn.test/f.jpg', layers: NO_LAYERS }));
    expect(small().getAttribute('aria-label')).toBe('Swap the two photos');
    fireEvent.click(small());
    // What lies on it stays over both.
    expect(over()).toBe('1');
  });
});

describe('a friend’s card', () => {
  const card = (of: RojCard['of'], garden: RojCard['garden'] = null) => item('k', { kind: 'card', ground: null, card: { of, unit: 0, title: of === 'garden' ? null : 'Silav', garden } });

  it('leads to their garden', async () => {
    open({ userId: 'u2' }, { 'GET /roj': ok({ own: [], friends: [day('u2', 'rojda', [card('garden', gardenGlimpse(newGarden('oak', 'patch', 'well')))])] }) });
    fireEvent.click(await screen.findByTestId('roj-offer'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('FriendGarden', { userId: 'u2' });
  });

  it('leads from a chapter to the lessons', async () => {
    open({ userId: 'u2' }, { 'GET /roj': ok({ own: [], friends: [day('u2', 'rojda', [card('chapter')])] }) });
    expect(await said()).toMatch(/Silav, Chapter finished/);
    fireEvent.click(await screen.findByTestId('roj-offer'));
    expect(navigation.popTo).toHaveBeenLastCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  it('offers nothing on your own', async () => {
    open({}, { 'GET /roj': ok({ own: [card('chapter')], friends: [] }) });
    await said();
    expect(screen.queryByTestId('roj-offer')).toBeNull();
  });
});

describe('a day pulled down', () => {
  let plain: () => void;
  beforeEach(() => {
    plain = screenSize();
  });
  afterEach(() => plain());
  const stage = (): Promise<HTMLElement> => screen.findByTestId('roj-stage');

  it('waits under the finger, and leaves when let go of past halfway', async () => {
    const { onExit } = open({ userId: 'u2' });
    const lift = await drag(await stage(), [0, 560], { lift: false });
    await waitFor(() => expect(clock.running).toBe(false));
    expect(onExit).not.toHaveBeenCalled();
    lift();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('leaves on a short flick', async () => {
    const { onExit } = open({ userId: 'u2' });
    await drag(await stage(), [0, 120], { flick: true });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('comes back when let go of early, and plays on from the same one', async () => {
    const { onExit } = open({ userId: 'u2' });
    const before = await said();
    await drag(await stage(), [0, 90]);
    expect(onExit).not.toHaveBeenCalled();
    expect(await said()).toBe(before);
    await waitFor(() => expect(clock.running).toBe(true));
  });

  it('is not pulled by a finger that goes sideways or up', async () => {
    const { onExit } = open({ userId: 'u2' });
    await drag(await stage(), [-200, 150], { flick: true });
    await drag(await stage(), [0, -300], { flick: true });
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('a day opened from an answer in a chat', () => {
  it('starts at the picture that was answered, and closes after that friend’s day', async () => {
    const { onExit } = open({ userId: 'u2', itemId: 'c' });
    expect(await said()).toMatch(/rojda.*3.*3/);
    await forward();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('opens your own at the one that was answered', async () => {
    open({ itemId: 'm2' });
    expect(await said()).toMatch(/2.*2/);
  });

  it('opens a kept one inside its memory', async () => {
    open(
      { memoryId: 'k1', itemId: 'c' },
      { 'GET /roj/memories/k1': ok({ user: ROJDA.user, memory: { id: 'k1', title: 'Wan', count: 3, cover: null }, items: ROJDA.items }) },
    );
    expect(await said()).toMatch(/rojda.*3.*3/);
    expect(screen.getByText('Wan')).toBeTruthy();
  });

  it('says the day is over when it has ended since', async () => {
    open({ userId: 'u9', itemId: 'x' });
    expect(await screen.findByText('This day is over.')).toBeTruthy();
  });
});

describe('words begun in answer to a day', () => {
  it('are still in the field after a tap beside it closed it, and gone once they were sent', async () => {
    open({ userId: 'u3' }, { 'POST /chat/u3/messages': ok({ id: 'm1' }) });
    expect(await said()).toMatch(/bawer/);
    const field = () => screen.getByTestId('roj-write-field') as HTMLTextAreaElement;
    fireEvent.click(screen.getByTestId('roj-write'));
    fireEvent.change(field(), { target: { value: 'Çi xweş e' } });
    fireEvent.click(screen.getByTestId('roj-write-away'));
    await waitFor(() => expect(screen.queryByTestId('roj-write-field')).toBeNull());
    fireEvent.click(screen.getByTestId('roj-write'));
    expect(field().value).toBe('Çi xweş e');
    fireEvent.click(screen.getByTestId('roj-send'));
    await waitFor(() => expect(screen.queryByTestId('roj-write-field')).toBeNull());
    fireEvent.click(screen.getByTestId('roj-write'));
    expect(field().value).toBe('');
  });
});

describe('answering a day with a sticker', () => {
  it('sends it to the friend as the answer to that picture, and goes back to the day', async () => {
    const { client } = open({ userId: 'u3' }, { 'POST /chat/u3/messages': ok({ id: 'm1' }) });
    expect(await said()).toMatch(/bawer/);
    fireEvent.click(screen.getByTestId('roj-write'));
    await tapSticker('roj-write-sticker', 'logo');
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/chat/u3/messages').map((c) => c.body)).toEqual([{ sticker: 'logo', rojId: 'd' }]));
    await waitFor(() => expect(screen.queryByTestId('roj-write-field')).toBeNull());
  });
});

describe('the foot of a friend’s day', () => {
  it('has a field that opens for writing, and the way to pass it on, which says who can open it', async () => {
    const friends = { 'GET /friends?limit=500': ok({ total: 1, friends: [{ userId: 'u7', username: 'dilan', displayName: null, avatarUrl: null, online: false, lastSeenAt: null }] }), 'GET /me/groups': ok({ groups: [] }), 'GET /chat/conversations': ok({ conversations: [] }) };
    const { client } = open(
      { userId: 'u2' },
      { ...friends, 'POST /chat/u7/messages': ok({}), 'GET /roj': ok({ own: [], friends: [day('u2', 'rojda', [item('b', { friendsOnly: true })])] }) },
    );
    await said();
    expect(screen.getByTestId('roj-write').textContent).toBe('Write to rojda');
    fireEvent.click(screen.getByTestId('roj-share'));
    expect(await screen.findByText('Only friends of rojda can open it.')).toBeTruthy();
    expect(clock.running).toBe(false);
    fireEvent.click(await screen.findByTestId('post-send-u7'));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/chat/u7/messages')?.body).toEqual({ body: 'https://hevalo.app/app/day/b' }));
    expect(await screen.findByTestId('share-sent')).toBeTruthy();
  });
});

describe('the “⋯” of a friend’s day', () => {
  const profile = (friendStatus: string) => ({ 'GET /users/u2': ok({ username: 'rojda', displayName: null, friendStatus, private: false, joinedYear: 2026 }) });
  const menu = async (): Promise<string[]> => {
    await said();
    fireEvent.click(screen.getByTestId('roj-options'));
    return (await screen.findAllByTestId(/^roj-action-/)).map((row) => row.textContent ?? '');
  };

  it('is reporting first, then who they are, and hearing no more of them', async () => {
    open({ userId: 'u2' }, profile('friends'));
    expect(await menu()).toEqual(['Report', 'About this account', 'Mute rojda', 'Unfollow']);
    fireEvent.click(screen.getByTestId('roj-action-about'));
    expect((await screen.findByTestId('about-account')).textContent).toContain('2026');
  });

  it('mutes them at once: their day is put away and leaves the row', async () => {
    const { client, onExit } = open({ userId: 'u2' }, { ...profile('friends'), 'PUT /me/mutes/u2': ok(null) });
    await menu();
    fireEvent.click(screen.getByTestId('roj-action-mute'));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'PUT' && c.path === '/me/mutes/u2')).toBe(true));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('asks before a friend is unfollowed, and then puts the day away', async () => {
    const asked = watchDialogs();
    const { client, onExit } = open({ userId: 'u2' }, { ...profile('friends'), 'DELETE /users/u2/follow': ok({ status: 'follower' }) });
    await menu();
    fireEvent.click(screen.getByTestId('roj-action-unfollow'));
    expect(asked.title(0)).toBe('Unfollow rojda?');
    expect(onExit).not.toHaveBeenCalled();
    asked.press(0, 'Unfollow');
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/users/u2/follow')).toBe(true));
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
  });
});

describe('the day of somebody who is no friend', () => {
  const DILAN = day('u7', 'dilan', [item('s1', { mayWrite: false }), item('s2', { mayReact: false, mayWrite: false, reaction: '👍' })]);

  it('opens by itself, and offers only what its owner allows', async () => {
    const { client, onExit } = open({ userId: 'u7', only: true }, { 'GET /roj/of/u7': ok({ day: DILAN }) });
    expect(await said()).toMatch(/dilan.*1.*2/);
    // The friends’ days are not asked for, only this one.
    expect(client.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/roj')).map((c) => c.path)).toEqual(['/roj/of/u7', '/roj/faces']);
    expect(screen.getByTestId('roj-react-open')).toBeTruthy();
    expect(screen.queryByTestId('roj-write')).toBeNull();
    await forward();
    expect(await said()).toMatch(/dilan.*2.*2/);
    expect(screen.queryByTestId('roj-react-open')).toBeNull();
    // What was left before it closed can still be looked at, and taken off there.
    expect(screen.getByTestId('roj-react-mine')).toBeTruthy();
    await forward();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('says so when there is nothing for the reader any more', async () => {
    open({ userId: 'u7', only: true }, { 'GET /roj/of/u7': ok({ day: null }) });
    expect(await screen.findByText('This day is over.')).toBeTruthy();
  });

  it('keeps to one friend’s day when it was opened from their words', async () => {
    const { onExit } = open({ userId: 'u3', only: true }, { 'GET /roj/of/u3': ok({ day: BAWER }) });
    expect(await said()).toMatch(/bawer/);
    await forward();
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('who your own day is for', () => {
  const adult = testAuth.user;
  const mine = item('m1', { seenBy: 0, who: { audience: 'everyone', answers: 'everyone' } });
  const patches = (client: ReturnType<typeof open>['client']) => client.calls.filter((c) => c.method === 'PATCH');
  const label = (id: string) => screen.getByTestId(id).getAttribute('aria-checked');
  beforeEach(() => {
    testAuth.user = { ...adult, knownAdult: true } as never;
  });
  afterEach(() => {
    testAuth.user = adult;
  });

  it('can be thought over: told once, as the sheet goes away, and not at all when nothing changed', async () => {
    const to = { audience: 'friends', answers: 'nobody' };
    const { client } = open({}, { 'GET /roj': ok({ own: [mine], friends: [] }), 'PATCH /roj/m1': ok({ who: to }) });
    fireEvent.click(await screen.findByTestId('roj-who'));
    await waitFor(() => expect(clock.running).toBe(false));
    fireEvent.click(screen.getByTestId('roj-who-done'));
    expect(patches(client)).toEqual([]);
    fireEvent.click(screen.getByTestId('roj-who'));
    fireEvent.click(screen.getByTestId('roj-see-friends'));
    fireEvent.click(screen.getByTestId('roj-answers-nobody'));
    expect(patches(client)).toEqual([]);
    fireEvent.click(screen.getByTestId('roj-who-done'));
    expect(patches(client).map((c) => c.body)).toEqual([{ who: to }]);
    fireEvent.click(screen.getByTestId('roj-who'));
    expect(label('roj-see-friends')).toBe('true');
  });

  it('goes back to what it was when the server did not take it', async () => {
    open({}, { 'GET /roj': ok({ own: [mine], friends: [] }), 'PATCH /roj/m1': fail({ status: 500 }) });
    fireEvent.click(await screen.findByTestId('roj-who'));
    fireEvent.click(screen.getByTestId('roj-see-friends'));
    fireEvent.click(screen.getByTestId('roj-who-done'));
    await act(async () => undefined);
    fireEvent.click(screen.getByTestId('roj-who'));
    await waitFor(() => expect(label('roj-see-everyone')).toBe('true'));
  });
});

describe('a video on somebody’s day', () => {
  const film = (id: string, ms: number, over: Partial<RojItem> = {}) =>
    item(id, { kind: 'video', picture: `https://cdn.test/${id}.jpg`, ground: null, video: { url: `https://cdn.test/${id}.mp4`, ms }, ...over });
  const of = (id: string) => videos.of(`https://cdn.test/${id}.mp4`);
  const watched = (client: ReturnType<typeof open>['client']) => client.calls.filter((c) => c.path.endsWith('/watched')).map((c) => [c.path, c.body]);
  const show = (items: RojItem[], knownAdult = true) => {
    testAuth.user = { ...testAuth.user!, knownAdult };
    return open({ userId: 'u2' }, { 'GET /roj': ok({ own: [], friends: [day('u2', 'rojda', items)] }), 'POST /roj/v/watched': ok(null), 'POST /roj/w/watched': ok(null) });
  };
  beforeEach(() => {
    videos.reset();
    setFilms(true);
    setPostSound('auto');
  });

  it('plays by itself, and its own end goes on to the next, which was waiting', async () => {
    const { client } = show([film('v', 9000), film('w', 4000)]);
    expect(await said()).toBe('rojda: video. 1 of 2');
    await waitFor(() => expect(of('v')?.playing).toBe(true));
    expect(of('w')?.playing).toBe(false);
    // The bar's own clock does not turn a video's page.
    act(() => clock.runOut());
    expect(await said()).toMatch(/1 of 2/);

    act(() => of('v')!.end());
    await waitFor(() => expect(of('w')?.playing).toBe(true));
    expect(await said()).toMatch(/2 of 2/);
    await waitFor(() => expect(of('v')?.released).toBe(true));
    expect(watched(client)).toEqual([['/roj/v/watched', { ms: expect.any(Number), ended: true }]]);
  });

  it('fills its bar only while it moves', async () => {
    show([film('v', 9000)]);
    await waitFor(() => expect(clock.running).toBe(true));
    act(() => of('v')!.pause());
    expect(clock.running).toBe(false);
    act(() => of('v')!.play());
    expect(clock.running).toBe(true);
  });

  it('waits for a tap under 18, and for whoever turned it off', async () => {
    show([film('v', 9000), film('w', 4000)], false);
    fireEvent.click(await screen.findByTestId('roj-film-play'));
    await waitFor(() => expect(of('v')?.playing).toBe(true));
    // Nothing of the next one was asked for.
    expect(of('w')).toBeUndefined();
    cleanup();
    resetRoj();
    videos.reset();
    setFilms(false);
    show([film('v', 9000)]);
    await screen.findByTestId('roj-film-play');
    expect(of('v')?.playing).toBe(false);
  });

  it('is started by a screen reader from the page itself, where its button cannot be reached', async () => {
    show([film('v', 9000)], false);
    await screen.findByTestId('roj-film-play');
    const page = phoneProps(await screen.findByRole('img', { name: /rojda: video/ }), 'onAccessibilityAction');
    expect((page.accessibilityActions as { name: string; label: string }[]).at(-1)).toEqual({ name: 'play', label: 'Play the video' });
    act(() => (page.onAccessibilityAction as (e: unknown) => void)({ nativeEvent: { actionName: 'play' } }));
    await waitFor(() => expect(of('v')?.playing).toBe(true));
  });

  it('is heard as the voices of posts are, and one button turns both off', async () => {
    show([film('v', 9000)]);
    await waitFor(() => expect(of('v')?.volume).toBe(1));
    fireEvent.click(screen.getByTestId('roj-film-sound'));
    await waitFor(() => expect(of('v')?.volume).toBe(0));
    expect(of('v')?.playing).toBe(true);
    fireEvent.click(screen.getByTestId('roj-film-sound'));
    await waitFor(() => expect(of('v')?.volume).toBe(1));
  });

  it('stays a picture when it cannot be played, and goes on as one', async () => {
    show([film('v', 9000), film('w', 4000)]);
    await waitFor(() => expect(of('v')?.playing).toBe(true));
    act(() => of('v')!.break());
    expect(screen.queryByTestId('video')).toBeNull();
    fireEvent.load(document.querySelector('img')!);
    await forward();
    expect(await said()).toMatch(/2 of 2/);
  });

  it('says so on your own day while it is being made ready, and tells nobody how you watched yours', async () => {
    testAuth.user = { ...testAuth.user!, knownAdult: true };
    open({}, { 'GET /roj': ok({ own: [item('m', { kind: 'video', ground: null, making: true })], friends: [] }) });
    expect(await screen.findByText('The video is being made ready. It takes a moment.')).toBeTruthy();
    cleanup();
    resetRoj();
    const { client } = open({}, { 'GET /roj': ok({ own: [film('v', 9000)], friends: [] }) });
    await waitFor(() => expect(of('v')?.playing).toBe(true));
    cleanup();
    expect(watched(client)).toEqual([]);
  });
});
