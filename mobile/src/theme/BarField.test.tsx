// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { laidOut } from '../testing/layout';
import { BarField } from './BarField';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-keyboard-controller', () => import('../testing/keyboard'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

afterEach(cleanup);

const HINT = 'Add a comment…';
const field = () => screen.getByLabelText(HINT);
/** The hint measured `words` wide in a field `room` wide. */
const measure = (words: number, room: number): void => {
  laidOut(field(), { width: room });
  laidOut(screen.getAllByText(HINT)[0]!, { width: words });
};

describe('the field of a bar at a page’s foot', () => {
  it('says its hint itself where the hint fits on one line', () => {
    renderWithProviders(<BarField hint={HINT} value="" />);
    measure(120, 240);
    expect(field().getAttribute('placeholder')).toBe(HINT);
    // Only the unseen line that measures it.
    expect(screen.getAllByText(HINT)).toHaveLength(1);
  });

  it('writes a hint too wide for the field over it on one line, so large letters never break it in two', () => {
    renderWithProviders(<BarField hint={HINT} value="" />);
    measure(250, 240);
    expect(field().getAttribute('placeholder')).toBeNull();
    expect(screen.getAllByText(HINT)).toHaveLength(2);
    // The field still has its name.
    expect(field().tagName).toBe('TEXTAREA');
  });

  it('shows no hint over what is written', () => {
    renderWithProviders(<BarField hint={HINT} value="Silav" />);
    laidOut(field(), { width: 40 });
    expect(screen.queryByText(HINT)).toBeNull();
    expect((field() as HTMLTextAreaElement).value).toBe('Silav');
  });
});
