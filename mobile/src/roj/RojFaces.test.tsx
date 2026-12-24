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
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, vi.fn(async () => undefined), vi.fn(async () => undefined)],
}));
vi.mock('../../modules/hevalo-lens', async () => (await import('../camera/testing/lens')).lensModule);
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => true, allowsPictureCheck: async () => true }));
vi.mock('../dayword/sound', () => ({ useDayWordVoice: () => ({ say: () => undefined, speaking: () => false }) }));
const clock = vi.hoisted(() => ({ running: false }));
vi.mock('./clock', async () => {
  const { Animated } = await import('react-native');
  const value = new Animated.Value(0);
  return {
    useRojClock: (_key: string, _ms: number, running: boolean) => {
      clock.running = running;
      return value;
    },
  };
});
const up = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('../composer/upload', () => ({ uploadPicture: up.send }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo, Alert } from 'react-native';
import { NO_LAYERS, ROJ_REACTIONS, type RojFace, type RojItem, type RojReaction, type RojSeenBy } from '@kurda/shared';
import { FACE, resetLens } from '../camera/testing/lens';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { deviceStore } from '../keyboard/deviceStore';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { resetFaces } from './faces';
import { RojScreen } from './RojScreen';
import { resetRoj } from './store';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(async () => {
  // What an earlier test chose to send without a picture.
  await deviceStore.remove('hevalo_roj_plain_v1');
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  up.send.mockReset().mockResolvedValue({ ok: true, mediaKey: 'key-1', url: '', review: 'clear' });
  resetLens();
  resetRoj();
  resetFaces();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const HOUR = 3_600_000;
const item = (id: string, over: Partial<RojItem> = {}): RojItem => ({
  id,
  kind: 'words',
  picture: null,
  face: null,
  ground: 'meadow',
  card: null,
  layers: NO_LAYERS,
  createdAt: new Date(Date.now() - HOUR).toISOString(),
  expiresAt: new Date(Date.now() + 23 * HOUR).toISOString(),
  seen: true,
  reaction: null,
  ...over,
});
const person = (id: string, username: string) => ({ id, username, displayName: null, avatarUrl: null });
const kept = (reaction: RojReaction): RojFace => ({ id: `f-${reaction}`, reaction, picture: `https://pics.test/${ROJ_REACTIONS.indexOf(reaction)}.webp`, checking: false });
const HEARTS = '😍';
const THUMB = '👍';
const WOW = '😲';
const at = (mark: RojReaction): string => `roj-react-${ROJ_REACTIONS.indexOf(mark)}`;

async function openFriend({ faces = [], shown = {}, routes = {} }: { faces?: RojFace[]; shown?: Partial<RojItem>; routes?: Record<string, unknown> } = {}) {
  const client = fakeClient({
    'GET /roj': ok({ own: [], friends: [{ user: person('u2', 'bawer'), items: [item('a', shown)] }] }),
    'POST /roj/seen': ok(null),
    'GET /roj/faces': ok({ faces }),
    'PUT /roj/a/reaction': (body: { emoji: string | null }) => ok({ reaction: body.emoji, reactionFace: null, checking: false, kept: null }),
    ...routes,
  } as never);
  testAuth.client = client;
  renderWithProviders(<RojScreen onExit={vi.fn()} userId="u2" />);
  await screen.findByTestId('roj-react-open');
  await act(async () => undefined);
  // Nothing but the smile until it is asked for.
  expect(screen.queryByTestId('roj-react-row')).toBeNull();
  openRow();
  const answers = () => client.calls.filter((c) => c.path === '/roj/a/reaction').map((c) => c.body);
  return { client, answers };
}
/** The smile tapped: the faces are there to pick from. */
const openRow = (): void => void fireEvent.click(screen.getByTestId('roj-react-open'));
const chosen = (mark: RojReaction): string | null => screen.getByTestId(at(mark)).getAttribute('aria-checked');
/** A finger that rests on it for as long as holding asks. */
async function hold(mark: RojReaction): Promise<void> {
  const el = screen.getByTestId(at(mark));
  fireEvent.mouseDown(el, { button: 0, buttons: 1 });
  await act(async () => new Promise((done) => setTimeout(done, 700)));
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el);
}

/** A whole tap, as after a hold: the lift that ended the hold is not one. */
async function tap(mark: RojReaction): Promise<void> {
  const el = screen.getByTestId(at(mark));
  fireEvent.mouseDown(el, { button: 0, buttons: 1 });
  fireEvent.mouseUp(el, { button: 0 });
  await act(async () => void fireEvent.click(el));
}

describe('answering a friend’s day with a face', () => {
  it('waits behind a smile: a tap brings the faces and holds the time, and a tap beside them puts them away', async () => {
    const { answers } = await openFriend({ faces: [kept(HEARTS)] });
    expect(screen.getByTestId(at(HEARTS))).toBeTruthy();
    expect(clock.running).toBe(false);
    fireEvent.click(screen.getByTestId('roj-react-shut'));
    await waitFor(() => expect(screen.queryByTestId('roj-react-row')).toBeNull());
    expect(clock.running).toBe(true);
    expect(answers()).toEqual([]);
  });

  it('sends a face that is made already with one tap, and the faces go away again', async () => {
    const { answers } = await openFriend({ faces: [kept(HEARTS)] });
    fireEvent.click(screen.getByTestId(at(HEARTS)));
    await waitFor(() => expect(answers()).toEqual([{ emoji: HEARTS }]));
    expect(up.send).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('roj-react-row')).toBeNull());
    expect(screen.getByTestId('roj-react-mine')).toBeTruthy();
    // The time waits a moment on the answer in its place, then goes on.
    expect(clock.running).toBe(false);
    await waitFor(() => expect(clock.running).toBe(true), { timeout: 2000 });
  });

  it('takes an answer off with a tap on the chosen one', async () => {
    const { answers } = await openFriend({ faces: [kept(HEARTS)], shown: { reaction: HEARTS } });
    expect(chosen(HEARTS)).toBe('true');
    fireEvent.click(screen.getByTestId(at(HEARTS)));
    await waitFor(() => expect(answers()).toEqual([{ emoji: null }]));
    expect(screen.queryByTestId('roj-react-mine')).toBeNull();
  });

  it('shows the answer given large, where it can be taken off', async () => {
    const { answers } = await openFriend({ shown: { reaction: THUMB } });
    fireEvent.click(screen.getByTestId('roj-react-mine'));
    const sheet = await screen.findByTestId('roj-faces');
    expect(within(sheet).getByText('Your reaction')).toBeTruthy();
    expect(clock.running).toBe(false);
    fireEvent.click(screen.getByTestId('roj-action-off'));
    await waitFor(() => expect(answers()).toEqual([{ emoji: null }]));
    expect(screen.queryByTestId('roj-react-mine')).toBeNull();
  });

  it('takes the picture the first time, sends it, and keeps it for the next tap', async () => {
    const { answers } = await openFriend();
    fireEvent.click(screen.getByTestId(at(THUMB)));
    expect(clock.running).toBe(false);
    await act(async () => undefined);
    fireEvent.click(await screen.findByTestId('roj-face-shutter'));
    fireEvent.click(await screen.findByTestId('roj-face-send'));
    await waitFor(() => expect(answers()).toEqual([{ emoji: THUMB, pictureKey: 'key-1' }]));
    expect(up.send.mock.calls[0]![1]).toMatchObject({ uri: FACE.uri, use: 'face' });
    expect(screen.queryByTestId('roj-face-camera')).toBeNull();
    openRow();
    expect(chosen(THUMB)).toBe('true');
  });

  it('keeps no face the picture check refused: the answer goes back and the reason is said', async () => {
    up.send.mockResolvedValue({ ok: false, error: 'This picture can’t be shared.' });
    const { answers } = await openFriend();
    fireEvent.click(screen.getByTestId(at(THUMB)));
    await act(async () => undefined);
    fireEvent.click(await screen.findByTestId('roj-face-shutter'));
    fireEvent.click(await screen.findByTestId('roj-face-send'));
    expect(await screen.findByText('This picture can’t be shared.')).toBeTruthy();
    expect(answers()).toEqual([]);
    openRow();
    expect(chosen(THUMB)).toBe('false');
    // Nothing was kept, so the next tap takes a new one.
    fireEvent.click(screen.getByTestId(at(THUMB)));
    expect(await screen.findByTestId('roj-face-camera')).toBeTruthy();
  });

  it('sends the emoji alone when no picture is wanted, and remembers that', async () => {
    const { answers } = await openFriend();
    fireEvent.click(screen.getByTestId(at(HEARTS)));
    fireEvent.click(await screen.findByTestId('roj-face-without'));
    await waitFor(() => expect(answers()).toEqual([{ emoji: HEARTS, plain: true }]));
    openRow();
    fireEvent.click(screen.getByTestId(at(HEARTS)));
    await waitFor(() => expect(answers()).toHaveLength(2));
    openRow();
    fireEvent.click(screen.getByTestId(at(HEARTS)));
    expect(screen.queryByTestId('roj-face-camera')).toBeNull();
    await waitFor(() => expect(answers()).toHaveLength(3));
    expect(answers()[2]).toMatchObject({ emoji: HEARTS });
  });
});

/** The reactions that carry a ✕, by their test names. */
const crosses = (): (string | null | undefined)[] =>
  screen.queryAllByTestId('roj-face-cross').map((cross) => cross.closest('[data-testid^="roj-react-"]')?.getAttribute('data-testid'));

describe('holding a face', () => {
  const felt = vi.fn();
  let quiet = (): void => undefined;
  beforeEach(() => {
    felt.mockClear();
    quiet = onHaptic(felt);
  });
  afterEach(() => {
    quiet();
    resetHaptics();
  });

  it('sends nothing, holds the time, and a tap then deletes that face', async () => {
    const asked = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    /** Presses a button of the question last asked. */
    const press = async (style: string): Promise<void> => act(async () => void asked.mock.lastCall?.[2]?.find((b) => b.style === style)?.onPress?.());
    const { client, answers } = await openFriend({ faces: [kept(HEARTS), kept(THUMB)], routes: { [`DELETE /roj/faces/f-${THUMB}`]: ok(null) } });
    expect(crosses()).toEqual([]);
    await hold(THUMB);
    expect(screen.getByTestId('roj-react-done')).toBeTruthy();
    expect(clock.running).toBe(false);
    expect(felt.mock.calls.map(([event]) => event as string)).toContain('select');
    // Every face made carries a ✕, not only the one held, and nothing else does.
    expect(crosses()).toEqual([at(HEARTS), at(THUMB)]);
    expect(answers()).toEqual([]);

    await tap(THUMB);
    expect(asked.mock.lastCall?.[0]).toContain(THUMB);
    await press('cancel');
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(crosses()).toEqual([at(HEARTS), at(THUMB)]);
    await tap(THUMB);
    await press('destructive');
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === `/roj/faces/f-${THUMB}`)).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('roj-react-done')).toBeNull());
    expect(crosses()).toEqual([]);
    expect(answers()).toEqual([]);
    // Gone, so a tap takes it anew.
    await tap(THUMB);
    expect(await screen.findByTestId('roj-face-camera')).toBeTruthy();
  });

  it('lets go of an emoji sent without a picture, asking nothing', async () => {
    const asked = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openFriend();
    fireEvent.click(screen.getByTestId(at(WOW)));
    fireEvent.click(await screen.findByTestId('roj-face-without'));
    await waitFor(() => expect(screen.queryByTestId('roj-face-camera')).toBeNull());
    openRow();
    await hold(WOW);
    expect(crosses()).toEqual([at(WOW)]);
    await tap(WOW);
    expect(asked).not.toHaveBeenCalled();
    expect(crosses()).toEqual([]);
  });

  it('ends with a tap anywhere else', async () => {
    const { answers } = await openFriend({ faces: [kept(HEARTS)] });
    await hold(HEARTS);
    fireEvent.click(screen.getByTestId('roj-react-done'));
    expect(screen.queryByTestId('roj-react-done')).toBeNull();
    // Back to picking one; only the next tap beside them puts the faces away.
    expect(screen.getByTestId('roj-react-shut')).toBeTruthy();
    await hold(HEARTS);
    fireEvent.click(screen.getByTestId(at(THUMB)));
    expect(screen.queryByTestId('roj-react-done')).toBeNull();
    expect(screen.queryByTestId('roj-face-camera')).toBeNull();
    expect(answers()).toEqual([]);
  });

  it('does nothing on one that is not made yet', async () => {
    await openFriend({ faces: [kept(HEARTS)] });
    await hold(THUMB);
    expect(screen.queryByTestId('roj-react-done')).toBeNull();
  });
});

describe('the faces on your own day', () => {
  const seen: RojSeenBy[] = [
    { user: person('u2', 'bawer'), seenAt: new Date().toISOString(), reacted: { reaction: HEARTS, face: 'https://pics.test/b.webp', faceId: 'fb' } },
    { user: person('u3', 'narin'), seenAt: new Date().toISOString(), reacted: { reaction: THUMB, face: null, faceId: null } },
    { user: person('u4', 'azad'), seenAt: new Date().toISOString(), reacted: null },
  ];
  async function openOwn(routes: Record<string, unknown> = {}) {
    const mine = item('m', { seenBy: 3, reacted: { count: 2, latest: seen.slice(0, 2).map((p) => p.reacted!) } });
    const client = fakeClient({ 'GET /roj': ok({ own: [mine], friends: [] }), 'GET /roj/m/seen': ok({ people: seen }), ...routes } as never);
    testAuth.client = client;
    renderWithProviders(<RojScreen onExit={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('roj-seen-by'));
    return client;
  }

  it('stand beside who saw it, and open large to go through one by one', async () => {
    await openOwn();
    expect(await screen.findByTestId('roj-reacted-u2')).toBeTruthy();
    expect(screen.queryByTestId('roj-reacted-u4')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-reacted-u3'));
    const sheet = await screen.findByTestId('roj-faces');
    expect(within(sheet).getByText('narin’s reaction')).toBeTruthy();
    // An emoji alone holds no picture to report.
    expect(screen.queryByTestId('roj-action-report')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-faces-0'));
    expect(within(sheet).getByText('bawer’s reaction')).toBeTruthy();
    expect(screen.getByTestId('roj-action-report')).toBeTruthy();
  });

  it('are taken off by you, and the next one is shown', async () => {
    const client = await openOwn({ 'DELETE /roj/m/reactions/u2': ok(null) });
    fireEvent.click(await screen.findByTestId('roj-reacted-u2'));
    fireEvent.click(await screen.findByTestId('roj-action-off'));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/roj/m/reactions/u2')).toBe(true));
    expect(screen.getByText('narin’s reaction')).toBeTruthy();
  });

  it('says why when one could not be taken off', async () => {
    await openOwn({ 'DELETE /roj/m/reactions/u2': fail({ kind: 'network', message: 'offline' }) });
    fireEvent.click(await screen.findByTestId('roj-reacted-u2'));
    fireEvent.click(await screen.findByTestId('roj-action-off'));
    await waitFor(() => expect(screen.queryAllByText(/connection|internet|offline|reach/i).length).toBeGreaterThan(0));
  });
});
