// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('./testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const reader = vi.hoisted(() => ({ large: false }));
vi.mock('../a11y/useFontScale', async (whole) => ({ ...(await whole<typeof import('../a11y/useFontScale')>()), useLargeText: () => reader.large }));

import { cleanup, screen } from '@testing-library/react';
import { Text } from '../theme/Text';
import { renderWithProviders } from '../reports/testing/harness';
import { Rivals, type Rival } from './Rivals';

afterEach(() => {
  cleanup();
  reader.large = false;
});

const me: Rival = { key: 'me', name: 'You', photo: null, score: 40 };
const show = (people: Rival[]) => renderWithProviders(<Rivals people={people} clock={<Text>0:30</Text>} />);

describe('who plays against whom', () => {
  it('stands two players on either side of the clock, and says each with their points', () => {
    show([me, { key: 'zana', name: 'Zana', photo: null, score: 75 }]);
    const mine = screen.getByLabelText('You, 40');
    const clock = screen.getByText('0:30');
    const theirs = screen.getByLabelText('Zana, 75');
    expect(mine.compareDocumentPosition(clock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(clock.compareDocumentPosition(theirs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives the clock a line of its own where the letters are large, so the points keep their room', () => {
    reader.large = true;
    show([me, { key: 'goal', name: 'Goal: 1000', photo: null, mark: 'target', score: 1000 }]);
    const clock = screen.getByText('0:30');
    expect(clock.compareDocumentPosition(screen.getByLabelText('You, 40')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(clock.compareDocumentPosition(screen.getByLabelText('Goal: 1000')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a score to beat by its number, and says what it was once it is beaten', () => {
    show([me, { key: 'goal', name: 'Goal: 1000', photo: null, mark: 'target', score: 1000 }]);
    expect(screen.getByLabelText('Goal: 1000').textContent).toBe('1000');
    cleanup();
    show([me, { key: 'goal', name: 'Personal best!', photo: null, mark: 'trophy', score: null }]);
    expect(screen.getByLabelText('Personal best!').textContent).toBe('Personal best!');
  });
});
