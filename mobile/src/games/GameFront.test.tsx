// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { laidOut } from '../testing/layout';
import { fadeOut } from '../testing/sheets';
import { GameFront } from './GameFront';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a game’s first page', () => {
  it('names the game and what it is in one line, with its buttons at the foot', () => {
    renderWithProviders(<GameFront game="quiz" title="Quiz" line="Fast questions" onBack={() => undefined} foot={<RNText>Go</RNText>} testID="front" />);
    const page = screen.getByTestId('front');
    expect(screen.getByRole('heading', { name: 'Quiz' })).toBeTruthy();
    expect(screen.getByText('Fast questions')).toBeTruthy();
    const words = screen.getByText('Fast questions');
    expect(words.compareDocumentPosition(screen.getByText('Go')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(page.style.backgroundColor).not.toBe('');
  });

  it('keeps its steps behind the question mark, and has none where there is nothing to explain', () => {
    const view = renderWithProviders(<GameFront game="quiz" title="Quiz" onBack={() => undefined} foot={null} how={['Read it', 'Tap it']} />);
    expect(screen.queryByText('Read it')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    expect(screen.getByText('Read it')).toBeTruthy();
    expect(screen.getByText('Tap it')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    fadeOut('game-how-sheet');
    expect(screen.queryByText('Read it')).toBeNull();
    view.unmount();
    renderWithProviders(<GameFront game="quiz" title="Quiz" onBack={() => undefined} foot={null} />);
    expect(screen.queryByRole('button', { name: 'How to play' })).toBeNull();
  });

  it('fades its words out over the buttons only where there are more than fit', () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(390);
    act(() => void window.dispatchEvent(new Event('resize')));
    renderWithProviders(<GameFront game="quiz" title="Quiz" line="Fast questions" onBack={() => undefined} foot={<RNText>Go</RNText>} testID="front" />);
    laidOut(screen.getByTestId('front'), { width: 390, height: 800 });
    laidOut(screen.getByText('Go'), { width: 390, height: 120 });
    laidOut(screen.getByText('Fast questions'), { width: 390, height: 300 });
    expect(screen.queryByTestId('game-front-fade')).toBeNull();
    laidOut(screen.getByText('Fast questions'), { width: 390, height: 640 });
    expect(screen.getByTestId('game-front-fade')).toBeTruthy();
  });

  it('leads back by the button in its corner', () => {
    const back = vi.fn();
    renderWithProviders(<GameFront game="quiz" title="Quiz" onBack={back} foot={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledTimes(1);
  });
});
