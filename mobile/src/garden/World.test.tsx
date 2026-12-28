// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('react-native-keyboard-controller', () => import('../testing/keyboard'));
import { cleanup, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { useFootRoomTaken } from '../navigation/footRoom';
import { laidOut } from '../testing/layout';
import { WorldFoot } from './World';

afterEach(cleanup);

function Taken(): React.JSX.Element {
  return <Text testID="taken">{String(useFootRoomTaken())}</Text>;
}

const page = (foot: React.JSX.Element | null): React.JSX.Element => (
  <>
    {foot}
    <Taken />
  </>
);

describe('the card at the garden’s foot', () => {
  it('tells what floats over the page how far up it reaches, measured from the tab bar', () => {
    const { rerender } = render(page(<WorldFoot bottom={108} bar={100}><Text testID="card">The well is full.</Text></WorldFoot>));
    expect(screen.getByTestId('taken').textContent).toBe('0');
    laidOut(screen.getByTestId('card').parentElement!, { width: 361, height: 64 });
    expect(screen.getByTestId('taken').textContent).toBe('72');

    // Gone with it, as when the tray of a chosen thing takes its place.
    rerender(page(null));
    expect(screen.getByTestId('taken').textContent).toBe('0');
  });
});
