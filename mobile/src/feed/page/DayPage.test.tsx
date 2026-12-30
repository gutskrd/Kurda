// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { NO_LAYERS, type RojItem } from '@kurda/shared';
import { setPostSound } from '../../feed/voice/postSound';
import { setFilms } from '../../feedback/filmPref';
import { navigation } from '../../play/testing/navigation';
import { ok, testAuth } from '../../reports/testing/auth';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { videos } from '../../roj/film/testing/video';
import { resetRoj } from '../../roj/store';
import { doubleTap } from '../../testing/finger';
import { quietPerson } from '../quiet';
import { FIRST, openHome, post, turnTo } from '../testing/home';
import type { HomePageItem } from './useHomePages';

patchReactNativeWeb({ reduceMotion: false });
const signedIn = testAuth.user;
const NOW = Date.now();
const HOUR = 3_600_000;

const passing = (over: Partial<RojItem> = {}): HomePageItem => ({
  type: 'day',
  key: 'day:v',
  day: {
    user: { id: 'u-zelal', username: 'zelal', displayName: 'Zelal', avatarUrl: null },
    item: {
      id: 'v',
      kind: 'words',
      picture: null,
      face: null,
      ground: 'meadow',
      card: null,
      layers: NO_LAYERS,
      createdAt: new Date(NOW - 2 * HOUR).toISOString(),
      expiresAt: new Date(NOW + 22 * HOUR).toISOString(),
      seen: false,
      reaction: null,
      ...over,
    },
  },
});
const film = (over: Partial<RojItem> = {}): HomePageItem => passing({ kind: 'video', ground: null, picture: 'https://cdn.test/v.jpg', video: { url: 'https://cdn.test/v.mp4', ms: 9000 }, ...over });
const video = () => videos.of('https://cdn.test/v.mp4');
const ROUTES = {
  'POST /roj/seen': ok(null),
  'POST /roj/v/watched': ok(null),
  'GET /roj/faces': ok({ faces: [] }),
};
/** Home with today, a post, the day and another post. */
const open = (day: HomePageItem, routes = {}) => openHome([post('a'), day, post('b')], { ...ROUTES, ...routes });
const sent = (client: ReturnType<typeof open>, path: string) => client.calls.filter((c) => c.method !== 'GET' && c.path === path).map((c) => c.body);

beforeEach(() => {
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  navigation.navigate.mockReset();
  testAuth.user = { ...signedIn!, id: 'me', knownAdult: true };
  resetRoj();
  videos.reset();
  setFilms(true);
  setPostSound('auto');
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  patchReactNativeWeb({ reduceMotion: false });
  vi.restoreAllMocks();
});

describe('somebody’s day between the posts', () => {
  it('says whose it is and since when, opens the whole day there, and is told as seen once it has stood', async () => {
    const client = open(passing());
    await screen.findByText('Words a');
    turnTo(2);
    const page = within(await screen.findByTestId('day-page'));
    expect(page.getByText('2h')).toBeTruthy();
    fireEvent.click(page.getByText('Zelal’s day'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: 'u-zelal', itemId: 'v', only: true });
    expect(sent(client, '/roj/seen')).toEqual([]);
    await waitFor(() => expect(sent(client, '/roj/seen')).toEqual([{ ids: ['v'] }]), { timeout: 2500 });
    // A day is no post: Home's own list of what was looked at leaves it out.
    turnTo(3);
    expect(client.calls.some((c) => c.path === '/home/seen' && JSON.stringify(c.body).includes('v"'))).toBe(false);
  });

  it('is asked for only where the posts are neither narrowed nor ordered', async () => {
    const client = open(passing());
    await screen.findByText('Words a');
    expect(client.calls.some((c) => c.path === FIRST && FIRST.endsWith('&days=1'))).toBe(true);
  });

  it('takes two taps for a reaction, and one more for another in the row of faces', async () => {
    const client = open(passing(), { 'PUT /roj/v/reaction': ok({ reaction: '😍', reactionFace: null }) });
    await screen.findByText('Words a');
    turnTo(2);
    await doubleTap(await screen.findByTestId('day-stage'));
    await waitFor(() => expect(sent(client, '/roj/v/reaction')).toEqual([expect.objectContaining({ emoji: '😍' })]), { timeout: 2500 });
    const page = within(screen.getByTestId('day-page'));
    expect(await page.findByRole('button', { name: 'Your reaction 😍' })).toBeTruthy();
    // It is there already: two more taps leave it.
    await doubleTap(screen.getByTestId('day-stage'));
    expect(sent(client, '/roj/v/reaction')).toHaveLength(1);
  });

  it('goes at once with Less from, which its menu offers first', async () => {
    const client = open(passing(), { 'PUT /me/less-from/u-zelal': ok({ ok: true }), 'DELETE /me/less-from/u-zelal': ok({ ok: true }), 'GET /users/u-zelal': ok({}) });
    await screen.findByText('Words a');
    turnTo(2);
    fireEvent.click(within(await screen.findByTestId('day-page')).getByTestId('page-menu'));
    fireEvent.click(await screen.findByText('Less from Zelal'));
    await waitFor(() => expect(screen.queryByTestId('day-page')).toBeNull());
    expect(sent(client, '/me/less-from/u-zelal')).toEqual([{}]);
    // Undone, it stands where it was.
    await act(async () => void (await quietPerson(client, 'less', 'u-zelal', false)));
    expect(screen.getByTestId('day-page')).toBeTruthy();
  });
});

describe('a video on it', () => {
  it('plays over and over while its page stands, and tells how much was watched as it is left', async () => {
    const client = open(film());
    await screen.findByText('Words a');
    turnTo(1);
    // Ready beforehand, and still.
    await waitFor(() => expect(video()).toBeDefined());
    expect(video()!.playing).toBe(false);
    turnTo(2);
    await waitFor(() => expect(video()!.playing).toBe(true));
    expect(video()!.loop).toBe(true);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(sent(client, '/roj/v/watched')).toEqual([]);
    turnTo(3);
    await waitFor(() => expect(sent(client, '/roj/v/watched')).toEqual([{ ms: expect.any(Number), ended: false }]));
    expect(video()!.playing).toBe(false);
  });

  it('tells it once, though the player stops a moment after it is asked to', async () => {
    const client = open(film());
    await screen.findByText('Words a');
    turnTo(2);
    await waitFor(() => expect(video()?.playing).toBe(true));
    vi.spyOn(video()!, 'pause').mockImplementation(() => {});
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    turnTo(3);
    await waitFor(() => expect(sent(client, '/roj/v/watched')).toHaveLength(1));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    cleanup();
    expect(sent(client, '/roj/v/watched')).toHaveLength(1);
  });

  it('waits for a tap under Reduce Motion, and asks for nothing until then', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    open(film());
    await screen.findByText('Words a');
    turnTo(2);
    const play = await screen.findByTestId('roj-film-play');
    expect(video()).toBeUndefined();
    fireEvent.click(play);
    await waitFor(() => expect(video()?.playing).toBe(true));
  });

  it('stops while its menu is open, and stays a picture where it cannot be played', async () => {
    open(film());
    await screen.findByText('Words a');
    turnTo(2);
    await waitFor(() => expect(video()?.playing).toBe(true));
    const page = within(screen.getByTestId('day-page'));
    fireEvent.click(page.getByTestId('page-menu'));
    await waitFor(() => expect(video()!.playing).toBe(false));
    act(() => video()!.break());
    expect(page.queryByTestId('roj-film-sound')).toBeNull();
  });
});
