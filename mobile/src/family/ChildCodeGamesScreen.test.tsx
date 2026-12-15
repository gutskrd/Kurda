// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import type { MatchState } from '../rhyme/matchApi';
import type { BattleState } from '../wordle/battleApi';
import { ChildCodeGamesScreen } from './ChildCodeGamesScreen';

/**
 * Play with a code on a child's profile: the words that depend on the parent's switch, and a word battle and a rhyme
 * match joined by code and played only on the child's own routes, with no code to share, names list, report flags or
 * rematch. The quiz night's child room is tested with the quiz (quiz/QuizScreen.test.tsx).
 */

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('../feedback/gameFinished', () => ({ reportGameFinished: vi.fn(), leftResults: vi.fn() }));
vi.mock('../realtime/useUserEvents', () => ({ useUserEvents: () => undefined }));

const ME = { ...testAuth.user };
const CHILD = { ...ME, kind: 'child' as const, child: { parentName: 'Ada', returnable: true, remindersAllowed: false } };
const family = { 'GET /me/code-games': ok({ allowed: false }) };

/** Types the code and presses Join, as a child would. */
function join(code = 'ABC234'): void {
  fireEvent.change(screen.getByLabelText('Game code'), { target: { value: code } });
  fireEvent.click(screen.getByTestId('child-code-games-join'));
}

const onlyChildRoutes = (client: { calls: Array<{ path: string }> }): boolean => client.calls.every((c) => c.path.startsWith('/me/code-games'));

describe('ChildCodeGamesScreen', () => {
  beforeEach(() => {
    testAuth.user = CHILD;
  });
  afterEach(() => {
    cleanup();
    testAuth.user = ME;
  });

  describe('the code', () => {
    it('speaks of the family’s games until a parent allows open ones, and says a code that finds nothing in words for a child', async () => {
      testAuth.client = fakeClient({ ...family, 'POST /me/code-games/join': fail({ status: 404, code: 'GAME_NOT_FOUND' }) });
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      expect(screen.getByText('Is your family playing a game? Type the code on their screen to join in.')).toBeTruthy();
      join('abc 234');
      expect(await screen.findByText('No game your family is playing has this code. Check it with them.')).toBeTruthy();
    });

    it('speaks of any game once a parent allows open ones', async () => {
      testAuth.client = fakeClient({ 'GET /me/code-games': ok({ allowed: true }), 'POST /me/code-games/join': fail({ status: 404, code: 'GAME_NOT_FOUND' }) });
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      expect(await screen.findByText('Got a code for a game? Type it here to join in.')).toBeTruthy();
      join();
      expect(await screen.findByText('No game you can join has this code. Check it with whoever gave it to you.')).toBeTruthy();
    });

    it('sends the code as typed into the one join, and stays on the code when the game is not one a child plays', async () => {
      const client = fakeClient({ ...family, 'POST /me/code-games/join': ok({ game: 'stories', lobbyId: 's1' }) });
      testAuth.client = client;
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      join('abc 234');
      await waitFor(() => expect(client.calls.find((c) => c.path === '/me/code-games/join')?.body).toEqual({ code: 'ABC234' }));
      expect(await screen.findByText('No game your family is playing has this code. Check it with them.')).toBeTruthy();
    });
  });

  describe('a word battle', () => {
    const seat = (n: number, name: string | null, me = false, host = false) => ({ seat: n, userId: me ? 'me' : `seat:${n}`, name, avatarUrl: null, isMe: me, isHost: host, gone: false });
    const battle = (over: Partial<BattleState> = {}): BattleState => ({
      id: 'b1',
      status: 'lobby',
      difficulty: 'medium',
      targetLength: 5,
      maxPlayers: 4,
      createdBy: 'seat:1',
      isHost: false,
      code: 'KQ7M4X',
      players: [seat(1, 'Ada', false, true), seat(2, null, true)],
      me: { guesses: [], keyboard: {}, status: 'playing', solved: false, remainingAttempts: 6 },
      opponents: [],
      target: null,
      ...over,
    });

    it('waits for the host with no code to share or names list, and leaves back to the code', async () => {
      const client = fakeClient({
        ...family,
        'POST /me/code-games/join': ok({ game: 'wordle-battle', lobbyId: 'b1' }),
        'GET /me/code-games/wordle/b1': ok(battle()),
        'POST /me/code-games/wordle/b1/leave': ok({ ok: true }),
      });
      testAuth.client = client;
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      join();
      expect(await screen.findByText('Waiting for the host to start…')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Join code/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Invite friends' })).toBeNull();
      expect(screen.queryByText('Ada')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Leave game' }));
      expect(await screen.findByLabelText('Game code')).toBeTruthy();
      expect(client.calls.some((c) => c.method === 'POST' && c.path === '/me/code-games/wordle/b1/leave')).toBe(true);
      expect(onlyChildRoutes(client)).toBe(true);
    });

    it('guesses and reads the places on the child’s routes, with no report flag or rematch', async () => {
      let state = battle({ status: 'active', code: null, remainingMs: 300_000, opponents: [{ userId: 'seat:1', seat: 1, name: 'Ada', guessCount: 0, solved: false, status: 'playing', progress: 0, finished: false }] });
      const client = fakeClient({
        ...family,
        'POST /me/code-games/join': ok({ game: 'wordle-battle', lobbyId: 'b1' }),
        'GET /me/code-games/wordle/b1': () => ok(state),
        'POST /me/code-games/wordle/b1/guesses': () => {
          state = { ...state, status: 'finished', target: 'malan', me: { guesses: [], keyboard: {}, status: 'won', solved: true, remainingAttempts: 5 } };
          return ok(state);
        },
        'GET /me/code-games/wordle/b1/results': ok({
          id: 'b1',
          target: 'malan',
          difficulty: 'medium',
          ranking: [
            { userId: 'me', isMe: true, rank: 1, solved: true, guessCount: 1, progress: 5, xpAwarded: null },
            { userId: 'seat:1', seat: 1, name: 'Ada', rank: 2, solved: false, guessCount: 1, progress: 1, xpAwarded: null },
          ],
        }),
      });
      testAuth.client = client;
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      join();
      await screen.findByTestId('battle-clock');
      for (const letter of 'malan') fireEvent.click(screen.getByRole('button', { name: letter }));
      fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
      expect(await screen.findByText('You won!')).toBeTruthy();
      await waitFor(() => expect(client.calls.find((c) => c.path === '/me/code-games/wordle/b1/guesses')?.body).toEqual({ word: 'malan' }));
      expect(screen.queryByRole('button', { name: /Report/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Rematch|Play again/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Join another game' })).toBeTruthy();
      expect(onlyChildRoutes(client)).toBe(true);
    });
  });

  describe('a rhyme match', () => {
    const match = (over: Partial<MatchState> = {}): MatchState => ({
      id: 'm1',
      status: 'active',
      dialect: 'kurmanci',
      prompt: 'baran',
      windowMs: 60_000,
      remainingMs: 45_000,
      maxPlayers: 4,
      createdBy: 'seat:1',
      isHost: false,
      code: null,
      players: [],
      me: { score: 0, accepted: 0, usedWords: [] },
      scoreboard: [],
      ...over,
    });

    it('sends a rhyme on the child’s own route and nothing else', async () => {
      const playing = match();
      const client = fakeClient({
        ...family,
        'POST /me/code-games/join': ok({ game: 'rhyme-match', lobbyId: 'm1' }),
        'GET /me/code-games/rhyme/m1': ok(playing),
        'POST /me/code-games/rhyme/m1/submissions': ok({ match: { ...playing, me: { score: 10, accepted: 1, usedWords: ['malan'] } }, result: { accepted: true, quality: 'perfect', points: 10, normalized: 'malan' } }),
      });
      testAuth.client = client;
      renderWithProviders(<ChildCodeGamesScreen onExit={() => undefined} />);
      join();
      fireEvent.change(await screen.findByLabelText('Your rhyme'), { target: { value: 'malan' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      await waitFor(() => expect(client.calls.find((c) => c.path === '/me/code-games/rhyme/m1/submissions')?.body).toEqual({ word: 'malan' }));
      await act(async () => undefined);
      expect(onlyChildRoutes(client)).toBe(true);
    });
  });
});
