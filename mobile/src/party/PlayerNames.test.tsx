// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { PlayerNames } from './PlayerNames';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));

afterEach(cleanup);

function Room({ start, onNames }: { start: string[]; onNames?: (next: string[]) => void }): React.JSX.Element {
  const [names, setNames] = useState(start);
  return (
    <PlayerNames
      names={names}
      onNames={(next) => {
        onNames?.(next);
        setNames(next);
      }}
      min={3}
      max={5}
      maxLength={20}
    />
  );
}

const box = (n: number): HTMLInputElement => screen.getByLabelText(`Player ${n}`) as HTMLInputElement;

describe('the players’ names', () => {
  it('keeps the box being typed in, with its text and focus, when a row above it is removed', () => {
    renderWithProviders(<Room start={['Azad', 'Berfîn', '', '']} />);
    const typing = box(3);
    typing.focus();
    fireEvent.change(typing, { target: { value: 'Ciwan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Berfîn' }));
    // The same box, now the second, still holds what was typed and still has the cursor.
    expect(box(2)).toBe(typing);
    expect(typing.value).toBe('Ciwan');
    expect(document.activeElement).toBe(typing);
    expect(box(1).value).toBe('Azad');
  });

  it('moves to the box below on the keyboard’s Next, and the last box’s key is Done', () => {
    renderWithProviders(<Room start={['', '', '']} />);
    box(1).focus();
    fireEvent.keyDown(box(1), { key: 'Enter', nativeEvent: { key: 'Enter' } });
    expect(document.activeElement).toBe(box(2));
    fireEvent.keyDown(box(2), { key: 'Enter', nativeEvent: { key: 'Enter' } });
    expect(document.activeElement).toBe(box(3));
    expect(box(3).getAttribute('enterkeyhint')).toBe('done');
    expect(box(1).getAttribute('enterkeyhint')).toBe('next');
  });

  it('adds up to the most players and removes down to the fewest', () => {
    const seen = vi.fn();
    renderWithProviders(<Room start={['', '', '']} onNames={seen} />);
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add a player' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a player' }));
    expect(seen).toHaveBeenLastCalledWith(['', '', '', '', '']);
    expect(screen.queryByRole('button', { name: 'Add a player' })).toBeNull();
    // An empty row is named by its placeholder.
    fireEvent.click(screen.getByRole('button', { name: 'Remove Player 5' }));
    expect(seen).toHaveBeenLastCalledWith(['', '', '', '']);
  });

  it('takes names put in from elsewhere as fresh rows', () => {
    function Kept(): React.JSX.Element {
      const [names, setNames] = useState(['', '', '']);
      return (
        <>
          <PlayerNames names={names} onNames={setNames} min={3} max={5} maxLength={20} />
          <button onClick={() => setNames(['Azad', 'Berfîn', 'Ciwan', 'Dîlan'])}>kept</button>
        </>
      );
    }
    renderWithProviders(<Kept />);
    fireEvent.click(screen.getByText('kept'));
    expect([1, 2, 3, 4].map((n) => box(n).value)).toEqual(['Azad', 'Berfîn', 'Ciwan', 'Dîlan']);
  });
});
