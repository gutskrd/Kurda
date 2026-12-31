// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import type { BattleState } from './battleApi';
import { WordleBattleScreen } from './WordleBattleScreen';
import { backOut, navigation } from '../play/testing/navigation';
import { pressBack, resetHardwareBack, swipeHeld } from '../navigation/testing/hardwareBack';
import { reportGameFinished } from '../feedback/gameFinished';
import { watchDialogs } from '../testing/dialogs';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('../feedback/gameFinished', () => ({ reportGameFinished: vi.fn(), leftResults: vi.fn() }));

/** The events the battle listens to, sent by a test: what tells it the battle changed. */
const userEvents = vi.hoisted(() => ({ listeners: new Set<(ev: Record<string, unknown>) => void>() }));
vi.mock('../realtime/useUserEvents', () => ({
  useUserEvents: (handler: (ev: Record<string, unknown>) => void) => {
    userEvents.listeners.add(handler);
  },
}));
const changed = (): void => userEvents.listeners.forEach((h) => h({ type: 'play_changed', game: 'wordle-battle', lobbyId: 'b1' }));

/** Answers every dialog with the button of this style (the one that acts, or the one that stays). */
function answerAlerts(style: AlertButton['style']) {
  return vi.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
    buttons?.find((b) => b.style === style)?.onPress?.();
  });
}

describe('WordleBattleScreen', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetHardwareBack();
    navigation.dispatch.mockClear();
    navigation.goBack.mockClear();
  });

  it('follows a new battle opened while it is on screen (an invite’s Join, a card, a new game)', async () => {
    // Neither battle exists here; what matters is which one the screen asks for.
    const client = fakeClient({
      'GET /wordle/battles/battle-a': fail({ status: 404, code: 'GAME_NOT_FOUND' }),
      'GET /wordle/battles/battle-b': fail({ status: 404, code: 'GAME_NOT_FOUND' }),
    });
    testAuth.client = client;
    const view = renderWithProviders(<WordleBattleScreen id="battle-a" onExit={() => undefined} />);
    await act(async () => undefined);
    expect(client.calls.some((c) => c.path === '/wordle/battles/battle-a')).toBe(true);

    // The same screen, given new params (render's wrapper is kept on a rerender).
    view.rerender(<WordleBattleScreen id="battle-b" onExit={() => undefined} />);
    await act(async () => undefined);
    expect(client.calls.some((c) => c.path === '/wordle/battles/battle-b')).toBe(true);
  });

  const seat = (n: number, name: string, me = false) => ({ seat: n, userId: me ? 'me' : `seat:${n}`, name, avatarUrl: null, isMe: me, isHost: me, gone: false });
  const lobby = (over: Partial<BattleState> = {}): BattleState => ({
    id: 'b1',
    status: 'lobby',
    difficulty: 'medium',
    targetLength: 5,
    maxPlayers: 4,
    createdBy: 'me',
    isHost: true,
    code: 'KQ7M4X',
    players: [seat(1, 'Rojda', true), seat(2, 'Azad')],
    me: { guesses: [], keyboard: {}, status: 'playing', solved: false, remainingAttempts: 6 },
    opponents: [],
    target: null,
    ...over,
  });

  it('shows the lobby’s code on its ticket, with Invite friends beside it, and no invite link', async () => {
    testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby()), 'GET /play/invites': ok({ incoming: [], outgoing: [] }) });
    renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Join code: K Q 7 M 4 X' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Invite friends' })).toBeTruthy();
    expect(screen.queryByText('Invite link')).toBeNull();
    expect(document.body.textContent).not.toMatch(/\/app\/games/);
  });

  it('shows no ticket once the battle has no code, or to someone not in it yet', async () => {
    testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby({ code: null })), 'GET /play/invites': ok({ incoming: [], outgoing: [] }) });
    renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
    expect(await screen.findByText('You')).toBeTruthy();
    expect(screen.queryByText('Join code')).toBeNull();
    cleanup();
    testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby({ me: null, isHost: false })) });
    renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Join battle' })).toBeTruthy();
    expect(screen.queryByText('Join code')).toBeNull();
  });

  it('offers Join with a code where a battle is set up, in place of a field for a link', async () => {
    testAuth.client = fakeClient();
    renderWithProviders(<WordleBattleScreen onExit={() => undefined} />);
    expect(screen.queryByText('Invite link')).toBeNull();
    fireEvent.click(screen.getByTestId('join-with-code'));
    expect(await screen.findByLabelText('Join code')).toBeTruthy();
  });

  it('shows a player who is done the word and what it means while the others play on, and lets one who is stuck see it too', async () => {
    const dialogs = watchDialogs();
    const opponent = { userId: 'seat:2', seat: 2, name: 'Azad', guessCount: 1, solved: false, status: 'playing', progress: 2, finished: false };
    const racing = lobby({ status: 'active', code: null, remainingMs: 300_000, opponents: [opponent] });
    const client = fakeClient({
      'GET /wordle/battles/b1': ok(racing),
      'POST /wordle/battles/b1/give-up': ok({ ...racing, target: 'bajar', meanings: { en: 'city' }, me: { ...racing.me!, status: 'lost' } }),
    });
    testAuth.client = client;
    renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
    // A race has no hint: only the word itself, asked for twice.
    fireEvent.click(await screen.findByRole('button', { name: 'Show the answer' }));
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull();
    dialogs.press(0, 'Show the answer');
    expect(await screen.findByText('bajar')).toBeTruthy();
    expect(screen.getByText('city')).toBeTruthy();
    expect(screen.getByText('Waiting for the others…')).toBeTruthy();
    expect(screen.getByText('Azad')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enter' })).toBeNull();
  });

  it('asks friends in the same step, as the website does, with no rated choice, and invites them once the battle exists', async () => {
    const client = fakeClient({
      'GET /friends?limit=500': ok({ total: 1, friends: [{ userId: 'u-azad', username: 'azad', displayName: 'Azad', online: false, avatarUrl: null }] }),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'POST /wordle/battles': ok(lobby()),
      'POST /play/invites': ok({ ok: true, invited: 1 }),
      'GET /wordle/battles/b1': ok(lobby()),
    });
    testAuth.client = client;
    renderWithProviders(<WordleBattleScreen onExit={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Who to invite' })).toBeTruthy();
    // Games are played for fun: nothing to choose about ranks.
    expect(screen.queryByRole('radio', { name: /^Rated/ })).toBeNull();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Azad' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create battle' }));
    });
    await waitFor(() => expect(client.calls.some((c) => c.path === '/play/invites' && c.method === 'POST')).toBe(true));
    expect(client.calls.find((c) => c.path === '/wordle/battles')?.body).toEqual({ difficulty: 'medium' });
    expect(client.calls.find((c) => c.path === '/play/invites' && c.method === 'POST')?.body).toEqual({ game: 'wordle-battle', lobbyId: 'b1', userIds: ['u-azad'] });
  });

  /*
   * Backing out of the lobby leaves it after asking, as a story game's lobby does, so others stop waiting for an
   * empty seat. The header's back and the lobby's Leave are the same exit.
   */
  describe('leaving the lobby', () => {
    const guestLobby = () =>
      lobby({ isHost: false, createdBy: 'seat:1', players: [{ ...seat(1, 'Azad'), isHost: true }, { ...seat(2, 'Rojda', true), isHost: false }] });
    const serve = (state: BattleState) => {
      const client = fakeClient({
        'GET /wordle/battles/b1': ok(state),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
        'POST /wordle/battles/b1/leave': ok({ ok: true }),
        'POST /wordle/battles/b1/remove': ok(lobby({ players: [seat(1, 'Rojda', true)] })),
      });
      testAuth.client = client;
      return client;
    };

    it('asks before backing out, then leaves the lobby and goes back', async () => {
      const client = serve(guestLobby());
      const alert = answerAlerts('destructive');
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      await screen.findByRole('button', { name: 'Leave game' });
      // The lobby asks through the stack itself, so its swipe is left to it.
      expect(swipeHeld()).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(alert.mock.calls[0]?.[0]).toBe('Leave this game?');
      await waitFor(() => expect(navigation.dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' }));
      expect(client.calls.some((c) => c.method === 'POST' && c.path === '/wordle/battles/b1/leave')).toBe(true);
    });

    it('keeps the seat when the person stays', async () => {
      const client = serve(guestLobby());
      answerAlerts('cancel');
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Leave game' }));
      await act(async () => undefined);
      expect(client.calls.some((c) => c.path === '/wordle/battles/b1/leave')).toBe(false);
      expect(navigation.dispatch).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('tells the host that leaving calls the battle off for everyone', async () => {
      const client = serve(lobby());
      const alert = answerAlerts('destructive');
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Call off the game' }));
      expect(alert.mock.calls[0]?.[0]).toBe('Call off this game?');
      await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled());
      expect(client.calls.some((c) => c.path === '/wordle/battles/b1/leave')).toBe(true);
    });

    it('goes back even when the server could not be told', async () => {
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(guestLobby()),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
        'POST /wordle/battles/b1/leave': { ok: false, error: { kind: 'network', message: 'Network request failed' } },
      });
      answerAlerts('destructive');
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      await screen.findByRole('button', { name: 'Leave game' });
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled());
    });

    it('lets the host take a player out by seat, once confirmed, and nobody else', async () => {
      const client = serve(lobby());
      const alert = answerAlerts('destructive');
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Remove Azad' }));
      expect(alert.mock.calls[0]?.[0]).toBe('Remove Azad?');
      await waitFor(() => expect(client.calls.find((c) => c.path === '/wordle/battles/b1/remove')?.body).toEqual({ seat: 2 }));
      expect(await screen.findByText('You')).toBeTruthy();
      expect(screen.queryByText('Azad')).toBeNull();
      cleanup();
      serve(guestLobby());
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      await screen.findByRole('button', { name: 'Leave game' });
      expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    });

    it('says the battle was called off, or is not there any more, with a new one a tap away', async () => {
      testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby({ status: 'cancelled', code: null })) });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      expect(await screen.findByText('This game was called off.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'New battle' }));
      expect(await screen.findByRole('button', { name: 'Create battle' })).toBeTruthy();
      cleanup();
      // Removed by the host: to them the battle no longer exists.
      testAuth.client = fakeClient({ 'GET /wordle/battles/b1': fail({ status: 404, code: 'NOT_FOUND' }) });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={backOut} />);
      expect(await screen.findByText('This game isn’t available.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('asks before Android’s back leaves a race under way', async () => {
      testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby({ status: 'active', code: null })) });
      const alert = answerAlerts('destructive');
      const onExit = vi.fn();
      renderWithProviders(<WordleBattleScreen id="b1" onExit={onExit} />);
      // The race is on once the battle has come: back is the screen's to answer from then.
      await waitFor(() => expect(pressBack()).toBe(true));
      expect(alert.mock.calls[0]?.[0]).toBe('Leave this game?');
      expect(alert.mock.calls[0]?.[1]).toBe('The game carries on without you.');
      expect(onExit).toHaveBeenCalledTimes(1);
      // And the iOS edge swipe cannot leave it without asking either.
      expect(swipeHeld()).toBe(true);
    });

    it('asks before the header’s Back leaves a race under way, and keeps the player in it when they stay', async () => {
      testAuth.client = fakeClient({ 'GET /wordle/battles/b1': ok(lobby({ status: 'active', code: null })) });
      const alert = answerAlerts('cancel');
      const onExit = vi.fn();
      renderWithProviders(<WordleBattleScreen id="b1" onExit={onExit} />);
      await waitFor(() => expect(swipeHeld()).toBe(true));
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(alert.mock.calls[0]?.[0]).toBe('Leave this game?');
      expect(onExit).not.toHaveBeenCalled();
      alert.mockImplementation((_title, _body, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onExit).toHaveBeenCalledTimes(1);
    });
  });

  /* The rating box comes with the results, as a rhyme match's does, not when the player's own board ends while the battle is still on. */
  it('reports a battle played here as finished once its results are in, not when the player’s own board ends', async () => {
    vi.mocked(reportGameFinished).mockClear();
    const solvedNow = lobby({ status: 'active', code: null, me: { guesses: [], keyboard: {}, status: 'done', solved: true, remainingAttempts: 4 } });
    let state: BattleState = lobby({ status: 'active', code: null });
    const client = fakeClient({
      'GET /wordle/battles/b1': () => ok(state),
      'GET /wordle/battles/b1/results': ok({ id: 'b1', target: 'darê', difficulty: 'medium', ranking: [{ userId: 'me', isMe: true, rank: 1, solved: true, guessCount: 2, progress: 5, xpAwarded: 20 }] }),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /play/wordle-battle/b1/rematch': ok({ state: 'none' }),
    });
    testAuth.client = client;
    renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
    expect(await screen.findByLabelText('Kurdish keyboard')).toBeTruthy();
    // The player's own board is done while the others play on: nothing is reported yet.
    state = solvedNow;
    await act(async () => changed());
    expect(await screen.findByText(/You solved it/)).toBeTruthy();
    expect(reportGameFinished).not.toHaveBeenCalled();
    // The battle ends, and its results arrive.
    state = { ...solvedNow, status: 'finished' };
    await act(async () => changed());
    expect(await screen.findByText('You won!')).toBeTruthy();
    await waitFor(() => expect(reportGameFinished).toHaveBeenCalledWith({ moment: 'won' }));
    expect(reportGameFinished).toHaveBeenCalledTimes(1);
  });

  /* A battle ends by itself after ten minutes, so its clock shows; first place without the word is not a win. */
  describe('the clock and the verdict', () => {
    it('shows the time left as m:ss, and the last minute in the danger colour', async () => {
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(lobby({ status: 'active', code: null, remainingMs: 9 * 60_000 + 30_000 })),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      const clock = await screen.findByTestId('battle-clock');
      expect(clock.textContent).toBe('9:30');
      expect(clock.getAttribute('aria-label')).toBe('Time left: 9:30');
      cleanup();
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(lobby({ status: 'active', code: null, remainingMs: 45_000 })),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect((await screen.findByTestId('battle-clock')).textContent).toBe('0:45');
    });

    it('tells a player first without the word that nobody found it and they came closest, not that they won', async () => {
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(lobby({ status: 'finished', code: null, target: 'kar' })),
        'GET /wordle/battles/b1/results': ok({
          id: 'b1',
          target: 'kar',
          difficulty: 'medium',
          ranking: [
            { userId: 'me', isMe: true, rank: 1, solved: false, guessCount: 6, progress: 2, xpAwarded: null },
            { userId: 'seat:2', seat: 2, name: 'Azad', rank: 2, solved: false, guessCount: 6, progress: 1, xpAwarded: null },
          ],
        }),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
        'GET /play/wordle-battle/b1/rematch': ok({ state: 'none' }),
      });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect(await screen.findByText('Nobody found the word. You came closest!')).toBeTruthy();
      expect(screen.queryByText('You won!')).toBeNull();
    });

    it('calls a first place somebody else has too a draw, not a win and not the closest', async () => {
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(lobby({ status: 'finished', code: null, target: 'kar' })),
        'GET /wordle/battles/b1/results': ok({
          id: 'b1',
          target: 'kar',
          difficulty: 'medium',
          ranking: [
            { userId: 'me', isMe: true, rank: 1, solved: false, guessCount: 1, progress: 0, xpAwarded: null },
            { userId: 'seat:2', seat: 2, name: 'Azad', rank: 1, solved: false, guessCount: 1, progress: 0, xpAwarded: null },
          ],
        }),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
        'GET /play/wordle-battle/b1/rematch': ok({ state: 'none' }),
      });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect(await screen.findByText('It’s a draw!')).toBeTruthy();
      expect(screen.queryByText(/came closest/)).toBeNull();
      expect(screen.queryByTestId('verdict-trophy')).toBeNull();
    });
  });

  /* The word everyone raced for is the one thing a battle teaches: what it means is said under it. */
  describe('the word, once the battle is over', () => {
    const finished = (meanings: Record<string, string> | undefined) => {
      testAuth.client = fakeClient({
        'GET /wordle/battles/b1': ok(lobby({ status: 'finished', code: null, target: 'kar' })),
        'GET /wordle/battles/b1/results': ok({
          id: 'b1',
          target: 'kar',
          ...(meanings ? { meanings } : {}),
          difficulty: 'medium',
          ranking: [{ userId: 'me', isMe: true, rank: 1, solved: true, guessCount: 3, progress: 3, xpAwarded: 20 }],
        }),
        'GET /play/invites': ok({ incoming: [], outgoing: [] }),
        'GET /play/wordle-battle/b1/rematch': ok({ state: 'none' }),
      });
    };
    afterEach(() => localStorage.removeItem('kurda_locale_v1'));

    it('says under the word what it means, in the reader’s language', async () => {
      localStorage.setItem('kurda_locale_v1', 'es');
      finished({ en: 'work', es: 'trabajo' });
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect(await screen.findByText('trabajo')).toBeTruthy();
      expect(screen.getByText(/\bkar\b/)).toBeTruthy();
    });

    it('says nothing more than the word when nobody has written what it means, or the server sends none', async () => {
      finished({});
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect(await screen.findByText(/\bkar\b/)).toBeTruthy();
      expect(screen.queryByTestId('word-meaning-line')).toBeNull();
      cleanup();
      finished(undefined);
      renderWithProviders(<WordleBattleScreen id="b1" onExit={() => undefined} />);
      expect(await screen.findByText(/\bkar\b/)).toBeTruthy();
      expect(screen.queryByTestId('word-meaning-line')).toBeNull();
    });
  });
});
