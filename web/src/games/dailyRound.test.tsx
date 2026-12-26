/** One round of each game a day without Hevalo+ (games/dailyRound.tsx), on every page that starts or hosts one. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DailyPlayGame, RematchState } from '@kurda/shared';

const engine = vi.hoisted(() => ({ mounts: 0, destroyed: 0, start: null as null | (() => Promise<unknown>) }));
vi.mock('./flight/engine', () => ({
  mountFlight: (_root: HTMLElement, _config: unknown, host: { start: (level: string) => Promise<unknown> }) => {
    engine.mounts++;
    engine.start = () => host.start('beginner');
    return { destroy: () => void engine.destroyed++ };
  },
}));

import { forgetLastLetterAvailability } from '../lastletter/availability';
import { LastLetter } from '../lastletter/LastLetter';
import { Games } from '../pages/Games';
import { Race } from '../pages/Race';
import { Rhyme } from '../pages/Rhyme';
import { Wordle } from '../pages/Wordle';
import { InviteSheet } from '../play/InviteSheet';
import { RematchPanel } from '../play/RematchPanel';
import { renderPlay } from '../play/testing';
import { fakeApi, type Call } from '../stories/testing';
import { jsonResponse } from '../test/utils';
import { FlightPage } from './flight/FlightPage';
import { MemoryThief } from './MemoryThief';

const FIVE_HOURS = 5 * 3600;
const PLAYED = /You’ve played today’s free round of this game/;
const JOINING = 'You can still join a friend’s game. Joining is always free.';

const plays = (...used: DailyPlayGame[]) => ({ unlimited: false, used, resetsInSec: FIVE_HOURS });
const member = { user: { id: 'me', username: 'ada', displayName: 'Ada', knownAdult: true, premium: true, premiumUntil: '2999-01-01T00:00:00.000Z' } };
const adult = { user: { id: 'me', username: 'ada', displayName: 'Ada', knownAdult: true } };
const spentNow = (game: DailyPlayGame) =>
  jsonResponse(429, { code: 'DAILY_PLAY_USED', message: 'played', details: { game, retryAfterSec: FIVE_HOURS } });

const asked = (calls: Call[], path: string): Call[] => calls.filter((c) => c.method === 'POST' && c.path.startsWith(path));

beforeEach(() => {
  engine.mounts = 0;
  engine.destroyed = 0;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  forgetLastLetterAvailability();
});

describe('the Games page', () => {
  it('postmarks a played game, says when the next rounds come, and keeps its ways in', async () => {
    fakeApi({ 'GET /me': adult, 'GET /me/daily-plays': plays('race') });
    renderPlay(<Games />);
    const line = await screen.findByText(/One free round of each game a day/);
    expect(line).toHaveTextContent('5 hours');
    expect(within(line).getByRole('link', { name: 'Play on with Hevalo+' })).toHaveAttribute('href', '/app/plus?from=games');
    await userEvent.click(screen.getByRole('button', { name: /: Pêşbaziya Nivîsandinê/ }));
    const stamp = screen.getByRole('group', { name: /: Pêşbaziya Nivîsandinê/ });
    expect(within(stamp).getByText('Played today')).toBeInTheDocument();
    expect(document.querySelectorAll('.gp-postmark')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /^Pêşbaziya Nivîsandinê, / })).toBeInTheDocument();
  });

  it('offers Hevalo+ only to somebody known to be an adult', async () => {
    fakeApi({ 'GET /me/daily-plays': plays() });
    renderPlay(<Games />);
    expect(await screen.findByText(/One free round of each game a day/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Play on with Hevalo+' })).toBeNull();
  });

  it('counts nothing for a member, and asks nothing', async () => {
    const { calls } = fakeApi({ 'GET /me': member, 'GET /me/daily-plays': plays('race') });
    renderPlay(<Games />);
    await waitFor(() => expect(calls.some((c) => c.path === '/play/invites')).toBe(true));
    expect(screen.queryByText(/One free round of each game a day/)).toBeNull();
    expect(document.querySelector('.gp-postmark')).toBeNull();
    expect(calls.some((c) => c.path === '/me/daily-plays')).toBe(false);
  });
});

describe('a game played alone', () => {
  const memory = {
    'GET /games/availability': { dialect: 'kmr', games: [{ id: 'memory-thief', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 6 }] },
    'GET /games/solo/open': { id: null },
  };

  it('says before the start that it uses today’s round', async () => {
    fakeApi({ ...memory, 'GET /me/daily-plays': plays('race') });
    renderPlay(<MemoryThief />);
    expect(await screen.findByText('This is your free round for today.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });

  it('says when the next round comes in the place of the start once it is played', async () => {
    fakeApi({ ...memory, 'GET /me': adult, 'GET /me/daily-plays': plays('memory-thief') });
    renderPlay(<MemoryThief />);
    expect(await screen.findByText(PLAYED)).toHaveTextContent('5 hours');
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Play on with Hevalo+' })).toBeInTheDocument();
    // Nobody hosts this game, so there is no friend's game to join.
    expect(screen.queryByText(JOINING)).toBeNull();
  });

  it('takes a round played on another device calmly, never as an error', async () => {
    fakeApi({ ...memory, 'GET /me/daily-plays': plays(), 'POST /games/solo/sessions': () => spentNow('memory-thief') });
    renderPlay(<MemoryThief />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(document.querySelector('.form-error, .banner-error')).toBeNull();
  });

  it.each([
    ['the typing race', <Race key="r" />, 'race'],
    ['the rhymes', <Rhyme key="h" />, 'rhyme'],
  ] as const)('%s says it is played, and starts nothing', async (_name, page, game) => {
    const { calls } = fakeApi({ 'GET /me/daily-plays': plays(game) });
    renderPlay(page);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(asked(calls, `/${game}`)).toHaveLength(0);
  });

  it('never cuts a round being played, and offers no other once it is played to the end', async () => {
    const round = { id: 'r1', mode: 'training', dialect: 'kurmanci', prompt: 'roj', windowMs: 60_000, remainingMs: 60_000, usedWords: [], score: 0, accepted: 0, status: 'active', xpAwarded: null };
    const used: DailyPlayGame[] = [];
    const { calls } = fakeApi({
      'GET /me/daily-plays': () => plays(...used),
      'POST /rhyme/training': round,
      'POST /rhyme/training/r1/end': () => {
        used.push('rhyme');
        return { game: { ...round, status: 'ended', remainingMs: 0 } };
      },
    });
    renderPlay(<Rhyme />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    const end = await screen.findByRole('button', { name: 'End round' });
    expect(screen.queryByText(PLAYED)).toBeNull();
    expect(calls.filter((c) => c.path === '/me/daily-plays')).toHaveLength(1);
    await userEvent.click(end);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /again/i })).toBeNull();
    await waitFor(() => expect(calls.filter((c) => c.path === '/me/daily-plays')).toHaveLength(2));
  });

  it('Peyvok still opens the word played today', async () => {
    const board = {
      id: 'w1',
      mode: 'daily',
      difficulty: 'hard',
      dialect: 'kmr',
      status: 'won',
      targetLength: 3,
      guesses: [{ guess: 'kar', letters: ['k', 'a', 'r'], feedback: ['green', 'green', 'green'] }],
      keyboard: { k: 'green' },
      remainingAttempts: 5,
      target: 'kar',
      xpAwarded: 0,
    };
    fakeApi({ 'GET /me/daily-plays': plays('peyvok'), 'GET /wordle/today': { daily: [board], practice: null, plays: plays('peyvok') } });
    renderPlay(<Wordle />);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.getByText(JOINING)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See today’s word' }));
    expect(await screen.findAllByText(/kar/i)).not.toHaveLength(0);
  });
});

describe('the flight', () => {
  const flight = { 'GET /games/availability': { dialect: 'kmr', games: [{ id: 'cloud-flight', available: true, difficulties: ['beginner'], levels: {}, levelled: false, minimum: 20 }] } };

  it('never takes off once today’s round is flown, and leads back to the games', async () => {
    fakeApi({ ...flight, 'GET /me/daily-plays': plays('cloud-flight') });
    renderPlay(<FlightPage />);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '/app/games');
    expect(engine.mounts).toBe(0);
  });

  it('gives way to the notice when the next flight is refused', async () => {
    fakeApi({ ...flight, 'GET /me/daily-plays': plays(), 'POST /games/solo/sessions': () => spentNow('cloud-flight') });
    renderPlay(<FlightPage />);
    await waitFor(() => expect(engine.mounts).toBe(1));
    expect(await engine.start!()).toEqual({ ok: false, trouble: 'played' });
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    await waitFor(() => expect(engine.destroyed).toBe(1));
  });
});

describe('hosting', () => {
  const friends = { 'GET /friends': { friends: [{ userId: 'u1', username: 'berfin', displayName: 'Berfin', avatarUrl: null, online: true, lastSeenAt: null }] } };
  const sheet = (target: React.ComponentProps<typeof InviteSheet>['target']) => <InviteSheet open onClose={() => undefined} target={target} />;

  it('says that the host’s round is used and the people invited join free', async () => {
    fakeApi({ ...friends, 'GET /me/daily-plays': plays() });
    renderPlay(sheet({ kind: 'new', game: 'rhyme-match' }));
    expect(await screen.findByText('This is your free round for today. Everyone you invite joins free.')).toBeInTheDocument();
  });

  it('offers no friends to ask into a game whose round is played, and still offers the others', async () => {
    fakeApi({ ...friends, 'GET /me/daily-plays': plays('peyvok') });
    renderPlay(sheet({ kind: 'new', game: 'wordle-battle' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(PLAYED)).toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox', { name: /Berfin/ })).toBeNull();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Pêşbaziya Serwayan' }));
    expect(await within(dialog).findByRole('checkbox', { name: /Berfin/ })).toBeInTheDocument();
    expect(within(dialog).queryByText(PLAYED)).toBeNull();
  });

  it('asks friends into an open lobby whatever is played', async () => {
    const { calls } = fakeApi({ ...friends, 'GET /me/daily-plays': plays('peyvok') });
    renderPlay(sheet({ kind: 'lobby', game: 'wordle-battle', lobbyId: 'l1', room: 3 }));
    expect(await screen.findByRole('checkbox', { name: /Berfin/ })).toBeInTheDocument();
    expect(screen.queryByText(PLAYED)).toBeNull();
    expect(calls.some((c) => c.path === '/me/daily-plays')).toBe(false);
  });

  it('the last letter says it once, for both ways to start', async () => {
    fakeApi({
      ...friends,
      'GET /me/daily-plays': plays('last-letter'),
      'GET /mp/last-letter/availability': { dialects: [{ dialect: 'kmr', group: true, solo: true }] },
    });
    renderPlay(<LastLetter />);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.getAllByText(PLAYED)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });
});

describe('playing again', () => {
  const base: RematchState = { kind: 'round', offeredByMe: false, offeredByOther: false, otherDeclined: false, nextLobbyId: null, canOpenRound: true, series: null };

  it('gives the host the notice in place of Play again once the round is played', async () => {
    fakeApi({ 'GET /play/quiz/r1/rematch': base, 'GET /me/daily-plays': plays('quiz') });
    renderPlay(<RematchPanel game="quiz" lobbyId="r1" otherName="Rojda" isHost />);
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
  });

  it('lets a pair ask, since the other’s Hevalo+ covers both, and says it when that is refused', async () => {
    const { calls } = fakeApi({
      'GET /play/rhyme-match/r1/rematch': { ...base, kind: 'pair', canOpenRound: false },
      'POST /play/rhyme-match/r1/rematch': () => spentNow('rhyme'),
      'GET /me/daily-plays': plays('rhyme'),
    });
    renderPlay(<RematchPanel game="rhyme-match" lobbyId="r1" otherName="Rojda" isHost />);
    await userEvent.click(await screen.findByRole('button', { name: 'Rematch' }));
    expect(await screen.findByText(PLAYED)).toBeInTheDocument();
    expect(screen.getByText(JOINING)).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/daily-plays')).toBe(false);
  });
});
