// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Linking } from 'react-native';
import { PROVIDER, type MyCopyrightNotice } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { CopyrightNotices } from './CopyrightNotices';
import { CounterNoticeScreen } from './CounterNoticeScreen';

patchReactNativeWeb({ reduceMotion: true });

const NOTICES = 'GET /me/copyright/notices';
const COUNTER = 'POST /me/copyright/notices/n1/counter';
const someone = testAuth.user;

const notice = (over: Partial<MyCopyrightNotice> = {}): MyCopyrightNotice => ({
  id: 'n1',
  reference: 'CN-1A2B3C4D',
  claimant: 'Zelal',
  work: 'A drawing of a partridge',
  target: { type: 'library_post', id: 'p1' },
  decidedAt: '2026-10-10T09:00:00.000Z',
  status: 'actioned',
  counterNotice: null,
  canCounter: true,
  counterDeadline: '2027-04-10T09:00:00.000Z',
  ...over,
});

beforeEach(() => {
  testAuth.user = { ...someone, knownAdult: true };
  vi.mocked(navigation.navigate).mockClear();
});
afterEach(() => {
  cleanup();
  testAuth.user = someone;
  vi.restoreAllMocks();
});

describe('copyright notices on Account standing', () => {
  it('names what was taken down for whom, and opens the counter-notice', async () => {
    testAuth.client = fakeClient({ [NOTICES]: ok({ notices: [notice()] }) });
    renderWithProviders(<CopyrightNotices />);
    expect(await screen.findByText('CN-1A2B3C4D')).toBeTruthy();
    expect(screen.getByText('Zelal')).toBeTruthy();
    expect(screen.getByText('A drawing of a partridge')).toBeTruthy();
    fireEvent.click(screen.getByTestId('counter-start'));
    expect(navigation.navigate).toHaveBeenCalledWith('CounterNotice', { id: 'n1' });
  });

  it('offers nothing once one is sent or the time is over', async () => {
    testAuth.client = fakeClient({
      [NOTICES]: ok({
        notices: [
          notice({ status: 'countered', canCounter: false, counterNotice: { createdAt: '2026-10-12T09:00:00.000Z' } }),
          notice({ id: 'n2', canCounter: false }),
        ],
      }),
    });
    renderWithProviders(<CopyrightNotices />);
    expect(await screen.findByText(/^You sent a counter-notice on/)).toBeTruthy();
    expect(screen.getByText('The time to send a counter-notice has passed.')).toBeTruthy();
    expect(screen.queryByTestId('counter-start')).toBeNull();
  });

  it('has a parent write by email for somebody under 18, and says why', async () => {
    testAuth.user = { ...someone, knownAdult: false };
    testAuth.client = fakeClient({ [NOTICES]: ok({ notices: [notice()] }) });
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    renderWithProviders(<CopyrightNotices />);
    expect(await screen.findByText(/a parent or guardian sends it for you/)).toBeTruthy();
    expect(screen.getByText(/quoting CN-1A2B3C4D/)).toBeTruthy();
    expect(screen.queryByTestId('counter-start')).toBeNull();
    fireEvent.click(screen.getByTestId('counter-email'));
    expect(open).toHaveBeenCalledWith(`mailto:${PROVIDER.copyrightEmail}`);
  });

  it('shows nothing to somebody without one', async () => {
    const client = fakeClient({ [NOTICES]: ok({ notices: [] }) });
    testAuth.client = client;
    const { container } = renderWithProviders(<CopyrightNotices />);
    await waitFor(() => expect(client.calls).toHaveLength(1));
    expect(container.textContent).toBe('');
  });
});

describe('the counter-notice', () => {
  const write = (field: string, value: string): void => {
    fireEvent.change(screen.getByTestId(`counter-${field}`), { target: { value } });
  };
  const fillIn = (): void => {
    write('name', 'Rojda Demir');
    write('address', '1 Example Street, Amsterdam');
    write('email', 'rojda@example.com');
    write('statement', 'I drew it myself.');
    write('signature', 'Rojda Demir');
    fireEvent.click(screen.getByTestId('counter-goodFaith'));
    fireEvent.click(screen.getByTestId('counter-consent'));
  };

  it('says what is missing once Send is tapped, and sends nothing', () => {
    const client = fakeClient({});
    testAuth.client = client;
    renderWithProviders(<CounterNoticeScreen id="n1" onExit={() => undefined} />);
    expect(screen.queryByText('Fill this in.')).toBeNull();
    fireEvent.click(screen.getByTestId('counter-send'));
    for (const field of ['name', 'address', 'statement', 'goodFaith', 'consent', 'signature']) expect(screen.getByTestId(`counter-${field}-problem`)).toBeTruthy();
    expect(screen.queryByTestId('counter-phone-problem')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('counter-name'));
    expect(client.calls).toHaveLength(0);
  });

  it('sends it once and says from when the post can come back', async () => {
    const client = fakeClient({ [COUNTER]: ok({ createdAt: '2026-10-12T09:00:00.000Z', restoreNotBefore: '2026-10-26T09:00:00.000Z' }) });
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<CounterNoticeScreen id="n1" onExit={onExit} />);
    fillIn();
    fireEvent.click(screen.getByTestId('counter-send'));
    expect(await screen.findByText('Your counter-notice is sent.')).toBeTruthy();
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0]!.body).toEqual({
      name: 'Rojda Demir',
      address: '1 Example Street, Amsterdam',
      phone: null,
      email: 'rojda@example.com',
      statement: 'I drew it myself.',
      goodFaith: true,
      consent: true,
      signature: 'Rojda Demir',
    });
    fireEvent.click(screen.getByTestId('counter-done'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('says why the server refused it, and keeps what was written', async () => {
    testAuth.client = fakeClient({ [COUNTER]: fail({ kind: 'client', status: 409, code: 'COUNTER_WINDOW_CLOSED' }) });
    renderWithProviders(<CounterNoticeScreen id="n1" onExit={() => undefined} />);
    fillIn();
    fireEvent.click(screen.getByTestId('counter-send'));
    expect(await screen.findByText('The time to send a counter-notice for this one has passed.')).toBeTruthy();
    expect((screen.getByTestId('counter-statement') as HTMLTextAreaElement).value).toBe('I drew it myself.');
  });
});
