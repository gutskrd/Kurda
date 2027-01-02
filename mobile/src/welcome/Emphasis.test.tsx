// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('./serif', () => ({ SERIF: 'Leaning', serifLoaded: () => true, loadSerif: async () => undefined }));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { NAME_FACE } from '../theme/nameFace';
import { Emphasis } from './Emphasis';

afterEach(cleanup);

const faceOf = (words: string): string => getComputedStyle(screen.getByText(words)).fontFamily;

describe('a heading of the first pages', () => {
  it('writes Hevalo’s name in its own letters, and the word it leans on in the serif', () => {
    renderWithProviders(<Emphasis text="*Hevalo*, Kurdish for the people you *love*" />);
    expect(faceOf('Hevalo')).toContain(NAME_FACE);
    expect(faceOf('love')).toContain('Leaning');
  });

  it('keeps the ending a language gives the name in the heading’s own letters', () => {
    renderWithProviders(<Emphasis text="Bi xêr hatî *Hevaloyê*" testID="line" />);
    expect(faceOf('Hevalo')).toContain(NAME_FACE);
    expect(screen.getByTestId('line').textContent).toBe('Bi xêr hatî Hevaloyê');
  });
});
