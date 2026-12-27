// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

import { act, cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { RhymeStage } from './RhymeStage';
import type { FoundRhyme } from './rhymeParts';

afterEach(cleanup);

type Measured = HTMLElement & { __reactLayoutHandler?: (e: unknown) => void };
const measure = (el: Element | null | undefined, width: number, height: number): void =>
  act(() => (el as Measured).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));

function show(height: number, last?: FoundRhyme) {
  const { container } = renderWithProviders(<RhymeStage prompt="baran" dialect="kurmanci" meanings={{ en: 'rain' }} ending="an" last={last} />);
  const asked = screen.getByLabelText(/baran/);
  const words = [...container.querySelectorAll('*')].filter((el) => (el as Measured).__reactLayoutHandler && el.contains(asked));
  measure(words[0], 361, height);
  measure(words.at(-1), 361, 100);
}

describe('the birds of the rhyme game', () => {
  it('ask for a word and its ending, and the other answers with the newest rhyme and its points', () => {
    show(400);
    expect(screen.getByLabelText('Rhyme with: baran. rain. Find words that end in “⁨an⁩”.')).toBeTruthy();
    expect(screen.getByText('rain')).toBeTruthy();
    cleanup();
    show(400, { word: 'ziman', quality: 'perfect', points: 12 });
    expect(screen.getByLabelText('ziman, +12')).toBeTruthy();
  });

  it('leave their bough to the words where the keyboard leaves no room for a bird', () => {
    show(400);
    expect(screen.getByTestId('rhyme-birds')).toBeTruthy();
    cleanup();
    show(130);
    expect(screen.queryByTestId('rhyme-birds')).toBeNull();
    expect(screen.getByText('rain')).toBeTruthy();
  });
});
