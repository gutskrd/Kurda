// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import { Text as RNText } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { CountdownBar, TurnBar, TurnRing, TurnSeconds } from './GameClock';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

const NOW = Date.parse('2026-11-05T10:00:00.000Z');
const at = (seconds: number): string => new Date(NOW + seconds * 1000).toISOString();
const pass = (seconds: number): void => act(() => void vi.advanceTimersByTime(seconds * 1000));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a round’s clock', () => {
  it('says the time left, and that it is over once', () => {
    const over = vi.fn();
    renderWithProviders(<CountdownBar endsAt={NOW + 61_000} total={61_000} onOver={over} />);
    const clock = screen.getByRole('timer');
    expect(clock.textContent).toBe('1:01');
    expect(clock.getAttribute('aria-label')).toMatch(/1:01$/);
    pass(31);
    expect(clock.textContent).toBe('0:30');
    expect(over).not.toHaveBeenCalled();
    pass(40);
    expect(clock.textContent).toBe('0:00');
    expect(over).toHaveBeenCalledTimes(1);
  });

  it('is over at the first look when the phone slept past the end', () => {
    const over = vi.fn();
    renderWithProviders(<CountdownBar endsAt={NOW + 20_000} total={20_000} onOver={over} />);
    vi.setSystemTime(NOW + 600_000);
    pass(1);
    expect(over).toHaveBeenCalledTimes(1);
  });

  it('stands still while the round is held', () => {
    const over = vi.fn();
    renderWithProviders(<CountdownBar endsAt={NOW + 5_000} total={20_000} running={false} onOver={over} />);
    pass(30);
    expect(screen.getByRole('timer').textContent).toBe('0:05');
    expect(over).not.toHaveBeenCalled();
  });
});

describe('a turn’s clock', () => {
  const label = (n: number): string => `${n} seconds left`;

  it('goes by the server’s time, whatever this phone’s clock says', () => {
    renderWithProviders(<TurnBar startedAt={at(100)} endsAt={at(130)} skew={100_000} label={label} />);
    expect(screen.getByRole('timer', { name: '30 seconds left' })).toBeTruthy();
    pass(12);
    expect(screen.getByRole('timer', { name: '18 seconds left' })).toBeTruthy();
  });

  it('is said round what the turn is about, and in the line that writes the seconds', () => {
    renderWithProviders(
      <>
        <TurnRing startedAt={at(0)} endsAt={at(20)} skew={0} urgent label={label}>
          <RNText>r</RNText>
        </TurnRing>
        <TurnSeconds startedAt={at(0)} endsAt={at(20)} skew={0}>
          {(n) => <RNText>{`still ${n}`}</RNText>}
        </TurnSeconds>
      </>,
    );
    pass(17);
    expect(screen.getByRole('timer', { name: '3 seconds left' }).textContent).toBe('r');
    expect(screen.getByText('still 3')).toBeTruthy();
  });
});
