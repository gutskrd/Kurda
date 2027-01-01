// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import type { GardenAnswer } from '@kurda/shared';
import { I18nProvider } from '../i18n/I18nContext';
import { refocus } from '../play/testing/navigation';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { useGarden } from './api';

/** A garden as the server sends it, in new objects each time. */
const garden = (gewher: number): GardenAnswer =>
  ({
    garden: { level: 2, water: 3, poured: 0, gewher, things: [{ id: 'oak', kind: 'oak', level: 1, u: 2, v: 2 }, { id: 'well', kind: 'well', level: 1, u: 4, v: 1 }], tiles: [] },
    grew: [],
    ready: [],
    arrived: [],
  }) as unknown as GardenAnswer;

it('stays as it stands when it is read again and nothing happened in it', async () => {
  let gewher = 5;
  let read = 0;
  testAuth.client = fakeClient({
    'GET /me/garden': () => {
      read += 1;
      return ok(garden(gewher));
    },
  });
  const { result } = renderHook(() => useGarden(), { wrapper: I18nProvider });
  await waitFor(() => expect(result.current.answer).not.toBeNull());
  const first = result.current.answer!;

  act(() => refocus());
  await waitFor(() => expect(read).toBe(2));
  await act(async () => {});
  expect(result.current.answer).toBe(first);

  gewher = 9;
  act(() => refocus());
  await waitFor(() => expect(result.current.answer!.garden.gewher).toBe(9));
  expect(result.current.answer!.garden.things).toBe(first.garden.things);
});
