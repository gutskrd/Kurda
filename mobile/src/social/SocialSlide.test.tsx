// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { SocialSlide } from './SocialSlide';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

// A phone's screen: jsdom's window has no size, and the panel is a share of its width.
Object.defineProperty(window, 'visualViewport', { value: { height: 800, width: 400, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

/** A finger on `from`, sideways `dx` points in steps of 20, `msPerStep` apart (without, let go of slowly), and off. */
function swipe(from: Element, dx: number, msPerStep?: number): void {
  let time = 1_000_000;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => time);
  const at = (x: number) => ({ clientX: x, clientY: 300, pageX: x, pageY: 300, buttons: 1 });
  fireEvent.mouseDown(from, { ...at(200), button: 0 });
  for (let x = 200; Math.abs(x - 200) < Math.abs(dx); x += Math.sign(dx) * 20) {
    fireEvent.mouseMove(from, at(x));
    time += msPerStep ?? 1;
  }
  fireEvent.mouseMove(from, at(200 + dx));
  // Let go slowly: held still a moment first, so it lifts with no speed.
  if (msPerStep === undefined) time += 200;
  fireEvent.mouseUp(from, at(200 + dx));
  clock.mockRestore();
}

function open(onClose: () => void): void {
  testAuth.client = fakeClient({ 'GET /me/social': ok({ friends: [], newFollowers: [], groups: [], unread: { notifications: 0, groups: 0, followers: 0 } }) });
  renderWithProviders(<SocialSlide open onClose={onClose} />);
}

describe('the new-message panel under a finger, as the menu is', () => {
  it('closes when pushed most of the way back to the right edge', () => {
    const onClose = vi.fn();
    open(onClose);
    swipe(screen.getByText('New message'), 260);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a quick flick towards its edge from barely moved', () => {
    const onClose = vi.fn();
    open(onClose);
    swipe(screen.getByText('New message'), 60, 10);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when let go a little way along, and when pulled the other way', () => {
    const onClose = vi.fn();
    open(onClose);
    swipe(screen.getByText('New message'), 60);
    swipe(screen.getByText('New message'), -120);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('the new-message panel with nobody about', () => {
  it('says so under the friends online, where they would be, and not under the ones who are away', async () => {
    testAuth.client = fakeClient({
      'GET /me/social': ok({ friends: [{ userId: 'u2', username: 'rojda', online: false, lastSeenAt: null }], newFollowers: [], groups: [], unread: { notifications: 0, groups: 0, followers: 0 } }),
    });
    renderWithProviders(<SocialSlide open onClose={() => undefined} />);
    const note = await screen.findByText('Nobody right now.');
    const online = screen.getByText('Friends online');
    const away = screen.getByText('Offline');
    // In the order the panel reads: the heading, its note, and then the friends who are away.
    expect(online.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.compareDocumentPosition(away) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('a long list of people', () => {
  it('draws the rows near the screen rather than every friend, each under its heading', async () => {
    const friends = Array.from({ length: 300 }, (_, i) => ({ userId: `f${i}`, username: `heval${i}`, displayName: null, avatarUrl: null, online: i < 2, lastSeenAt: null, activity: null }));
    testAuth.client = fakeClient({
      'GET /me/social': ok({ friends, newFollowers: [{ userId: 'r1', username: 'dilan', displayName: null, avatarUrl: null, status: 'follower' }], groups: [{ id: 'g1', name: 'Komela', memberCount: 3, unread: 2, photoUrl: null }], unread: { notifications: 0, groups: 2, followers: 1 } }),
    });
    renderWithProviders(<SocialSlide open onClose={() => undefined} />);
    expect(await screen.findByText('heval0')).toBeTruthy();
    for (const name of ['dilan', 'heval1', 'Komela', 'heval2']) expect(screen.getByText(name)).toBeTruthy();
    expect(screen.queryByText('heval299')).toBeNull();
  });
});
