// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('./testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('./testing/navigation'));
import { Text } from 'react-native';
import { cleanup, screen } from '@testing-library/react';
import { BadgeCelebrationHost } from '../badges/BadgeCelebrationHost';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { useInvitesQuieted } from './quietInvites';
import { useRoundUnderWay } from './roundUnderWay';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

function Game({ playing }: { playing: boolean }): React.JSX.Element {
  useRoundUnderWay(playing);
  return <Text>{useInvitesQuieted() ? 'quiet' : 'open'}</Text>;
}

describe('a round under way', () => {
  it('keeps invitations and badges away until it is over', async () => {
    testAuth.client = fakeClient({ 'GET /me/badges/unseen': ok({ unseen: [{ key: 'agir', family: 'habit', tier: 2, tierKey: 'ziv', secret: false, earnedAt: '2026-10-14T09:00:00Z' }] }) });
    const app = (playing: boolean) => (
      <BadgeCelebrationHost>
        <Game playing={playing} />
      </BadgeCelebrationHost>
    );
    const { rerender } = renderWithProviders(app(true));
    await new Promise((r) => setTimeout(r, 1600));
    expect(screen.getByText('quiet')).toBeTruthy();
    expect(screen.queryByText('Agir')).toBeNull();
    rerender(app(false));
    // The game's own result is read first.
    expect(screen.queryByText('Agir')).toBeNull();
    expect(screen.getByText('open')).toBeTruthy();
    expect(await screen.findByText('Agir', {}, { timeout: 3000 })).toBeTruthy();
  });
});
