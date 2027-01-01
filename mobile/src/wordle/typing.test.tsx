// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
const { tiles, keys } = vi.hoisted(() => ({ tiles: [] as string[], keys: [] as string[] }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../games/pieces', async (original) => {
  const kept = await original<typeof import('../games/pieces')>();
  return {
    ...kept,
    Piece: (props: Parameters<typeof kept.Piece>[0]) => {
      if (props.lip === undefined) tiles.push(props.tone ?? 'cream');
      return kept.Piece(props);
    },
  };
});
vi.mock('../theme/Pressable', async (original) => {
  const kept = await original<typeof import('../theme/Pressable')>();
  const Real = kept.Pressable;
  return {
    ...kept,
    Pressable: (props: Parameters<typeof Real>[0]) => {
      if (props.accessibilityLabel) keys.push(props.accessibilityLabel);
      return <Real {...props} />;
    },
  };
});
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { WordleScreen } from './WordleScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const playing = { id: 'w1', mode: 'daily', difficulty: 'medium', status: 'playing', targetLength: 5, guesses: [], keyboard: {}, remainingAttempts: 6, target: null, xpAwarded: 0 };

it('draws one tile for a typed letter, and none of the other keys', async () => {
  testAuth.client = fakeClient({ 'POST /wordle/daily': ok(playing) });
  renderWithProviders(<WordleScreen onExit={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Play today’s word' }));
  for (const letter of ['m', 'a', 'l']) fireEvent.click(await screen.findByRole('button', { name: letter }));
  await act(async () => undefined);
  tiles.length = 0;
  keys.length = 0;
  fireEvent.click(screen.getByRole('button', { name: 'ê' }));
  await act(async () => undefined);
  expect(screen.getAllByText('ê')).toHaveLength(2);
  expect(tiles).toEqual(['cream']);
  expect(keys.filter((name) => name.length === 1)).toEqual([]);
});
