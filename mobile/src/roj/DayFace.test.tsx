// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { NO_LAYERS, type RojItem, type RojSign } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { DayFace } from './DayFace';
import { findDay, noteSeen, resetRoj } from './store';

patchReactNativeWeb({ reduceMotion: true });
const me = testAuth.user!;
const HOUR = 3_600_000;
const NOW = Date.now();
const at = (hours: number): string => new Date(NOW + hours * HOUR).toISOString();
const item = (id: string, ends: number, seen = false): RojItem => ({
  id, kind: 'words', picture: null, face: null, ground: 'tea', card: null, layers: NO_LAYERS, createdAt: at(ends - 24), expiresAt: at(ends), seen, reaction: null,
});
const profile = vi.fn();
const face = (sign?: RojSign) =>
  renderWithProviders(
    <DayFace userId="u7" name="Dilan" sign={sign} size={32} room={6} onPress={profile}>
      <Text>face</Text>
    </DayFace>,
  );
const press = () => fireEvent.click(screen.getByText('face'));
const spoken = () => screen.getByRole('button').getAttribute('aria-label');
const held = (items: RojItem[]) => fakeClient({ 'GET /roj/of/u7': ok({ day: { user: { id: 'u7', username: 'dilan', displayName: 'Dilan', avatarUrl: null }, items } }), 'POST /roj/seen': ok(null) });

beforeEach(() => {
  profile.mockReset();
  navigation.navigate.mockReset();
  resetRoj();
});
afterEach(() => {
  cleanup();
  testAuth.user = me;
});

describe('a face beside somebody’s words', () => {
  it('opens the person while they have no day, or one that ran out since the page was read', () => {
    face();
    expect(screen.queryByTestId('rays-up')).toBeNull();
    press();
    cleanup();
    face({ until: at(-0.1), fresh: true });
    expect(spoken()).toBe('Dilan');
    press();
    expect(profile).toHaveBeenCalledTimes(2);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('wears the rays of a day the reader may open, and opens it alone', () => {
    face({ until: at(12), fresh: true });
    expect(screen.getByTestId('rays-up')).toBeTruthy();
    expect(spoken()).toBe('Dilan’s day, new');
    press();
    expect(navigation.navigate).toHaveBeenCalledWith('Roj', { userId: 'u7', only: true });
    expect(profile).not.toHaveBeenCalled();
  });

  it('knows what was seen since the page was read, until the page tells of something newer', async () => {
    const client = held([item('a', 10)]);
    await findDay(client, me.id, 'u7', true);
    const { rerender } = face({ until: at(10), fresh: true });
    expect(spoken()).toMatch(/new$/);
    act(() => noteSeen(client, 'a'));
    expect(spoken()).toMatch(/seen$/);
    rerender(
      <DayFace userId="u7" name="Dilan" sign={{ until: at(20), fresh: true }} size={32} room={6} onPress={profile}>
        <Text>face</Text>
      </DayFace>,
    );
    expect(spoken()).toMatch(/new$/);
    press();
    // What was read before is let go of, so opening it reads the newer one.
    await findDay(client, me.id, 'u7', true);
    expect(client.calls.filter((c) => c.path === '/roj/of/u7')).toHaveLength(2);
  });

  it('is only a face to a guest', () => {
    testAuth.user = { ...me, guest: true } as never;
    face({ until: at(12), fresh: true });
    press();
    expect(screen.queryByTestId('rays-up')).toBeNull();
    expect(profile).toHaveBeenCalledTimes(1);
  });
});
