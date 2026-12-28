// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { gameView, player } from './testing/views';
import { StoryGameScreen } from './StoryGameScreen';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('./game/useGameStory', () => ({ useGameStory: () => null }));

const open = (joined: ReturnType<typeof ok> | ReturnType<typeof fail>) => {
  let seated = false;
  const lobby = gameView({ id: 'g1', status: 'lobby', players: [player({ seat: 1 }), player({ seat: 2, isMe: true })] });
  const client = fakeClient({
    'GET /story-games/g1': () => (seated ? ok(lobby) : fail({ code: 'NOT_FOUND', status: 404 })),
    'POST /story-games/join': () => {
      seated = true;
      return joined;
    },
  });
  testAuth.client = client;
  renderWithProviders(<StoryGameScreen id="g1" onExit={() => undefined} />);
  return { client, joins: () => client.calls.filter((c) => c.path === '/story-games/join') };
};

describe('a story game opened from a link', () => {
  afterEach(cleanup);

  it('takes no seat until Join is pressed', async () => {
    const { joins } = open(ok(gameView({ id: 'g1', status: 'lobby', players: [player({ seat: 1 }), player({ seat: 2, isMe: true })] })));
    const button = await screen.findByTestId('story-game-join');
    expect(joins()).toHaveLength(0);
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByTestId('story-game-join')).toBeNull());
    expect(joins().map((c) => c.body)).toEqual([{ id: 'g1' }]);
  });

  it('says so when the game is full by then', async () => {
    open(fail({ code: 'GAME_FULL', status: 409 }));
    fireEvent.click(await screen.findByTestId('story-game-join'));
    expect(await screen.findByText('That game is full.')).toBeTruthy();
  });
});
