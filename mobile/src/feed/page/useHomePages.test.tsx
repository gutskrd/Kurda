// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, waitFor } from '@testing-library/react';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));

import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { FIRST, nextAfter, post } from '../testing/home';
import { useHomePages, type HomePagesState } from './useHomePages';

afterEach(cleanup);

describe('the pages after those in front', () => {
  it('are asked for once, also by a page that comes to stand before they are drawn', async () => {
    const client = fakeClient({
      [`GET ${FIRST}`]: ok({ pages: [post('a'), post('b')], next: 'n1' }),
      [`GET ${nextAfter('n1')}`]: ok({ pages: [post('c')], next: null }),
      'POST /home/seen': ok(null),
    });
    testAuth.client = client;
    let home: HomePagesState | undefined;
    const Reader = (): null => {
      home = useHomePages({ scope: 'all', section: 'all' }, false);
      return null;
    };
    renderWithProviders(<Reader />);
    await waitFor(() => expect(home!.pages).toHaveLength(2));
    // Nothing is drawn before this act ends, though the answer comes inside it.
    await act(async () => {
      const { standing } = home!;
      for (let i = 0; i < 40; i++) {
        standing(1);
        await Promise.resolve();
      }
    });
    expect(home!.pages).toHaveLength(3);
    expect(client.calls.filter((c) => c.path === nextAfter('n1'))).toHaveLength(1);
  });
});
