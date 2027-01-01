// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Text } from '../theme/Text';
import { onHaptic } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { drag } from '../testing/finger';
import { STOOD_MS } from '../theme/useStood';
import { StampRing } from './StampRing';

afterEach(cleanup);

const names = ['Peyvok', 'Kevok', 'Bez', 'Rîtm', 'Kart', 'Quiz', 'Tîp'];
const fronts = vi.fn();

function Ring({ count = 7, rtl = false }: { count?: number; rtl?: boolean }): React.JSX.Element {
  const [front, setFront] = useState(0);
  return (
    <StampRing
      items={names.slice(0, count).map((name) => ({ key: name, name }))}
      front={front}
      onFront={(index) => {
        fronts(index);
        setFront(index);
      }}
      width={200}
      stageWidth={390}
      rtl={rtl}
      label="Games"
      face={(item) => <Text>{item.name}</Text>}
      back={(item) => <Text>{`${item.name} back`}</Text>}
      thumb={() => null}
      tint={() => '#00863B'}
      testID="ring"
    >
      <Text testID="front">{names[front]}</Text>
    </StampRing>
  );
}

const inFront = (): string | null => screen.getByTestId('front').textContent;

describe('the ring of games under a finger', () => {
  afterEach(() => fronts.mockClear());

  it('turns with a pull and settles on the stamp nearest the front, with one tick', async () => {
    const felt: string[] = [];
    const stop = onHaptic((event) => void felt.push(event));
    renderWithProviders(<Ring />);
    const stage = screen.getByTestId('ring');
    await drag(stage, [-60, 0]);
    expect(inFront()).toContain('Peyvok');
    await drag(stage, [-180, 0]);
    expect(inFront()).toContain('Kevok');
    expect(fronts.mock.calls).toEqual([[1]]);
    expect(felt.filter((event) => event === 'select')).toHaveLength(1);
    stop();
  });

  it('comes round to the last stamp when a full ring is pulled the other way', async () => {
    renderWithProviders(<Ring />);
    await drag(screen.getByTestId('ring'), [180, 0]);
    expect(inFront()).toContain('Tîp');
  });

  it('turns the other way on a page read from the right', async () => {
    renderWithProviders(<Ring rtl />);
    await drag(screen.getByTestId('ring'), [180, 0]);
    expect(inFront()).toContain('Kevok');
  });

  it('stops at the ends when there are few stamps', async () => {
    renderWithProviders(<Ring count={3} />);
    await drag(screen.getByTestId('ring'), [400, 0]);
    expect(inFront()).toContain('Peyvok');
    expect(fronts).not.toHaveBeenCalled();
  });

  it('turns the front stamp over, brings a side one round, and lays it flat again as another comes', () => {
    renderWithProviders(<Ring />);
    const back = (): string => screen.getByText(/ back$/).parentElement!.parentElement!.style.opacity;
    expect(back()).toBe('0');
    fireEvent.click(screen.getByTestId('ring-Peyvok'));
    expect(back()).toBe('1');
    fireEvent.click(screen.getByTestId('ring-Kevok'));
    expect(inFront()).toContain('Kevok');
    expect(back()).toBe('0');
    fireEvent.click(screen.getByTestId('pick-Kart'));
    expect(inFront()).toContain('Kart');
  });

  it('draws the stamps in sight with the page, and the far side of the ring once it stands', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderWithProviders(<Ring />);
    const drawn = (): string[] => names.filter((name) => screen.queryAllByText(name).some((words) => words.dataset['testid'] !== 'front'));
    expect(drawn()).toEqual(['Peyvok', 'Kevok', 'Tîp']);
    fireEvent.click(screen.getByTestId('pick-Kart'));
    expect(drawn()).toEqual(expect.arrayContaining(['Rîtm', 'Kart', 'Quiz']));
    act(() => void vi.advanceTimersByTime(STOOD_MS));
    expect(drawn()).toEqual(names);
    vi.useRealTimers();
  });

  it('stands still on its front stamp when more games arrive', () => {
    const { rerender } = renderWithProviders(<Ring count={3} />);
    rerender(<Ring count={7} />);
    expect(fronts).not.toHaveBeenCalled();
  });
});
