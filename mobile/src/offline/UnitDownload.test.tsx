// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { OfflineUnit } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { OfflineContext, type DownloadState, type KeptUnit, type OfflineValue } from './OfflineContext';
import { UnitDownload } from './UnitDownload';

patchReactNativeWeb({ reduceMotion: true });
const ME = { id: 'me', username: 'rojda', email: 'r@example.com', displayName: null, profilePhotoUrl: null, emailVerified: true };
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...ME, knownAdult: true, premiumUntil: '2999-01-01T00:00:00.000Z' };
});
afterEach(cleanup);

const kept = (unitId: string, lessons = ['l1', 'l2']): KeptUnit => ({
  unitId,
  courseId: 'c1',
  downloadId: `d-${unitId}`,
  title: unitId,
  lessons: lessons.map((lessonId) => ({ lessonId, title: lessonId })),
  bytes: 1_000_000,
  downloadedAt: '2026-11-20T10:00:00.000Z',
  packLength: 10,
  whole: true,
});

const pack: OfflineUnit = {
  downloadId: 'd1',
  unitId: 'u1',
  courseId: 'c1',
  title: 'Greetings',
  dialect: null,
  lessonLang: 'en',
  downloadedAt: '2026-11-20T10:00:00.000Z',
  lessons: [],
  audio: [],
  bytes: 4_200_000,
};

function offline(over: Partial<OfflineValue> & { state?: DownloadState } = {}): OfflineValue {
  const { state = { kind: 'none' }, ...rest } = over;
  return {
    supported: true,
    online: true,
    member: true,
    units: [],
    waiting: 0,
    stateOf: () => state,
    unitOf: () => null,
    prepare: vi.fn(async () => ok(pack)),
    download: vi.fn(async () => true),
    resume: vi.fn(async () => true),
    remove: vi.fn(async () => undefined),
    load: vi.fn(async () => null),
    finish: vi.fn(async () => undefined),
    ...rest,
  };
}

function show(value: OfflineValue, current = true) {
  renderWithProviders(
    <OfflineContext.Provider value={value}>
      <UnitDownload unitId="u1" title="Greetings" lessonIds={['l1', 'l2']} current={current} />
    </OfflineContext.Provider>,
  );
  return value;
}

describe('a chapter’s download on the path', () => {
  it('says how much room it takes before downloading, and downloads once agreed', async () => {
    const value = show(offline());
    fireEvent.click(screen.getByRole('button', { name: 'Download for offline' }));
    expect(await screen.findByText('It takes 4.2 MB on your phone.')).toBeTruthy();
    expect(screen.getByText('Up to 5 chapters stay downloaded at a time.')).toBeTruthy();
    expect(value.download).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(value.download).toHaveBeenCalledWith(pack));
    expect(value.prepare).toHaveBeenCalledWith('u1');
  });

  it('shows a download coming in', () => {
    show(offline({ state: { kind: 'downloading', share: 0.45 } }));
    expect(screen.getByText('Downloading… 45%')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('45');
  });

  it('shows a kept chapter, which opens Downloads', () => {
    show(offline({ state: { kind: 'kept', unit: kept('u1') } }));
    fireEvent.click(screen.getByRole('button', { name: 'Downloaded for offline' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Downloads');
  });

  it('offers to bring a kept chapter up to date once the path has changed a lesson', async () => {
    const value = show(offline({ state: { kind: 'outdated', unit: kept('u1') }, units: [kept('u1')] }));
    fireEvent.click(screen.getByRole('button', { name: 'Update the download' }));
    expect(await screen.findByText('Update “Greetings”?')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    await waitFor(() => expect(value.download).toHaveBeenCalledWith(pack));
  });

  it('goes on with a download cut short', async () => {
    const value = show(offline({ state: { kind: 'stopped' } }));
    fireEvent.click(screen.getByRole('button', { name: 'The download stopped. Tap to finish it' }));
    await waitFor(() => expect(value.resume).toHaveBeenCalledWith('u1'));
  });

  it('says when the phone already keeps as many chapters as it can, without asking the server', () => {
    const full = ['a', 'b', 'c', 'd', 'e'].map((id) => kept(id));
    const value = show(offline({ units: full }));
    fireEvent.click(screen.getByRole('button', { name: 'Download for offline' }));
    expect(screen.getByText('This phone already keeps 5 chapters, the most it can. Remove one in Downloads to make room.')).toBeTruthy();
    expect(value.prepare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Downloads' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Downloads');
  });

  it('says why a download could not be prepared', async () => {
    show(offline({ prepare: vi.fn(async () => fail({ code: 'PARENTAL_PAUSED', message: 'Hevalo is resting right now', status: 403 })) }));
    fireEvent.click(screen.getByRole('button', { name: 'Download for offline' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  });
});

describe('the same place for someone who is not a member', () => {
  it('says once, under the chapter they are in, that downloads come with Hevalo+, and opens it', () => {
    testAuth.user = { ...ME, knownAdult: true, premiumUntil: null };
    show(offline({ member: false }));
    fireEvent.click(screen.getByRole('button', { name: 'With Hevalo+, you can download chapters to learn offline' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'offline' });
  });

  it('says nothing under the other chapters', () => {
    testAuth.user = { ...ME, knownAdult: true, premiumUntil: null };
    show(offline({ member: false }), false);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says nothing to someone Hevalo+ is never offered to', () => {
    testAuth.user = { ...ME, premiumUntil: null };
    show(offline({ member: false }));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
