// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { entryBeside } from './entryRow';

/** What a phone 375 points wide leaves between its gutters. */
const ROW = 343;

describe('a game’s word field and its button', () => {
  it('stand side by side at the usual size, in the longest languages too', () => {
    expect(entryBeside(['Pass (1 strike)', 'Send'], 1, ROW)).toBe(true);
    expect(entryBeside(['Passen (1 Fehler)', 'Wort legen'], 1, ROW)).toBe(true);
  });

  it('stand one under the other where large letters would leave no room to write', () => {
    expect(entryBeside(['Passen (1 Fehler)', 'Wort legen'], 2, ROW)).toBe(false);
    // Judged by the longest of its buttons, so the row keeps its shape when one takes the other's place.
    expect(entryBeside(['Hint'], 1.6, ROW)).toBe(true);
    expect(entryBeside(['Hint', 'Hinzufügen'], 1.6, ROW)).toBe(false);
  });
});
