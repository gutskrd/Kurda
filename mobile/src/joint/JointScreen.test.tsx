// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../realtime/RealtimeProvider', () => import('./testing/board'));
vi.mock('../composer/PostCamera', () => import('./testing/camera'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { JOINT_OPEN_MAX, type JointCard, type JointFriend } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { watchDialogs } from '../testing/dialogs';
import { JointScreen } from './JointScreen';
import { JointStart } from './JointStart';
import { BOARD, board, person, wire } from './testing/board';

patchReactNativeWeb({ reduceMotion: true });

const me = testAuth.user.id;
const rojda = person('u-rojda', 'Rojda');
const card = (over: Partial<JointCard> = {}): JointCard => ({ id: BOARD, starter: 'u-rojda', people: [person(me, 'Zelal', { asked: true }), rojda], asked: true, pages: 1, updatedAt: '2026-12-28T10:00:00Z', ...over });
const friend = (id: string, name: string, no?: JointFriend['no']): JointFriend => ({ id, username: name.toLowerCase(), displayName: name, avatarUrl: null, ...(no ? { no } : {}) });
const tap = (id: string): void => void fireEvent.click(screen.getByTestId(id));
const news = { onExit: vi.fn(), onPosted: vi.fn(), onOpen: vi.fn() };

beforeEach(() => {
  wire.said = [];
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe('being asked to a post', () => {
  const asked = () => {
    const at = board(me, { starter: 'u-rojda', cards: [card()] });
    testAuth.client = at.client;
    renderWithProviders(<JointScreen boardId={BOARD} onExit={news.onExit} onPosted={news.onPosted} />);
    return at;
  };

  it('says who asks, and opens the page after a yes', async () => {
    const at = asked();
    expect((await screen.findByTestId('joint-asked')).textContent).toContain('Rojda wants to make a post with you');
    // Nobody is on it before they said so.
    expect(at.calls.some((call) => call.path === `/joint/${BOARD}`)).toBe(false);
    tap('joint-join');
    expect(await screen.findByTestId('joint-stage')).toBeTruthy();
    expect(at.calls.some((call) => call.path === `/joint/${BOARD}/join`)).toBe(true);
  });

  it('takes a no as an answer, and the cross as none', async () => {
    const at = asked();
    await screen.findByTestId('joint-asked');
    tap('joint-close');
    expect(news.onExit).toHaveBeenCalledTimes(1);
    expect(at.calls.some((call) => call.method === 'DELETE')).toBe(false);
    tap('joint-no');
    await waitFor(() => expect(news.onExit).toHaveBeenCalledTimes(2));
    expect(at.calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/joint/${BOARD}/people/${me}` });
  });

  it('says when it is over already', async () => {
    const at = asked();
    await screen.findByTestId('joint-asked');
    at.at.gone = true;
    tap('joint-join');
    expect(await screen.findByTestId('joint-gone')).toBeTruthy();
  });

  it('opens straight away for whoever is on it', async () => {
    testAuth.client = board(me, { cards: [card({ asked: false })] }).client;
    renderWithProviders(<JointScreen boardId={BOARD} on onExit={news.onExit} onPosted={news.onPosted} />);
    expect(await screen.findByTestId('joint-stage')).toBeTruthy();
  });
});

describe('who is on it', () => {
  const open = async (over: Parameters<typeof board>[1] = {}) => {
    const at = board(me, over);
    testAuth.client = at.client;
    renderWithProviders(<JointScreen boardId={BOARD} on onExit={news.onExit} onPosted={news.onPosted} />);
    await screen.findByTestId('joint-stage');
    tap('joint-people');
    await screen.findByTestId('joint-people-sheet');
    return at;
  };

  it('lets the one who started it take somebody off, after asking, with all they made', async () => {
    const dialogs = watchDialogs();
    const at = await open();
    tap('joint-person-rojda-more');
    dialogs.press(0, 'Remove');
    await waitFor(() => expect(dialogs.count()).toBe(2));
    expect([dialogs.title(1), dialogs.message(1)]).toEqual(['Take Rojda off?', 'Everything they made here goes too.']);
    dialogs.press(1, 'Remove');
    await waitFor(() => expect(at.calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/joint/${BOARD}/people/u-rojda` }));
  });

  it('lets anybody else leave, and nobody else throw it away', async () => {
    const dialogs = watchDialogs();
    const at = await open({ starter: 'u-rojda' });
    expect(screen.queryByText('Throw away')).toBeNull();
    tap('joint-leave');
    await waitFor(() => expect(dialogs.title(0)).toBe('Leave this post?'));
    dialogs.press(0, 'Leave');
    expect(await screen.findByTestId('joint-gone')).toBeTruthy();
    expect(at.calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/joint/${BOARD}/people/${me}` });
  });
});

describe('starting one', () => {
  const start = (over: Parameters<typeof board>[1] = {}) => {
    const at = board(me, over);
    testAuth.client = at.client;
    renderWithProviders(<JointStart onOpen={news.onOpen} onExit={news.onExit} />);
    return at;
  };

  it('asks the friends who are picked, and shows why somebody cannot come', async () => {
    const at = start({ friends: [friend('u-rojda', 'Rojda'), friend('u-baran', 'Baran', 'switch')] });
    fireEvent.click(await screen.findByRole('checkbox', { name: /Baran/ }));
    expect(screen.getByText('Can’t join right now')).toBeTruthy();
    // Pressed with nobody picked, it says what comes first.
    tap('joint-start-go');
    expect(screen.getByText('Choose a friend first')).toBeTruthy();
    expect(at.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: /Rojda/ }));
    tap('joint-start-go');
    await waitFor(() => expect(news.onOpen).toHaveBeenCalledWith(BOARD, true));
    expect(at.calls.at(-1)).toMatchObject({ method: 'POST', path: '/joint', body: { friends: ['u-rojda'] } });
  });

  it('puts what one is asked to first, then what is not finished', async () => {
    const other = '00000000-0000-4000-8000-000000000901';
    start({ cards: [card({ id: other, starter: me, asked: false }), card()] });
    const [asked, begun] = [await screen.findByTestId(`joint-open-${BOARD}`), screen.getByTestId(`joint-open-${other}`)];
    expect(asked.compareDocumentPosition(begun) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(asked);
    fireEvent.click(begun);
    expect(news.onOpen.mock.calls).toEqual([[BOARD, false], [other, true]]);
  });

  it('says so when there are enough going already', async () => {
    start({ canStart: false });
    expect((await screen.findByTestId('joint-start-full')).textContent).toContain(String(JOINT_OPEN_MAX));
    expect(screen.queryByTestId('joint-start-go')).toBeNull();
  });

  it('can be tried again when it could not be read', async () => {
    const at = start({ down: true });
    const again = await screen.findByRole('button', { name: /again/i });
    at.at.down = false;
    fireEvent.click(again);
    expect(await screen.findByText('Who with?')).toBeTruthy();
  });
});
