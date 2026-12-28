// @vitest-environment jsdom
/** One round of each game a day without Hevalo+ (games/dailyRound.tsx), on every screen that starts or hosts one. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../feedback/gameFinished', () => ({ reportGameFinished: vi.fn(), leftResults: vi.fn() }));
vi.mock('../realtime/useUserEvents', () => ({ useUserEvents: () => undefined }));
vi.mock('../realtime/RealtimeProvider', () => ({
  useRealtimeState: () => 'open',
  useRealtimeReconnect: () => undefined,
  useRealtime: () => null,
  useRealtimeListener: () => undefined,
}));
const checkout = vi.hoisted(() => ({ open: true }));
vi.mock('../checkout/CheckoutProvider', () => ({ useCanBuy: () => checkout.open }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { DailyPlayGame, RematchState } from '@kurda/shared';
import { pageShown } from '../auth/challenge/testing/webview';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { LastLetterScreen } from '../lastletter/LastLetterScreen';
import { resetCourseDialect } from '../learn/courseDialect';
import { GamesScreen } from './GamesScreen';
import { InviteSheet } from '../play/InviteSheet';
import { RematchPanel } from '../play/RematchPanel';
import { navigation, refocus } from '../play/testing/navigation';
import { RaceScreen } from '../race/RaceScreen';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { RhymeMatchScreen } from '../rhyme/RhymeMatchScreen';
import { RhymeTrainingScreen } from '../rhyme/RhymeTrainingScreen';
import { WordleBattleScreen } from '../wordle/WordleBattleScreen';
import { WordleScreen } from '../wordle/WordleScreen';
import { FlightScreen } from './flight/FlightScreen';
import { MemoryThiefScreen } from './MemoryThiefScreen';

patchReactNativeWeb({ reduceMotion: true });

const FIVE_HOURS = 5 * 3600;
const PLAYED = /You’ve played today’s free round of this game/;
const JOINING = 'You can still join a friend’s game. Joining is always free.';
const PLUS = 'Play on with Hevalo+';
const none = () => undefined;

const plays = (...used: DailyPlayGame[]) => ok({ unlimited: false, used, resetsInSec: FIVE_HOURS });
const spentNow = (game: DailyPlayGame) =>
  fail({ kind: 'rate_limited', status: 429, code: 'DAILY_PLAY_USED', message: 'played', details: { game, retryAfterSec: FIVE_HOURS } });

const learner = { ...testAuth.user };
const askedAbout = (path: string): number => (testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.path === path).length;
const serve = (routes: Parameters<typeof fakeClient>[0]): void => {
  testAuth.client = fakeClient(routes);
};

beforeEach(() => {
  localStorage.clear();
  resetCourseDialect();
  forgetLastLetterAvailability();
  navigation.navigate.mockClear();
  checkout.open = true;
  testAuth.user = { ...learner, knownAdult: true };
});
afterEach(() => {
  cleanup();
  testAuth.user = learner;
});

describe('the Games screen', () => {
  const list = {
    'GET /play/invites': ok({ incoming: [], outgoing: [] }),
    'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [] }),
  };

  it('says that one round of each game is free and when the next ones come, with the way to Hevalo+', async () => {
    serve({ ...list, 'GET /me/daily-plays': plays('race') });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    expect(await screen.findByText('One free round of each game a day. New rounds in 5h 0m.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: PLUS }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'games' });
  });

  it('reads the rounds again on coming back to the tab', async () => {
    serve({ ...list, 'GET /me/daily-plays': plays() });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await screen.findByText(/One free round of each game a day/);
    expect(askedAbout('/me/daily-plays')).toBe(1);
    act(() => refocus());
    await waitFor(() => expect(askedAbout('/me/daily-plays')).toBe(2));
  });

  it('asks nothing for a member', async () => {
    testAuth.user = { ...learner, knownAdult: true, premiumUntil: '2999-01-01T00:00:00.000Z' };
    serve({ ...list, 'GET /me/daily-plays': plays('race') });
    renderWithProviders(<GamesScreen onExit={() => undefined} />);
    await screen.findByTestId('ring-wordle');
    expect(screen.queryByText(/One free round of each game a day/)).toBeNull();
    expect(askedAbout('/me/daily-plays')).toBe(0);
  });
});

describe('a game played alone', () => {
  const memory = {
    'GET /games/availability?dialect=kmr': ok({
      dialect: 'kmr',
      games: [{ id: 'memory-thief', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 6 }],
    }),
    'GET /games/solo/open?game=memory-thief&dialect=kmr': ok({ id: null }),
  };

  it('says before the start that it uses today’s round', async () => {
    serve({ ...memory, 'GET /me/daily-plays': plays('race') });
    renderWithProviders(<MemoryThiefScreen onExit={none} />);
    expect(await screen.findByText('This is your free round for today.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  });

  it('says when the next round comes in the place of the start once it is played', async () => {
    serve({ ...memory, 'GET /me/daily-plays': plays('memory-thief') });
    renderWithProviders(<MemoryThiefScreen onExit={none} />);
    expect((await screen.findByText(PLAYED)).textContent).toContain('5h\u00a00m');
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(screen.getByRole('link', { name: PLUS })).toBeTruthy();
    // Nobody hosts this game, so there is no friend's game to join.
    expect(screen.queryByText(JOINING)).toBeNull();
  });

  it('offers Hevalo+ only to a known adult who can buy it here', async () => {
    serve({ ...memory, 'GET /me/daily-plays': plays('memory-thief') });
    testAuth.user = { ...learner, minor: true, knownAdult: false };
    renderWithProviders(<MemoryThiefScreen onExit={none} />);
    await screen.findByText(PLAYED);
    expect(screen.queryByRole('link', { name: PLUS })).toBeNull();
    cleanup();
    testAuth.user = { ...learner, knownAdult: true };
    checkout.open = false;
    renderWithProviders(<MemoryThiefScreen onExit={none} />);
    await screen.findByText(PLAYED);
    expect(screen.queryByRole('link', { name: PLUS })).toBeNull();
  });

  it('takes a round played on another device calmly', async () => {
    serve({ ...memory, 'GET /me/daily-plays': plays(), 'POST /games/solo/sessions': spentNow('memory-thief') });
    renderWithProviders(<MemoryThiefScreen onExit={none} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it.each([
    ['the typing race', <RaceScreen key="r" onExit={none} />, 'race'],
    ['the rhymes', <RhymeTrainingScreen key="h" onExit={none} />, 'rhyme'],
  ] as const)('%s says it is played, and starts nothing', async (_name, page, game) => {
    serve({
      'GET /me/daily-plays': plays(game),
      'GET /rhyme/availability': ok({ dialects: ['kurmanci'] }),
    });
    renderWithProviders(page);
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
    expect((testAuth.client as ReturnType<typeof fakeClient>).calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('never cuts a round being played, and offers no other once it is played to the end', async () => {
    const round = { id: 'r1', prompt: 'dar', windowMs: 60_000, remainingMs: 60_000, score: 0, accepted: 0, status: 'active', xpAwarded: 0 };
    serve({
      'GET /me/daily-plays': plays(),
      'GET /rhyme/availability': ok({ dialects: ['kurmanci'] }),
      'POST /rhyme/training': ok(round),
      'POST /rhyme/training/r1/end': ok({ game: { ...round, status: 'ended', remainingMs: 0 } }),
    });
    renderWithProviders(<RhymeTrainingScreen onExit={none} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Start/ }));
    const end = await screen.findByRole('button', { name: 'End round' });
    expect(screen.queryByText(PLAYED)).toBeNull();
    expect(askedAbout('/me/daily-plays')).toBe(1);
    fireEvent.click(end);
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /again/i })).toBeNull();
    await waitFor(() => expect(askedAbout('/me/daily-plays')).toBe(2));
  });

  it('Peyvok still opens the word played today', async () => {
    const board = {
      id: 'w1',
      mode: 'daily',
      difficulty: 'hard',
      dialect: 'kmr',
      status: 'won',
      targetLength: 3,
      guesses: [{ letters: ['d', 'a', 'r'], feedback: ['green', 'green', 'green'] }],
      keyboard: {},
      remainingAttempts: 5,
      target: 'dar',
      xpAwarded: 0,
    };
    serve({ 'GET /me/daily-plays': plays('peyvok'), 'GET /wordle/today': ok({ daily: [board], practice: null }) });
    renderWithProviders(<WordleScreen onExit={none} />);
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.getByText(JOINING)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'See today’s word' }));
    expect((await screen.findAllByText(/dar/i)).length).toBeGreaterThan(0);
    // The word is there to look at; another one is not offered until the next round.
    expect(screen.getByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /practice/i })).toBeNull();
  });
});

describe('the flight', () => {
  const flight = {
    'GET /games/availability?dialect=kmr': ok({
      dialect: 'kmr',
      games: [{ id: 'cloud-flight', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 1 }],
    }),
    'GET /letters?landings=1': ok({ bird: 4 }),
  };

  it('never takes off once today’s round is flown, and leads back to the games', async () => {
    serve({ ...flight, 'GET /me/daily-plays': plays('cloud-flight') });
    const exit = vi.fn();
    renderWithProviders(<FlightScreen onExit={exit} />);
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(pageShown()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to games' }));
    expect(exit).toHaveBeenCalled();
  });
});

describe('hosting', () => {
  const friends = {
    'GET /friends?limit=500': ok({ total: 1, friends: [{ userId: 'u1', username: 'berfin', displayName: 'Berfin', avatarUrl: null, online: true, lastSeenAt: null }] }),
    'GET /play/invites': ok({ incoming: [], outgoing: [] }),
    'GET /story-games/options': ok({ canHostOpen: false }),
  };

  it('says that the host’s round is used and the people invited join free', async () => {
    serve({ ...friends, 'GET /me/daily-plays': plays() });
    renderWithProviders(<InviteSheet target={{ kind: 'new', game: 'rhyme-match' }} onClose={none} />);
    expect(await screen.findByText('This is your free round for today. Everyone you invite joins free.')).toBeTruthy();
  });

  it('offers no friends to ask into a game whose round is played, and still offers the others', async () => {
    serve({ ...friends, 'GET /me/daily-plays': plays('peyvok') });
    const close = vi.fn();
    renderWithProviders(<InviteSheet target={{ kind: 'new' }} onClose={close} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Pêşbaziya Peyvan' }));
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Berfin/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Pêşbaziya Serwayan' }));
    expect(await screen.findByRole('checkbox', { name: /Berfin/ })).toBeTruthy();
    expect(screen.queryByText(PLAYED)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Pêşbaziya Peyvan' }));
    fireEvent.click(await screen.findByRole('link', { name: PLUS }));
    // The sheet makes way for the page it leads to.
    expect(close).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'games' });
  });

  it('asks friends into an open lobby whatever is played', async () => {
    serve({ ...friends, 'GET /me/daily-plays': plays('peyvok') });
    renderWithProviders(<InviteSheet target={{ kind: 'lobby', game: 'wordle-battle', lobbyId: 'l1' }} onClose={none} />);
    expect(await screen.findByRole('checkbox', { name: /Berfin/ })).toBeTruthy();
    expect(screen.queryByText(PLAYED)).toBeNull();
    expect(askedAbout('/me/daily-plays')).toBe(0);
  });

  const pages = [
    { name: 'Peyvok', game: 'peyvok', open: 'Create battle', path: 'POST /wordle/battles', page: <WordleBattleScreen onExit={none} /> },
    { name: 'the rhymes', game: 'rhyme', open: 'Create match', path: 'POST /rhyme/matches', page: <RhymeMatchScreen onExit={none} /> },
  ] as const;

  it.each(pages)('$name’s own page says what hosting costs, and that the round is played once it is', async ({ game, open, path, page }) => {
    serve({ ...friends, 'GET /me/daily-plays': plays(), [path]: spentNow(game) });
    renderWithProviders(page);
    expect(await screen.findByText('This is your free round for today. Everyone you invite joins free.')).toBeTruthy();
    // Played on another device since: the refusal is the same calm notice, and a friend’s code can still be typed in.
    fireEvent.click(screen.getByRole('button', { name: open }));
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: open })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Berfin/ })).toBeNull();
    expect(screen.getByTestId('join-with-code')).toBeTruthy();
  });

  it('the last letter says it once, for both ways to start', async () => {
    serve({
      ...friends,
      'GET /me/daily-plays': plays('last-letter'),
      'GET /mp/last-letter/availability': ok({ dialects: [{ dialect: 'kmr', group: true, solo: true }] }),
    });
    renderWithProviders(<LastLetterScreen onExit={none} />);
    expect(await screen.findAllByText(PLAYED)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });
});

describe('playing again', () => {
  const base: RematchState = { kind: 'round', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: true, series: null };

  it('gives the host the notice in place of Play again once the round is played', async () => {
    serve({ 'GET /play/quiz/r1/rematch': ok(base), 'GET /me/daily-plays': plays('quiz') });
    renderWithProviders(<RematchPanel game="quiz" lobbyId="r1" other="Rojda" isHost onOpen={none} />);
    expect(await screen.findByText(PLAYED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
  });

  it('lets a pair ask, since the other’s Hevalo+ covers both, and says it when that is refused', async () => {
    serve({
      'GET /play/rhyme-match/r1/rematch': ok({ ...base, kind: 'pair', canOpenRound: false }),
      'POST /play/rhyme-match/r1/rematch': spentNow('rhyme'),
      'GET /me/daily-plays': plays('rhyme'),
    });
    renderWithProviders(<RematchPanel game="rhyme-match" lobbyId="r1" other="Rojda" isHost onOpen={none} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Rematch' }));
    const notice = within(await screen.findByTestId('round-played'));
    expect(notice.getByText(PLAYED)).toBeTruthy();
    expect(notice.getByText(JOINING)).toBeTruthy();
    expect(askedAbout('/me/daily-plays')).toBe(0);
  });
});
