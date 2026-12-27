// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contrastRatio } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { Counter, RoundTable, counterMark } from './Counter';
import { COUNTER_FACES } from './counterTones';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

afterEach(cleanup);

describe('a player’s counter', () => {
  it('carries the first letter of the name, or the number a name without one ends in', () => {
    expect(counterMark(' rojda ')).toBe('R');
    expect(counterMark('Şêrko')).toBe('Ş');
    expect(counterMark('ڕۆژدا')).toBe('ڕ');
    expect(counterMark('Player 10')).toBe('10');
    expect(counterMark('یاریزانی ٣')).toBe('٣');
    expect(counterMark('')).toBe('');
  });

  it('has a colour of its own for each of ten seats, all deep enough for white writing', () => {
    expect(new Set(COUNTER_FACES.map((c) => c.face)).size).toBe(10);
    for (const { face } of COUNTER_FACES) expect(contrastRatio('#ffffff', face), face).toBeGreaterThanOrEqual(4.5);
    renderWithProviders(<Counter seat={11} name="Azad" size={40} />);
    expect(screen.getByText('A')).toBeTruthy();
  });

  it('sits everybody round the table', () => {
    renderWithProviders(<RoundTable names={['Rojda', 'Azad', 'Zelal']} size={240} />);
    for (const mark of ['R', 'A', 'Z']) expect(screen.getByText(mark)).toBeTruthy();
  });
});
