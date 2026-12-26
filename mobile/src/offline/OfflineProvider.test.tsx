// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('expo-file-system/legacy', () => import('./testing/files'));
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }) }));
// The phone app's own store, on a stand-in file system.
vi.mock('./store', async (original) => ({ ...(await original<typeof import('./store')>()), offlineSupported: () => true }));
vi.mock('../auth/AuthContext', async () => {
  const auth = await import('../reports/testing/auth');
  return { ...auth, useAuth: () => ({ ...auth.useAuth(), fromPhone }) };
});
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { OfflineUnit } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { resetFiles } from './testing/files';
import { DownloadsScreen } from './DownloadsScreen';
import { OfflineProvider } from './OfflineProvider';
import { useOffline } from './OfflineContext';
import { keepUnit, readKept } from './store';

let fromPhone = false;
patchReactNativeWeb({ reduceMotion: true });

const pack: OfflineUnit = {
  downloadId: 'd1',
  unitId: 'u1',
  courseId: 'c1',
  title: 'Greetings',
  dialect: 'kurmanji',
  lessonLang: 'en',
  downloadedAt: '2026-11-20T10:00:00.000Z',
  bytes: 900,
  audio: [],
  lessons: [{ lessonId: 'l1', title: 'Hello', grammarMd: null, exercises: [] }],
};
const DAY = 86_400_000;
const inDays = (days: number): string => new Date(Date.now() + days * DAY).toISOString();
const me = { id: 'me', username: 'rojda', email: 'r@example.com', displayName: null, profilePhotoUrl: null, emailVerified: true };

/** What the lesson screen asks: whether this phone may play the lesson. */
function Playable(): React.JSX.Element {
  return <span data-testid="playable">{useOffline()?.unitOf('l1') ? 'yes' : 'no'}</span>;
}

const onLesson = vi.fn();
const onLessons = vi.fn();
function show(premiumUntil: string, premium: boolean): void {
  testAuth.client = fakeClient();
  testAuth.user = { ...me, premiumUntil, premium };
  renderWithProviders(
    <OfflineProvider>
      <DownloadsScreen onExit={() => undefined} onLesson={onLesson} onLessons={onLessons} />
      <Playable />
    </OfflineProvider>,
  );
}

beforeEach(async () => {
  fromPhone = false;
  onLesson.mockClear();
  resetFiles();
  localStorage.clear();
  await keepUnit('me', pack, () => undefined);
});
afterEach(cleanup);

describe('downloads and the end of Hevalo+', () => {
  it('opens a member’s downloads', async () => {
    show(inDays(3), true);
    fireEvent.click(await screen.findByRole('button', { name: 'Hello' }));
    expect(onLesson).toHaveBeenCalledWith('l1', 'c1');
    expect(screen.queryByTestId('downloads-shut')).toBeNull();
    expect(screen.getByTestId('playable').textContent).toBe('yes');
  });

  it('removes them once Hevalo says membership has ended', async () => {
    show(inDays(-1), false);
    expect(await screen.findByText('Nothing downloaded yet')).toBeTruthy();
    await waitFor(async () => expect(await readKept()).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Go to lessons' }));
    expect(onLessons).toHaveBeenCalled();
  });

  it('keeps them shut with no connection past the end, and says how they open again', async () => {
    fromPhone = true;
    show(inDays(-1), true);
    expect((await screen.findByTestId('downloads-shut')).textContent).toContain('Go online once');
    fireEvent.click(screen.getByRole('button', { name: 'Hello' }));
    expect(onLesson).not.toHaveBeenCalled();
    expect(screen.getByTestId('playable').textContent).toBe('no');
    expect((await readKept())?.units).toHaveLength(1);
  });

  it('never removes them on the phone’s own clock, since a plan may have renewed', async () => {
    show(inDays(-1), true);
    await screen.findByTestId('downloads-shut');
    expect((await readKept())?.units).toHaveLength(1);
  });
});
